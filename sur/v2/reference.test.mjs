import {test} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import crypto from 'node:crypto';import {pathToFileURL} from 'node:url';
import {AxiomContentFixture,publishFixture,BASE,KEY,FILES} from './reference.mjs';
import {sign} from '../shared/sur.mjs';
test('actual packaged codec, offline data, app-scoped signature, differential atomic lifecycle',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'axiom-v2-'));
 try{
 const input=path.resolve('sur/dist/interface');const dir=path.join(root,'interface');fs.cpSync(input,dir,{recursive:true});
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const other=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 let now=Date.now(),calls=[],current,etag='v1',malformed=false,cancel=false;
 const fetchFn=async(url,opts)=>{
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
  assert.ok(!opts.body);calls.push(url);
  if(url===BASE+'stable.json'){
   if(opts.headers?.['If-None-Match']===etag)return new Response(null,{status:304});
   return new Response(JSON.stringify(current.manifest),{headers:{etag}});
  }
  assert.match(url,/^https:\/\/marcusdhaynes\.github\.io\/Axiom\/sur-v2\/objects\/[a-f0-9]{64}$/);
  const data=current.objects.get(url.split('/').at(-1));assert.ok(data);
  if(cancel)engine.close();
  return new Response(malformed?Buffer.alloc(data.length,0):data);
 };
 let engine=new AxiomContentFixture({root,pin:publicKey,fetchFn,now:()=>now});
 const userFile=path.join(root,'user-original.png');const userBytes=Buffer.from('synthetic photo privacy fixture');fs.writeFileSync(userFile,userBytes);
 const legacy=path.join(root,'sur');fs.mkdirSync(legacy);fs.writeFileSync(path.join(legacy,'state.json'),'unchanged legacy');
 const original=publishFixture(dir,1,privateKey,publicKey);current=original;
 assert.equal((await engine.check()).status,'closed');assert.equal(calls.length,0);
 let result=await engine.check({foreground:true,metered:false});assert.equal(result.status,'staged');assert.equal(result.filesDownloaded,FILES.length);
 let slot=engine.boot();
 // Import exact downloaded codec, not a mock, and test image-like BMP bytes.
 const codec=await import(pathToFileURL(path.join(engine.dir,'slots',slot,'codec.mjs')));
 const bmp=Buffer.alloc(4096,33);bmp.write('BM');bmp.writeInt32LE(64,18);bmp.writeUInt16LE(24,28);
 const packed=await codec.pack('original.bmp',new Uint8Array(bmp));const unpacked=await codec.unpack(packed);
 assert.equal(unpacked.name,'original.bmp');assert.deepEqual(Buffer.from(unpacked.data),bmp);
 assert.equal(engine.healthOk({booted:true,codecRoundtrip:true,exportReady:true}),slot);
 assert.equal((await engine.check({foreground:true})).status,'throttled');
 engine=new AxiomContentFixture({root,pin:publicKey,fetchFn,now:()=>now});
 calls=[];assert.equal((await engine.check({foreground:true})).status,'throttled');assert.equal(calls.length,0);
 now+=21600001;assert.equal((await engine.check({foreground:true})).status,'unchanged');assert.equal(calls.length,1);
 const unchanged=publishFixture(dir,2,privateKey,publicKey,original.manifest);assert.equal(unchanged.reused,true);assert.deepEqual(unchanged.manifest,original.manifest);
 fs.appendFileSync(path.join(dir,'index.html'),'<!-- fixture candidate -->');
 current=publishFixture(dir,2,privateKey,publicKey,original.manifest);etag='v2';
 now+=21600001;calls=[];result=await engine.check({foreground:true});assert.equal(result.status,'staged');assert.equal(result.filesDownloaded,1);assert.equal(calls.length,2);
 const pending=engine.boot();assert.notEqual(pending,slot);assert.equal(engine.boot(),slot);
 assert.ok(engine.state.quarantine.includes(pending));assert.equal(engine.state.highest,2);
 fs.appendFileSync(path.join(dir,'index.html'),'<!-- next -->');
 current=publishFixture(dir,3,privateKey,publicKey);etag='v3';
 const good=current;current={...current,manifest:sign({...current.manifest,blobBaseUrl:'https://example.com/'},privateKey,KEY)};
 now+=21600001;calls=[];assert.equal((await engine.check({foreground:true})).reason,'untrusted');assert.equal(calls.length,1);
 current={...good,manifest:sign(good.manifest,other.privateKey,KEY)};
 now+=21600001;assert.equal((await engine.check({foreground:true})).reason,'untrusted');
 current=good;malformed=true;now+=21600001;assert.equal((await engine.check({foreground:true})).reason,'integrity');
 malformed=false;cancel=true;now+=21600001;assert.match((await engine.check({foreground:true})).reason,/cancelled/);cancel=false;
 now+=21600001;assert.equal((await engine.check({foreground:true})).status,'staged');assert.equal(engine.boot(),good.manifest.releaseId);
 assert.equal(engine.healthOk({booted:true,codecRoundtrip:false,exportReady:true}),slot);
 current=original;etag='v1';now+=21600001;assert.equal((await engine.check({foreground:true})).status,'current'); // old current is safe, never stages rollback
 assert.equal(engine.state.highest,3);
 fs.writeFileSync(path.join(dir,'app.js'),Buffer.alloc(3*1024*1024,1));
 current=publishFixture(dir,4,privateKey,publicKey);etag='v4';now+=21600001;calls=[];
 assert.equal((await engine.check({foreground:true,metered:true})).status,'deferred');assert.equal(calls.length,1);
 assert.deepEqual(fs.readFileSync(userFile),userBytes);assert.equal(fs.readFileSync(path.join(legacy,'state.json'),'utf8'),'unchanged legacy');
 console.log('PASS exact packaged BMP roundtrip; unchanged conditional, one-object delta, cancellation, corruption, wrong pin, wrong origin, rollback, metered deferral, original data and legacy store untouched');
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
