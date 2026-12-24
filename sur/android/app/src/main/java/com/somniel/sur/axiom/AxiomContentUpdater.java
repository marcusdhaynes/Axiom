package com.somniel.sur.axiom;
import android.content.*;import android.net.*;import android.os.BatteryManager;import android.util.Base64;
import org.json.*;import java.io.*;import java.net.*;import javax.net.ssl.HttpsURLConnection;
import java.nio.file.*;import java.nio.charset.StandardCharsets;import java.security.*;import java.security.interfaces.ECPublicKey;import java.security.spec.X509EncodedKeySpec;import java.util.*;import java.util.function.LongSupplier;

/** Candidate v2 updater. Production pin absent, so default native build performs zero network. */
final class AxiomContentUpdater {
 static final String BASE="https://marcusdhaynes.github.io/Axiom/sur-v2/", KEY="axiom-sur-2026-1", PRODUCTION_PIN="";
 static final long THROTTLE=21600000L, OBJECT_MAX=25L<<20, TOTAL_MAX=128L<<20, METERED_MAX=2L<<20;
 static final Set<String> FILES=new TreeSet<>(Arrays.asList("LICENSE-purejsimage.txt","app.js","codec.mjs","icon.svg","index.html","jpeg-engine.mjs","manifest.webmanifest"));
 interface Transport { Response get(String route,String etag,int limit) throws Exception; void cancel(); }
 static final class Response {final int status;final byte[] body;final String etag;Response(int s,byte[] b,String e){status=s;body=b;etag=e;}}
 final Context ctx; final SharedPreferences prefs; final File root; final String pin; final Transport transport; final LongSupplier clock;
 private volatile boolean foreground, running; private volatile long generation; private volatile File bootSlot; private volatile String bootPending;
 AxiomContentUpdater(Context c){this(c,PRODUCTION_PIN,new HttpsTransport(),System::currentTimeMillis,"axiom-sur-v2");}
 // Injected dependencies only used by native instrumentation; not exposed to WebView or intents.
 AxiomContentUpdater(Context c,String p,Transport t,LongSupplier now,String directory){
 ctx=c;pin=p;transport=t;clock=now;prefs=c.getSharedPreferences(directory,0);root=new File(c.getFilesDir(),directory);
 new File(root,"objects").mkdirs();new File(root,"slots").mkdirs();}
 File activeSlot(){return bootSlot;} boolean provisional(){return bootPending!=null;} long healthTimeoutMs(){return 8000;}
 void onBoot(){
  if(pin.isEmpty()){bootSlot=null;return;}
  if(prefs.getBoolean("booted",false))rollback();
  String pending=prefs.getString("pending",null),id=pending!=null?pending:prefs.getString("current",null);
  bootPending=pending;bootSlot=null;
  if(id!=null&&id.matches("axiom-[0-9a-f]{16}")){
   File slot=new File(new File(root,"slots"),id);
   try{JSONObject m=new JSONObject(new String(Files.readAllBytes(new File(slot,".complete").toPath()),StandardCharsets.UTF_8));
    if(!id.equals(m.getString("releaseId"))||!verify(m)||!valid(m))throw new IOException("manifest");
    JSONArray a=m.getJSONArray("files");for(int i=0;i<a.length();i++){
     JSONObject f=a.getJSONObject(i);if(!good(new File(slot,f.getString("path")),f))throw new IOException("slot");
    }bootSlot=slot;
   }catch(Exception e){if(pending!=null){rollback();onBoot();}return;}
  }
  if(bootPending!=null)prefs.edit().putBoolean("booted",true).commit();
 }
 synchronized void healthOk(){if(bootPending!=null&&bootPending.equals(prefs.getString("pending",null))){
  prefs.edit().putString("current",bootPending).putInt("build",prefs.getInt("pendingBuild",0)).remove("pending").remove("booted").commit();bootPending=null;
 }}
 synchronized void rollback(){String bad=prefs.getString("pending",null);Set<String> q=new HashSet<>(prefs.getStringSet("quarantine",Collections.emptySet()));
 if(bad!=null)q.add(bad);prefs.edit().putStringSet("quarantine",q).remove("pending").remove("booted").remove("etag").commit();bootPending=null;bootSlot=null;}
 synchronized void resume(){if(!foreground)generation++;foreground=true;checkAsync();} synchronized void fixtureForeground(){if(transport instanceof HttpsTransport)throw new SecurityException("fixture only");if(!foreground)generation++;foreground=true;} synchronized void pause(){foreground=false;generation++;transport.cancel();} boolean alive(long token){return foreground&&token==generation;}
 synchronized void checkAsync(){if(pin.isEmpty()||!foreground||running)return;running=true;
 new Thread(()->{try{
 ConnectivityManager cm=(ConnectivityManager)ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
 BatteryManager bm=(BatteryManager)ctx.getSystemService(Context.BATTERY_SERVICE);
 check(cm==null||cm.isActiveNetworkMetered(),bm!=null&&bm.isCharging());
 }catch(Exception ignored){}finally{running=false;}},"axiom-content-v2").start();}
 String check(boolean metered,boolean charging) throws Exception {
 if(pin.isEmpty())return "disabled";if(!foreground)return "closed";final long token=generation;
 if(prefs.contains("pending"))return "pending";
 long now=clock.getAsLong(),last=prefs.getLong("last",-1);
 if(last>=0&&now-last<THROTTLE)return "throttled";
 prefs.edit().putLong("last",now).commit();
 try{
  Response r=transport.get("stable.json",prefs.getString("etag",null),256*1024);
  if(!alive(token))return "cancelled";if(r.status==304)return "unchanged";if(r.status!=200)return "manifest-http";
  JSONObject m=new JSONObject(new String(r.body,StandardCharsets.UTF_8));
  if(!verify(m)||!valid(m))return "untrusted";
  String id=m.getString("releaseId");int build=m.getInt("buildNumber");
  if(id.equals(prefs.getString("current",null))){prefs.edit().putString("etag",r.etag).commit();return "current";}
  if(build<=prefs.getInt("highest",0)||prefs.getStringSet("quarantine",Collections.emptySet()).contains(id))return "gated";
  JSONArray files=m.getJSONArray("files");long delta=0;Map<String,JSONObject> missing=new TreeMap<>();
  File objects=new File(root,"objects");
  for(int i=0;i<files.length();i++){JSONObject f=files.getJSONObject(i);String h=f.getString("sha256");
   if(!good(new File(objects,h),f)&&!missing.containsKey(h)){missing.put(h,f);delta+=f.getLong("sizeBytes");}}
  if(metered&&delta>METERED_MAX||delta>OBJECT_MAX&&(metered||!charging))return "deferred";
  for(Map.Entry<String,JSONObject> e:missing.entrySet()){
   String h=e.getKey();JSONObject f=e.getValue();if(!alive(token))return "cancelled";
   Response o=transport.get("objects/"+h,null,f.getInt("sizeBytes"));
   if(!alive(token))return "cancelled";if(o.status!=200||o.body.length!=f.getInt("sizeBytes")||!SurUpdater.sha256(o.body).equals(h))return "corrupt";
   File dst=new File(objects,h),tmp=new File(objects,h+".tmp");Files.write(tmp.toPath(),o.body);
   Files.move(tmp.toPath(),dst.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
  }
  if(!alive(token))return "cancelled";
  File slots=new File(root,"slots"),dst=new File(slots,id),tmp=new File(slots,id+".staging");
  if(dst.exists())return "slot-exists";deleteTree(tmp);if(!tmp.mkdir())throw new IOException("mkdir");
  for(int i=0;i<files.length();i++){JSONObject f=files.getJSONObject(i);File src=new File(objects,f.getString("sha256"));
   if(!good(src,f))return "cache-corrupt";Files.copy(src.toPath(),new File(tmp,f.getString("path")).toPath());}
  if(!alive(token)){deleteTree(tmp);return "cancelled";}
  synchronized(this){if(!alive(token)){deleteTree(tmp);return "cancelled";}Files.write(new File(tmp,".complete").toPath(),r.body);Files.move(tmp.toPath(),dst.toPath(),StandardCopyOption.ATOMIC_MOVE);
  prefs.edit().putString("pending",id).putInt("pendingBuild",build).putInt("highest",build).putString("etag",r.etag).putBoolean("booted",false).commit();return "staged";}
 }catch(Exception e){return alive(token)?"error":"cancelled";}
 }
 static void deleteTree(File f)throws IOException {if(f.isDirectory()){File[] children=f.listFiles();if(children!=null)for(File c:children)deleteTree(c);}if(f.exists()&&!f.delete())throw new IOException("delete");}
 static boolean good(File file,JSONObject f)throws Exception{return file.isFile()&&file.length()==f.getLong("sizeBytes")&&SurUpdater.sha256(Files.readAllBytes(file.toPath())).equals(f.getString("sha256"));}
 boolean verify(JSONObject m){try{
  JSONObject s=m.getJSONObject("signature");if(!KEY.equals(s.getString("keyId"))||!"ecdsa-p256-sha256".equals(s.getString("algorithm")))return false;
  byte[] sig=Base64.decode(s.getString("value"),Base64.DEFAULT);if(!SurUpdater.isDer(sig))return false;
  PublicKey p=KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.decode(pin,Base64.DEFAULT)));
  if(!(p instanceof ECPublicKey)||((ECPublicKey)p).getParams().getCurve().getField().getFieldSize()!=256)return false;
  JSONObject copy=new JSONObject(m.toString());copy.remove("signature");Signature v=Signature.getInstance("SHA256withECDSA");v.initVerify(p);
  v.update(SurUpdater.canonical(copy).getBytes(StandardCharsets.UTF_8));return v.verify(sig);
 }catch(Exception e){return false;}}
 static boolean valid(JSONObject m){try{
  for(Iterator<String> it=m.keys();it.hasNext();)if(!SurUpdater.TOP.contains(it.next()))return false;
  if(m.getInt("schemaVersion")!=2||!"axiom".equals(m.getString("appId"))||!"stable".equals(m.getString("channel"))||!"index.html".equals(m.getString("entrypoint"))||!(BASE+"objects/").equals(m.getString("blobBaseUrl")))return false;
  if(!m.getString("releaseId").matches("axiom-[0-9a-f]{16}")||m.getInt("buildNumber")<=0)return false;
  // No client/bridge version escalation. Fixture is compatible with the existing bridge only.
  if(!"1.0.0".equals(m.getString("minNativeVersion"))||!"0.1.0".equals(m.getString("minSurVersion"))||m.getJSONObject("bridge").getInt("min")!=1||m.getJSONObject("bridge").getInt("max")!=1||m.getJSONObject("rollout").getInt("percent")!=100||!m.isNull("expiresAt"))return false;
  JSONObject health=m.getJSONObject("health");if(health.getInt("timeoutMs")!=8000||!"[\"booted\",\"codec-roundtrip\",\"export-ready\"]".equals(health.getJSONArray("requiredChecks").toString()))return false;
  JSONArray a=m.getJSONArray("files");if(a.length()!=FILES.size())return false;
  Set<String> seen=new TreeSet<>();Map<String,String> tree=new TreeMap<>();long total=0;
  for(int i=0;i<a.length();i++){JSONObject f=a.getJSONObject(i);String p=f.getString("path"),h=f.getString("sha256");
   if(f.length()!=4||!FILES.contains(p)||!seen.add(p)||!h.matches("[a-f0-9]{64}")||!"interface".equals(f.getString("kind")))return false;
   long n=f.getLong("sizeBytes");if(n<=0||n>OBJECT_MAX)return false;total+=n;tree.put(p,h);}
  List<String> joined=new ArrayList<>();for(Map.Entry<String,String> e:tree.entrySet())joined.add(e.getKey()+":"+e.getValue());
  return seen.equals(FILES)&&total<=TOTAL_MAX&&m.getLong("totalSizeBytes")==total&&m.getString("releaseId").equals("axiom-"+SurUpdater.sha256(String.join("\n",joined).getBytes(StandardCharsets.UTF_8)).substring(0,16));
 }catch(Exception e){return false;}}
 static final class HttpsTransport implements Transport{
  private volatile HttpsURLConnection live;
  public Response get(String route,String etag,int limit)throws Exception{
   if(!route.matches("stable\\.json|objects/[a-f0-9]{64}"))throw new IOException("route");
   HttpsURLConnection c=(HttpsURLConnection)new URL(BASE+route).openConnection();live=c;
   try{c.setInstanceFollowRedirects(false);c.setRequestMethod("GET");c.setUseCaches(false);c.setConnectTimeout(10000);c.setReadTimeout(15000);
    if(etag!=null)c.setRequestProperty("If-None-Match",etag);int status=c.getResponseCode();
    if(status!=200)return new Response(status,new byte[0],c.getHeaderField("ETag"));
    try(InputStream in=c.getInputStream()){return new Response(status,SurUpdater.readAll(in,limit),c.getHeaderField("ETag"));}
   }finally{c.disconnect();live=null;}
  }
  public void cancel(){HttpsURLConnection c=live;if(c!=null)c.disconnect();}
 }
}
