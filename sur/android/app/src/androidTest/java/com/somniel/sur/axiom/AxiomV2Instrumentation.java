package com.somniel.sur.axiom;
import android.app.*;import android.content.*;import android.os.Bundle;import android.util.Base64;import android.webkit.WebView;
import org.json.*;import java.io.*;import java.util.*;import java.util.concurrent.*;import java.nio.charset.StandardCharsets;import java.nio.file.Files;import java.security.*;import java.security.spec.ECGenParameterSpec;
public final class AxiomV2Instrumentation extends Instrumentation {
 @Override public void onCreate(Bundle b){super.onCreate(b);start();}
 static void eq(Object a,Object b){if(!Objects.equals(a,b))throw new AssertionError(a+" != "+b);}
 static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
 @Override public void onStart(){
  Bundle out=new Bundle();try{
   Context c=getTargetContext();
   KeyPairGenerator gen=KeyPairGenerator.getInstance("EC");gen.initialize(new ECGenParameterSpec("secp256r1"));KeyPair k=gen.generateKeyPair();
   Map<String,byte[]> files=new TreeMap<>();for(String p:AxiomContentUpdater.FILES)try(InputStream in=c.getAssets().open("www/"+p)){files.put(p,SurUpdater.readAll(in,25<<20));}
   final class Transport implements AxiomContentUpdater.Transport{
    int calls;String etag="v1";JSONObject manifest;Map<String,byte[]> objects=new HashMap<>();boolean bad,cancel;AxiomContentUpdater client;
    void release(int n,KeyPair key,String base)throws Exception{
     JSONArray a=new JSONArray();List<String> tree=new ArrayList<>();objects.clear();long total=0;
     for(Map.Entry<String,byte[]> e:files.entrySet()){
      String h=SurUpdater.sha256(e.getValue());a.put(new JSONObject().put("path",e.getKey()).put("kind","interface").put("sha256",h).put("sizeBytes",e.getValue().length));
      total+=e.getValue().length;tree.add(e.getKey()+":"+h);objects.put(h,e.getValue());}
     manifest=new JSONObject().put("schemaVersion",2).put("appId","axiom").put("channel","stable").put("releaseId","axiom-"+SurUpdater.sha256(bytes(String.join("\n",tree))).substring(0,16))
      .put("version","1.0."+n).put("buildNumber",n).put("createdAt","2026-12-23T00:00:00Z").put("expiresAt",JSONObject.NULL)
      .put("minNativeVersion","1.0.0").put("minSurVersion","0.1.0").put("bridge",new JSONObject().put("min",1).put("max",1))
      .put("entrypoint","index.html").put("blobBaseUrl",base).put("files",a).put("totalSizeBytes",total).put("rollout",new JSONObject().put("percent",100))
      .put("health",new JSONObject().put("timeoutMs",8000).put("requiredChecks",new JSONArray(Arrays.asList("booted","codec-roundtrip","export-ready"))));
     Signature s=Signature.getInstance("SHA256withECDSA");s.initSign(key.getPrivate());s.update(bytes(SurUpdater.canonical(manifest)));manifest.put("signature",new JSONObject().put("algorithm","ecdsa-p256-sha256").put("keyId",AxiomContentUpdater.KEY).put("value",Base64.encodeToString(s.sign(),Base64.NO_WRAP)));etag="v"+n;
    }
    public AxiomContentUpdater.Response get(String route,String previous,int limit)throws Exception{
     calls++;if(route.equals("stable.json"))return new AxiomContentUpdater.Response(etag.equals(previous)?304:200,bytes(manifest.toString()),etag);
     if(!route.matches("objects/[a-f0-9]{64}"))throw new AssertionError(route);
     byte[] b=objects.get(route.substring(8));if(b==null||b.length>limit)throw new AssertionError("unexpected object");
     if(cancel)client.pause();return new AxiomContentUpdater.Response(200,bad?new byte[b.length]:b,null);}
    public void cancel(){}
   }
   Transport t=new Transport();long[] time={System.currentTimeMillis()};
   String pub=Base64.encodeToString(k.getPublic().getEncoded(),Base64.NO_WRAP),dir="axiom-v2-instrument-"+UUID.randomUUID();
   AxiomContentUpdater u=new AxiomContentUpdater(c,pub,t,()->time[0],dir);t.client=u;
   File original=new File(c.getFilesDir(),"axiom-test-user-data");Files.write(original.toPath(),bytes("original retained"));
   t.release(1,k,AxiomContentUpdater.BASE+"objects/");
   eq(u.check(false,false),"closed");eq(t.calls,0);u.fixtureForeground();eq(u.check(false,false),"staged");eq(t.calls,1+files.size());
   eq(u.activeSlot(),null);u.onBoot();String v1=u.activeSlot().getName();u.healthOk();
   u=new AxiomContentUpdater(c,pub,t,()->time[0],dir);t.client=u;u.onBoot();u.fixtureForeground();eq(u.activeSlot().getName(),v1);eq(u.check(false,false),"throttled");
   time[0]+=21600001;t.calls=0;eq(u.check(false,false),"unchanged");eq(t.calls,1);
   files.put("index.html",bytes("fixture changed"));t.release(2,k,AxiomContentUpdater.BASE+"objects/");time[0]+=21600001;t.calls=0;
   eq(u.check(false,false),"staged");eq(t.calls,2);eq(u.activeSlot().getName(),v1);u.onBoot();if(v1.equals(u.activeSlot().getName()))throw new AssertionError("did not switch");
   u.onBoot();eq(u.activeSlot().getName(),v1);eq(u.prefs.getInt("highest",0),2);
   files.put("index.html",bytes("second fixture"));time[0]+=21600001;t.release(3,k,"https://invalid.example/");eq(u.check(false,false),"untrusted");
   time[0]+=21600001;t.release(3,gen.generateKeyPair(),AxiomContentUpdater.BASE+"objects/");eq(u.check(false,false),"untrusted");
   time[0]+=21600001;t.release(3,k,AxiomContentUpdater.BASE+"objects/");t.bad=true;eq(u.check(false,false),"corrupt");t.bad=false;
   time[0]+=21600001;t.cancel=true;eq(u.check(false,false),"cancelled");t.cancel=false;u.fixtureForeground();
   time[0]+=21600001;eq(u.check(false,false),"staged");u.onBoot();u.rollback();u.onBoot();eq(u.activeSlot().getName(),v1);
   files.put("app.js",new byte[3<<20]);time[0]+=21600001;t.release(4,k,AxiomContentUpdater.BASE+"objects/");t.calls=0;eq(u.check(true,false),"deferred");eq(t.calls,1);
   eq(new String(Files.readAllBytes(original.toPath()),StandardCharsets.UTF_8),"original retained");
   eq(new AxiomContentUpdater(c).check(false,true),"disabled");
   // Actual MainActivity, not a simulated DOM: verify local shell and layer-specific egress policy.
   Intent launch=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
   Activity a=startActivitySync(launch);java.lang.reflect.Field field=a.getClass().getDeclaredField("web");field.setAccessible(true);WebView web=(WebView)field.get(a);
   final String[] status={null};for(int i=0;i<60;i++){
    CountDownLatch latch=new CountDownLatch(1);runOnMainSync(()->web.evaluateJavascript("!!document.getElementById('drop')",value->{status[0]=value;latch.countDown();}));
    if(!latch.await(3,TimeUnit.SECONDS))throw new AssertionError("web callback");
    if("true".equals(status[0]))break;Thread.sleep(500);
   }eq(status[0],"true");
   runOnMainSync(()->{eq(web.getSettings().getBlockNetworkLoads(),true);web.evaluateJavascript("(async()=>{try{await fetch('https://example.invalid/axiom-egress');window.egress='bad'}catch(e){window.egress='blocked'}})()",null);});
   for(int i=0;i<20;i++){
    CountDownLatch latch=new CountDownLatch(1);runOnMainSync(()->web.evaluateJavascript("window.egress||''",value->{status[0]=value;latch.countDown();}));
    if(!latch.await(3,TimeUnit.SECONDS))throw new AssertionError("egress callback");
    if("\"blocked\"".equals(status[0]))break;Thread.sleep(500);
   }eq(status[0],"\"blocked\"");runOnMainSync(a::finish);
   out.putString("stream","PASS native updater exact assets: 304, delta, throttle, cancel, wrong pin/origin, integrity, rollback, metered defer, data kept, default disabled");
   finish(Activity.RESULT_OK,out);
  }catch(Throwable e){out.putString("stream","FAIL "+android.util.Log.getStackTraceString(e));finish(Activity.RESULT_CANCELED,out);}
 }
}
