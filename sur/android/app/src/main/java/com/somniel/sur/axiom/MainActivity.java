package com.somniel.sur.axiom;
// Thin SUR container derived from CI-green Pheme; ADDED file chooser + media
// permission grant. Native blob export is origin-bound and requires a SAF destination.
import android.app.Activity; import android.content.Intent; import android.content.res.Configuration;
import android.net.Uri; import android.os.*; import android.webkit.*;
import java.io.*; import java.util.*;
import java.nio.charset.StandardCharsets;
import android.util.Base64;
import android.widget.Toast;
import org.json.JSONObject;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
public class MainActivity extends Activity {
  private WebView web; private AxiomContentUpdater sur; private final Handler h=new Handler(Looper.getMainLooper());
  private ValueCallback<Uri[]> picker;
  private static final String ORIGIN="https://appassets.androidplatform.net";
  private static final String LEGACY_ASSET_PREFIX="/assets/";
  private static final int SAVE=43, MAX_BYTES=12*1024*1024;
  private byte[] pendingExport;
  private String exportAdapter="";
  private boolean documentStartAdapter;
  @Override protected void onCreate(Bundle b){ super.onCreate(b);
    sur=new AxiomContentUpdater(this); sur.onBoot();
    web=new WebView(this); setContentView(web);
    WebSettings s=web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setMediaPlaybackRequiresUserGesture(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setBlockNetworkLoads(true); s.setJavaScriptCanOpenWindowsAutomatically(false); s.setSupportMultipleWindows(false);
    installExportBridge();
    web.setWebChromeClient(new WebChromeClient(){
      @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
        if(picker!=null)picker.onReceiveValue(null); picker=cb;
        try{ startActivityForResult(p.createIntent(),42); return true; }
        catch(Exception e){ picker=null; return false; } }
      @Override public void onPermissionRequest(final PermissionRequest r){
        runOnUiThread(r::deny); } });
    // Old native release registered a service worker on this exact origin.
    // Supply locally verified SUR bytes for its fetches too; retire its script
    // without clearing the origin's storage or opening new storage access.
    ServiceWorkerController workers=ServiceWorkerController.getInstance();
    workers.getServiceWorkerWebSettings().setBlockNetworkLoads(true);
    workers.setServiceWorkerClient(new ServiceWorkerClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r){ return localResponse(r); }
    });
    web.setWebViewClient(new WebViewClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){ return localResponse(r); }
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !isOwnOrigin(r.getUrl())||!(LEGACY_ASSET_PREFIX+"index.html").equals(r.getUrl().getPath());}
      @Override public void onPageFinished(WebView v,String u){
        if(!documentStartAdapter&&isOwnOrigin(Uri.parse(u))&&!exportAdapter.isEmpty())
          v.evaluateJavascript(exportAdapter,null);
        if(sur.provisional()) scheduleHealth(); }
    });
    boolean tv=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_TYPE_MASK)==Configuration.UI_MODE_TYPE_TELEVISION;
    web.loadUrl(ORIGIN+LEGACY_ASSET_PREFIX+"index.html"+(tv?"?sur-tv=1":""));
    }
  @Override protected void onActivityResult(int q,int c,Intent d){ super.onActivityResult(q,c,d);
    if(q==42&&picker!=null){ picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(c,d)); picker=null; }
    if(q==SAVE&&pendingExport!=null){
      byte[] output=pendingExport; pendingExport=null;
      if(c!=RESULT_OK||d==null||d.getData()==null){ notifyExport("Export cancelled"); return; }
      final Uri destination=d.getData();
      if(!"content".equals(destination.getScheme())){notifyExport("Invalid save destination");return;}
      new Thread(()->{
        try(OutputStream stream=getContentResolver().openOutputStream(destination,"wt")){
          if(stream==null)throw new IOException("No destination"); stream.write(output); stream.flush();
          android.util.Log.i("AxiomSurExport","SAF export complete");
          notifyExport("File saved");
        }catch(IOException|SecurityException e){notifyExport("Could not save file");}
      },"axiom-sur-export").start();
    }
  }
  private static boolean isOwnOrigin(Uri uri){
    return uri!=null&&"https".equals(uri.getScheme())&&"appassets.androidplatform.net".equals(uri.getHost())
      &&(uri.getPort()==-1||uri.getPort()==443)&&uri.getUserInfo()==null;
  }
  private void notifyExport(String message){runOnUiThread(()->{if(!isDestroyed())Toast.makeText(this,message,Toast.LENGTH_SHORT).show();});}
  private void installExportBridge(){
    try(InputStream in=getAssets().open("sur-export.js"); ByteArrayOutputStream out=new ByteArrayOutputStream()){
      byte[] buffer=new byte[4096];int read;
      while((read=in.read(buffer))!=-1){if(out.size()+read>32768)throw new IOException("Adapter too large");out.write(buffer,0,read);}
      exportAdapter=new String(out.toByteArray(),StandardCharsets.UTF_8);
    }catch(IOException e){notifyExport("Export module unavailable");return;}
    final Set<String> allowed=Collections.singleton(ORIGIN);
    if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
      WebViewCompat.addWebMessageListener(web,"AxiomSurSave",allowed,(view,message,origin,isMainFrame,reply)->{
        if(!isMainFrame||!isOwnOrigin(origin)||!isOwnOrigin(Uri.parse(view.getUrl()==null?"":view.getUrl())))return;
        if(pendingExport!=null){notifyExport("An export is already waiting for a destination");return;}
        try{
          String raw=message.getData();
          if(raw==null||raw.length()>MAX_BYTES*4L/3+1024)throw new IOException("File too large");
          JSONObject request=new JSONObject(raw);
          String filename=request.getString("name");
          if(filename.isEmpty()||filename.length()>200||filename.equals(".")||filename.equals("..")
            ||filename.indexOf('/')>=0||filename.indexOf((char)92)>=0||filename.chars().anyMatch(x->x<32))
            throw new IOException("Invalid filename");
          String encoded=request.getString("base64");
          if(encoded.length()>MAX_BYTES*4L/3+4)throw new IOException("File too large");
          byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);
          if(bytes.length>MAX_BYTES)throw new IOException("File too large");
          pendingExport=bytes;
          Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,filename);
          startActivityForResult(save,SAVE);
        }catch(Exception e){pendingExport=null;notifyExport("Could not prepare file for saving");}
      });
    }
    if(WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)){
      WebViewCompat.addDocumentStartJavaScript(web,exportAdapter,allowed);documentStartAdapter=true;
    }
  }
  private static WebResourceResponse notFound(){
    return new WebResourceResponse("text/plain",null,404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
  }
  private WebResourceResponse localResponse(WebResourceRequest request){
    Uri uri=request.getUrl();
    if(!isOwnOrigin(uri))return notFound();
    String incoming=uri.getPath();
    if(incoming==null||!incoming.startsWith(LEGACY_ASSET_PREFIX))return notFound();
    if(!"GET".equals(request.getMethod()))return notFound();
    String file=incoming.substring(LEGACY_ASSET_PREFIX.length());
    if(file.isEmpty())file="index.html";
    for(String part:file.split("/"))if(part.equals(".")||part.equals("..")||part.indexOf((char)92)>=0)return notFound();
    String path="/"+file;
    if(file.equals("sw.js")){
      // Native SUR is the only update owner. Unregister the old offline shell,
      // but do not delete its cache, storage, settings, or user files.
      String retire="self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));"+
        "self.addEventListener('activate',event=>event.waitUntil(self.clients.claim().then(()=>self.registration.unregister())));";
      WebResourceResponse response=resp("text/javascript",new ByteArrayInputStream(retire.getBytes(StandardCharsets.UTF_8)));
      response.setResponseHeaders(Collections.singletonMap("Cache-Control","no-store"));
      return response;
    }
    File slot=sur.activeSlot();
    try{
      if(slot!=null){
        File f=new File(slot,file);
        if(f.getCanonicalPath().startsWith(slot.getCanonicalPath()+File.separator)&&f.isFile())
          return resp(mime(path),new FileInputStream(f));
      }
      if(slot!=null)return notFound();
      if(!AxiomContentUpdater.FILES.contains(file))return notFound();
      return resp(mime(path),getAssets().open("www"+path));
    }catch(Exception e){return notFound();}
  }
  void scheduleHealth(){ 
    if(!sur.provisional())return;
    web.evaluateJavascript("(async()=>{try{const c=await import('./codec.mjs');const a=new Uint8Array([1,2,3,4]);const b=await c.unpack(await c.pack('health.bin',a));window.__axiomV2Healthy=!!document.getElementById('drop')&&!!window.AxiomSurSave&&b.data.every((x,i)=>x===a[i])&&b.data.length===a.length;}catch(e){window.__axiomV2Healthy=false}})()",null);
    h.postDelayed(()->web.evaluateJavascript("window.__axiomV2Healthy===true",ok->{
      if("true".equals(ok))sur.healthOk(); else {sur.rollback();sur.onBoot();web.reload();}
    }),8000);
  }
  @Override protected void onResume(){super.onResume();if(sur!=null)sur.resume();}
  @Override protected void onPause(){if(sur!=null)sur.pause();super.onPause();}
  @Override protected void onDestroy(){h.removeCallbacksAndMessages(null);if(sur!=null)sur.pause();super.onDestroy();}
  static WebResourceResponse resp(String m,InputStream in){ WebResourceResponse r=new WebResourceResponse(m,"utf-8",in);Map<String,String> hdr=new HashMap<>();hdr.put("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src blob:; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; manifest-src 'self'");hdr.put("X-Content-Type-Options","nosniff");hdr.put("Cache-Control","no-store");r.setResponseHeaders(hdr);return r; }
  static String mime(String p){ String x=p.toLowerCase();
    if(x.endsWith(".html"))return"text/html"; if(x.endsWith(".js")||x.endsWith(".mjs"))return"text/javascript";
    if(x.endsWith(".css"))return"text/css"; if(x.endsWith(".json")||x.endsWith(".webmanifest"))return"application/json";
    if(x.endsWith(".wasm"))return"application/wasm"; if(x.endsWith(".svg"))return"image/svg+xml";
    if(x.endsWith(".png"))return"image/png"; if(x.endsWith(".jpg")||x.endsWith(".jpeg"))return"image/jpeg";
    if(x.endsWith(".webp"))return"image/webp"; if(x.endsWith(".ico"))return"image/x-icon";
    if(x.endsWith(".woff2"))return"font/woff2"; if(x.endsWith(".txt"))return"text/plain";
    return"application/octet-stream"; }
}
