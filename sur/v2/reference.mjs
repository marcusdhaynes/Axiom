// Axiom-only reference candidate. NOT wired to existing native APK or production.
import fs from 'node:fs';
import path from 'node:path';
import {buildManifest,signOrReuse,verify,validate,gates,sha256} from '../shared/sur.mjs';
export const BASE='https://marcusdhaynes.github.io/Axiom/sur-v2/';
export const KEY='axiom-sur-2026-1';
export const FILES=['LICENSE-purejsimage.txt','app.js','codec.mjs','icon.svg','index.html','jpeg-engine.mjs','manifest.webmanifest'];
const MAX=25*1024*1024,TOTAL=128*1024*1024, METERED=2*1024*1024, WAIT=6*3600e3;
const checked=m=>validate(m,{rawBytes:Buffer.byteLength(JSON.stringify(m))}).ok &&
 m.appId==='axiom'&&m.channel==='stable'&&m.entrypoint==='index.html'&&m.blobBaseUrl===BASE+'objects/'&&
 m.files.map(f=>f.path).sort().join('|')===FILES.join('|')&&m.files.every(f=>f.sizeBytes>0&&f.sizeBytes<=MAX&&f.kind==='interface')&&
 m.totalSizeBytes<=TOTAL&&m.health.timeoutMs===8000&&m.health.requiredChecks.join('|')==='booted|codec-roundtrip|export-ready';
export function publishFixture(dir,build,key,pub,previous=null){
 const files=FILES.map(p=>{const f=path.join(dir,p);if(!fs.lstatSync(f).isFile())throw Error('non-regular file');return {path:p,data:fs.readFileSync(f)}});
 if(fs.readdirSync(dir).sort().join('|')!==FILES.join('|'))throw Error('unreviewed file');
 const {manifest,objects}=buildManifest({appId:'axiom',files,version:'1.0.'+build,buildNumber:build,createdAt:'2026-12-23T00:00:00Z',blobBaseUrl:BASE+'objects/',health:{timeoutMs:8000,requiredChecks:['booted','codec-roundtrip','export-ready']}});
 if(previous&&previous.releaseId===manifest.releaseId){
  if(!checked(previous)||!verify(previous,{[KEY]:pub}))throw Error('bad previous');
  return {manifest:previous,objects,reused:true};
 }
 if(previous&&build<=previous.buildNumber)throw Error('not monotonic');
 const signed=signOrReuse(manifest,null,key,pub,KEY).manifest;
 if(!checked(signed)||!verify(signed,{[KEY]:pub}))throw Error('untrusted release');
 return {manifest:signed,objects,reused:false};
}
export class AxiomContentFixture {
 constructor({root,pin,fetchFn,now=Date.now}) {
  Object.assign(this,{root,pin,fetchFn,now});this.dir=path.join(root,'axiom-sur-v2');
  for(const p of ['objects','slots'])fs.mkdirSync(path.join(this.dir,p),{recursive:true});
  this.statePath=path.join(this.dir,'state.json');
  this.state=fs.existsSync(this.statePath)?JSON.parse(fs.readFileSync(this.statePath,'utf8')):{current:'factory',build:0,highest:0,last:null,etag:null,pending:null,quarantine:[]};
  this.controller=null;this.save();
 }
 save(){const tmp=this.statePath+'.tmp';fs.writeFileSync(tmp,JSON.stringify(this.state));fs.renameSync(tmp,this.statePath);}
 close(){this.controller?.abort();}
 async request(relative,options={}){
  if(!/^(stable.json|objects\/[a-f0-9]{64})$/.test(relative))throw Error('invalid route');
  const r=await this.fetchFn(BASE+relative,{...options,method:'GET',redirect:'error',credentials:'omit',signal:this.controller.signal});
  if(this.controller.signal.aborted||r.redirected)throw Error('cancelled/redirected');
  if(r.url&&r.url!==BASE+relative)throw Error('origin mismatch');
  return r;
 }
 async body(r,cap){
  let size=0,parts=[];if(!r.body)throw Error('missing body');
  for await(const d of r.body){if(this.controller.signal.aborted)throw Error('cancelled');size+=d.length;if(size>cap)throw Error('oversize');parts.push(d);}
  return Buffer.concat(parts);
 }
 async check({foreground=false,metered=true,charging=false}={}){
  if(!foreground)return {status:'closed'};
  if(this.controller||this.state.pending)return {status:'busy'};
  const now=this.now();
  if(this.state.last!==null&&now-this.state.last<WAIT)return {status:'throttled'};
  this.controller=new AbortController();
  this.state.last=now;this.save();
  try{
   const headers=this.state.etag?{'If-None-Match':this.state.etag}:{};
   const r=await this.request('stable.json',{headers});
   if(r.status===304)return {status:'unchanged'};
   if(r.status!==200)throw Error('manifest HTTP');
   const raw=await this.body(r,256*1024),m=JSON.parse(raw);
   if(!verify(m,{[KEY]:this.pin})||!checked(m))throw Error('untrusted');
   if(m.releaseId===this.state.current){this.state.etag=r.headers.get('etag');this.save();return {status:'current'};}
   if(gates(m,{floorBuild:this.state.highest+1,now})||this.state.quarantine.includes(m.releaseId))throw Error('gated');
   const missing=new Map();
   for(const f of m.files){
    const p=path.join(this.dir,'objects',f.sha256);
    if(!fs.existsSync(p)||sha256(fs.readFileSync(p))!==f.sha256)missing.set(f.sha256,f);
   }
   const delta=[...missing.values()].reduce((sum,f)=>sum+f.sizeBytes,0);
   if((metered&&delta>METERED)||(delta>MAX&&(metered||!charging)))return {status:'deferred',delta};
   for(const f of missing.values()){
    const o=await this.request('objects/'+f.sha256);
    if(o.status!==200)throw Error('object HTTP');
    const bytes=await this.body(o,f.sizeBytes);
    if(bytes.length!==f.sizeBytes||sha256(bytes)!==f.sha256)throw Error('integrity');
    const p=path.join(this.dir,'objects',f.sha256);fs.writeFileSync(p+'.tmp',bytes);fs.renameSync(p+'.tmp',p);
   }
   if(this.controller.signal.aborted)throw Error('cancelled');
   const dst=path.join(this.dir,'slots',m.releaseId);
   if(fs.existsSync(dst))throw Error('slot exists');
   const temp=dst+'.staging';
   fs.rmSync(temp,{recursive:true,force:true});fs.mkdirSync(temp);
   for(const f of m.files){
    const b=fs.readFileSync(path.join(this.dir,'objects',f.sha256));
    if(sha256(b)!==f.sha256||b.length!==f.sizeBytes)throw Error('cache integrity');
    fs.writeFileSync(path.join(temp,f.path),b);
   }
   fs.writeFileSync(path.join(temp,'.complete'),raw);fs.renameSync(temp,dst);
   Object.assign(this.state,{pending:m.releaseId,pendingBuild:m.buildNumber,highest:m.buildNumber,booted:false,etag:r.headers.get('etag')});this.save();
   return {status:'staged',filesDownloaded:missing.size,delta};
  }catch(e){return {status:'rejected',reason:e.message};}
  finally{this.controller=null;}
 }
 boot(){if(!this.state.pending)return this.state.current;if(this.state.booted)return this.rollback();this.state.booted=true;this.save();return this.state.pending;}
 healthOk({booted,codecRoundtrip,exportReady}={}){if(!this.state.pending||!this.state.booted||!booted||!codecRoundtrip||!exportReady)return this.rollback();this.state.current=this.state.pending;this.state.build=this.state.pendingBuild;this.state.pending=null;this.save();return this.state.current;}
 rollback(){if(this.state.pending)this.state.quarantine.push(this.state.pending);this.state.pending=null;this.state.etag=null;this.save();return this.state.current;}
}
