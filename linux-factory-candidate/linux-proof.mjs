import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir,stat} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const exe=resolve(process.argv[2]),temp=resolve(process.argv[3]),down=join(process.env.HOME,'Downloads');await mkdir(temp,{recursive:true});await mkdir(down,{recursive:true});
const hash=x=>createHash('sha256').update(x).digest('hex');
const wait=async(fn,ms=35000)=>{let end=Date.now()+ms,err;do{try{let x=await fn();if(x)return x}catch(e){err=e};await sleep(300)}while(Date.now()<end);throw Error('timeout '+(err?.message||''))};
const driver=spawn('WebKitWebDriver',['--port=17646'],{stdio:'inherit',env:{...process.env,APPIMAGE_EXTRACT_AND_RUN:'1',TAURI_WEBVIEW_AUTOMATION:'true'}});
let sid;
async function call(method,path,body){const res=await fetch('http://127.0.0.1:17646'+path,{method,signal:AbortSignal.timeout(55000),...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});const d=await res.json();if(!res.ok||d.value?.error)throw Error(JSON.stringify(d));return d.value;}
async function launch(){console.log('Requesting actual AppImage automation session');let r=await call('POST','/session',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary:exe,args:[]},strictFileInteractability:false},firstMatch:[{}]}});sid=r.sessionId;assert.ok(sid);console.log('Native WebKit session established');}
const cmd=(m,p,b)=>call(m,'/session/'+sid+p,b),ev=script=>cmd('POST','/execute/sync',{script,args:[]});
async function close(){await cmd('DELETE','');sid=null;}
async function ready(){await wait(async()=>await ev("return document.readyState==='complete'&&!!document.querySelector('#files')&&typeof document.querySelector('#pick').onclick==='function'"));let x=await ev("return [location.href,location.origin,window.isSecureContext,typeof crypto.subtle,typeof CompressionStream,document.querySelector('#headline').textContent]");console.log('Real WebKit factory '+JSON.stringify(x));assert.equal(x[0],'sur://localhost/index.html');assert.equal(x[2],true);assert.equal(x[3],'object');assert.equal(x[4],'function');assert.equal(x[5],'Less space. Same image.');}
async function setFile(file){let el=await cmd('POST','/element',{using:'css selector',value:'#files'});let id=el['element-6066-11e4-a52e-4f735466cecf'];assert.ok(id);await cmd('POST','/element/'+id+'/value',{text:file,value:[file]});}
async function status(prefix){return wait(async()=>{let s=await ev("return document.querySelector('#status').textContent");if(s.startsWith('Unable'))throw Error(s);return s.startsWith(prefix)&&s;})}
const snap=async name=>writeFile(join(temp,name),Buffer.from(await cmd('GET','/screenshot'),'base64'));
const getFile=async p=>wait(async()=>{let s=await stat(p);return s.size>0&&await readFile(p)});
try{
 await wait(()=>call('GET','/status'));assert.equal((await readdir(dirname(exe))).length,1);await launch();await ready();await snap('visible-before.png');
 const n=64,stride=n*3,bmp=Buffer.alloc(54+stride*n);bmp.write('BM');bmp.writeUInt32LE(bmp.length,2);bmp.writeUInt32LE(54,10);bmp.writeUInt32LE(40,14);bmp.writeInt32LE(n,18);bmp.writeInt32LE(n,22);bmp.writeUInt16LE(1,26);bmp.writeUInt16LE(24,28);bmp.writeUInt32LE(stride*n,34);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){let k=54+y*stride+x*3;bmp[k]=x*3;bmp[k+1]=y*2;bmp[k+2]=128;}
 const input=join(temp,'synthetic.bmp');await writeFile(input,bmp);await setFile(input);console.log('Compress UI '+await status('Verified'));
 const pack=join(down,'synthetic.bmp.axm');await sleep(800);if(!(await stat(pack).catch(()=>null))){console.log('Automatic download not detected; trying visible app download link explicitly');const el=await cmd('POST','/element',{using:'css selector',value:'#status a[download]'});console.log('Visible output link '+await ev("return document.querySelector('#status a').href.split('/').slice(0,3).join('/')"));await cmd('POST','/element/'+el['element-6066-11e4-a52e-4f735466cecf']+'/click',{});}const packed=await getFile(pack);assert.equal(packed.slice(0,4).toString(),'AXW1');assert.ok(packed.length<bmp.length);console.log('Native downloaded AXW1 '+bmp.length+'→'+packed.length+' bytes SHA256 '+hash(packed));
 await ev("document.querySelector('#restore').click();return true");await setFile(pack);console.log('Restore UI '+await status('Restored and verified'));const restorePath=join(down,'synthetic.bmp');await sleep(800);if(!(await stat(restorePath).catch(()=>null))){console.log('Trying visible restore download link explicitly');const el=await cmd('POST','/element',{using:'css selector',value:'#status a[download]'});await cmd('POST','/element/'+el['element-6066-11e4-a52e-4f735466cecf']+'/click',{});}const restored=await getFile(restorePath);assert.deepEqual(restored,bmp);console.log('Native downloaded byte-exact restore SHA256 '+hash(restored));await snap('visible-restored.png');
 await ev("localStorage.setItem('axiom-test-only-marker','synthetic-storage-roundtrip');return true");await close();await sleep(1200);await launch();await ready();assert.equal(await ev("return localStorage.getItem('axiom-test-only-marker')"),'synthetic-storage-roundtrip');await ev("localStorage.removeItem('axiom-test-only-marker');return true");await close();console.log('PASS actual offline AppImage WebKitGTK roundtrip and persistent reopen');
}finally{if(sid)await close().catch(()=>{});driver.kill('SIGTERM');}
