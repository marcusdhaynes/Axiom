package com.somniel.axiom.preview;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class OfflineAppTest {
 @Test public void performsAppActionFromPackagedAssets() throws Exception {
  try(ActivityScenario<MainActivity> scenario=ActivityScenario.launch(MainActivity.class)){
   String script="(() => { if(!document.querySelector('#restore')||document.readyState==='loading')return false; if(window.apkProof===undefined){window.apkProof=false;import(new URL('codec.mjs',document.baseURI).href).then(async ({pack,unpack})=>{const source=new Uint8Array([13,21,34,0,55]); const archive=await pack('roundtrip.bin',source);const item=await unpack(archive);window.apkProof=item.name==='roundtrip.bin'&&item.data.join(',')===source.join(',')&&document.querySelector('#restore')!==null;}).catch(e=>{window.apkError=String(e);});}return window.apkProof;})()";
   for(int i=0;i<40;i++){
    CountDownLatch done=new CountDownLatch(1);
    AtomicReference<String> result=new AtomicReference<>();
    scenario.onActivity(a->a.content.evaluateJavascript(script,value->{result.set(value);done.countDown();}));
    if(done.await(2,TimeUnit.SECONDS)&&"true".equals(result.get()))return;
    Thread.sleep(500);
   }
   CountDownLatch diag=new CountDownLatch(1);
   AtomicReference<String> info=new AtomicReference<>();
   scenario.onActivity(a->a.content.evaluateJavascript("JSON.stringify({url:location.href,title:document.title,secure:isSecureContext,proof:window.apkProof,error:window.apkError,status:document.getElementById('status')?.textContent})",value->{info.set(value);diag.countDown();}));
   diag.await(2,TimeUnit.SECONDS);
   fail("Packaged app action did not pass: "+info.get());
  }
 }
}
