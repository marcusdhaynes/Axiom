// Windows hosted-runner-only CDP fixture, local synthetic BMP; no real files or account.
import {writeFile,readFile,mkdir,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const mode=process.argv[2], temp=resolve(process.argv[3]), PORT=19222;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const poll=async(fn,ms=25000)=>{let end=Date.now()+ms,last;do{try{const v=await fn();if(v)return v}catch(e){last=e}await sleep(350)}while(Date.now()<end);throw Error('wait expired '+(last?.message||''));};
const hash=b=>createHash('sha256').update(b).digest('hex');
const target=await poll(async()=>{let a=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();return a.find(x=>x.url==='http://sur.localhost/index.html'&&x.webSocketDebuggerUrl)});
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true});});
let id=0,pending=new Map();
ws.addEventListener('message',e=>{let m=JSON.parse(e.data);if(!pending.has(m.id))return;let {ok,no}=pending.get(m.id);pending.delete(m.id);m.error?no(Error(JSON.stringify(m.error))):ok(m.result);});
async function call(method,params={}){let n=++id;return await Promise.race([new Promise((ok,no)=>{pending.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}));}),sleep(15000).then(()=>{throw Error('CDP timeout '+method)})]);}
async function evaluate(expression){let r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
try{
 await poll(async()=>await evaluate("document.readyState==='complete' && !!document.querySelector('#files') && typeof document.querySelector('#pick').onclick==='function'"));
 assert.equal(await evaluate("location.origin"),'http://sur.localhost');assert.equal(await evaluate("window.isSecureContext"),true);
 assert.equal(await evaluate("document.querySelector('#headline').textContent"),'Less space. Same image.');
 assert.equal(await evaluate("fetch('/sw.js').then(x=>x.status)"),404);
 assert.equal(await evaluate("fetch('/state.json').then(x=>x.status)"),404);
 if(mode==='verify-restart'){
  assert.equal(await evaluate("localStorage.getItem('axiom-test-only-marker')"),'synthetic-storage-roundtrip');
  console.log('PASS synthetic localStorage marker retained across exact EXE normal close/relaunch');await evaluate("localStorage.removeItem('axiom-test-only-marker')");process.exitCode=0;
 }else{
  await mkdir(temp,{recursive:true});const down=join(temp,'downloads');await mkdir(down,{recursive:true});
  // BMP 64 x 64, 24-bit; every pixel generated locally with no real picture.
  const n=64, stride=n*3, bmp=Buffer.alloc(54+stride*n);bmp.write('BM');bmp.writeUInt32LE(bmp.length,2);bmp.writeUInt32LE(54,10);bmp.writeUInt32LE(40,14);bmp.writeInt32LE(n,18);bmp.writeInt32LE(n,22);bmp.writeUInt16LE(1,26);bmp.writeUInt16LE(24,28);bmp.writeUInt32LE(stride*n,34);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){let k=54+y*stride+x*3;bmp[k]=x*3;bmp[k+1]=y*2;bmp[k+2]=128;}
  const input=join(temp,'synthetic.bmp');await writeFile(input,bmp);
  await call('Page.enable');await call('DOM.enable');await call('Page.setDownloadBehavior',{behavior:'allow',downloadPath:down});
  const setFile=async file=>{let {root}=await call('DOM.getDocument');let {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector:'#files'});await call('DOM.setFileInputFiles',{nodeId,files:[file]});};
  const waitFile=async p=>await poll(async()=>{let s=await stat(p);return s.size>0&&await readFile(p)});
  await setFile(input);
  await poll(async()=>{let s=await evaluate("document.querySelector('#status').textContent");if(s.startsWith('Unable'))throw Error(s);return s.startsWith('Verified')&&s});
  const packedPath=join(down,'synthetic.bmp.axm'), packed=await waitFile(packedPath);
  assert.equal(packed.slice(0,4).toString(),'AXW1');assert.ok(packed.length<bmp.length);
  console.log('PASS file-input→actual downloaded AXW1 '+bmp.length+'→'+packed.length+' bytes; SHA256 '+hash(packed));
  // Preserve the actual downloaded packed data; restore via existing UI input.
  await evaluate("document.querySelector('#restore').click()");
  await setFile(packedPath);
  await poll(async()=>{let s=await evaluate("document.querySelector('#status').textContent");if(s.startsWith('Unable'))throw Error(s);return s.startsWith('Restored and verified')&&s});
  const restored=await waitFile(join(down,'synthetic.bmp'));assert.deepEqual(restored,bmp);
  console.log('PASS exact actual restored file SHA256 '+hash(restored)+'; original SHA256 '+hash(bmp));
  await evaluate("localStorage.setItem('axiom-test-only-marker','synthetic-storage-roundtrip')");
 }
}finally{ws.close();} 
