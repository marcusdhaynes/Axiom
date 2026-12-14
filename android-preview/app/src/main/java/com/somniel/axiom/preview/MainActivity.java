package com.somniel.axiom.preview;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;
import android.util.Base64;
import java.io.*;
import java.util.Set;
import org.json.JSONObject;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.webkit.WebViewAssetLoader;
public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    WebView content;
    private ValueCallback<Uri[]> chooser;
    private byte[] pending;
    private static final int READ=8001, SAVE=8002, MAX=12*1024*1024;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        content=new WebView(this);
        WebSettings s=content.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        WebViewAssetLoader assets=new WebViewAssetLoader.Builder()
             .addPathHandler("/assets/",path->{
                if(path.endsWith(".mjs")){
                    try { return new WebResourceResponse("application/javascript","UTF-8",getAssets().open(path)); }
                    catch(IOException ignored) {return null;}
                }
                return new WebViewAssetLoader.AssetsPathHandler(this).handle(path);
            }).build();
        content.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request) {
                return assets.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
                Uri u=request.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath()!=null && u.getPath().startsWith("/assets/")) return false;
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(u.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,u)); }
                    catch(ActivityNotFoundException ignored) { }
                }
                return true;
            }
        });
        content.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> result,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=result;
                try { startActivityForResult(params.createIntent(), READ); }
                catch(ActivityNotFoundException e){chooser=null;result.onReceiveValue(null);}
                return true;
            }
        });
        if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
            WebViewCompat.addWebMessageListener(content,"AxiomSave",Set.of("https://"+HOST),(view,message,origin,main,reply)->{
                if(!main||!HOST.equals(origin.getHost())||pending!=null)return;
                try {
                    String raw=message.getData();
                    if(raw==null||raw.length()>MAX*4/3+512)throw new IOException("File too large");
                    JSONObject request=new JSONObject(raw);
                    String title=request.getString("name");
                    if(title.length()>200||title.isEmpty()||title.indexOf('/')>=0||title.indexOf((char)92)>=0||title.chars().anyMatch(x->x<32))throw new IOException("Invalid filename");
                    byte[] decoded=Base64.decode(request.getString("base64"),Base64.DEFAULT);
                    if(decoded.length>MAX)throw new IOException("File too large");
                    pending=decoded;
                    Intent pick=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,title);
                    startActivityForResult(pick,SAVE);
                }catch(Exception error){pending=null;Toast.makeText(this,"Could not prepare this file for saving",Toast.LENGTH_LONG).show();}
            });
        }
        android.widget.FrameLayout root=new android.widget.FrameLayout(this);
        root.addView(content);
        // targetSdk 35 enforces edge-to-edge: keep web content clear of the status/navigation bars.
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int left, top, right, bottom;
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars());
                left = bars.left; top = bars.top; right = bars.right; bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft(); top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight(); bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });
        setContentView(root);
        content.loadUrl("https://"+HOST+"/assets/index.html");
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==READ&&chooser!=null){ValueCallback<Uri[]> cb=chooser;chooser=null;cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));}
        if(request==SAVE&&pending!=null){
            byte[] bytes=pending; pending=null;
            if(result!=RESULT_OK||data==null||data.getData()==null)return;
            Uri dest=data.getData();
            new Thread(()->{
                try(OutputStream output=getContentResolver().openOutputStream(dest,"wt")){
                    if(output==null)throw new IOException("No destination");
                    output.write(bytes);output.flush();
                    runOnUiThread(()->Toast.makeText(this,"File saved",Toast.LENGTH_SHORT).show());
                }catch(IOException|SecurityException e){runOnUiThread(()->Toast.makeText(this,"Could not save",Toast.LENGTH_LONG).show());}
            },"axiom-save").start();
        }
    }
    @Override public void onBackPressed() { if (content.canGoBack()) content.goBack(); else super.onBackPressed(); }
    @Override public void onDestroy() { content.destroy(); super.onDestroy(); }
}
