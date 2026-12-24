// Disabled, local staging-only proposal. No network, key access or deployment.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import cfg from './production-config.json' with {type:'json'};
const BASE='https://marcusdhaynes.github.io/Axiom/sur-v2/', KEY='axiom-sur-2026-1', REPO='marcusdhaynes/Axiom';
const FILES=['LICENSE-purejsimage.txt','app.js','codec.mjs','icon.svg','index.html','jpeg-engine.mjs','manifest.webmanifest'];
const sha=d=>crypto.createHash('sha256').update(d).digest('hex');
const check=(ok,label)=>{if(!ok)throw Error(label)};
export function canonical(v){
 if(v===null||typeof v==='boolean')return JSON.stringify(v);
 if(typeof v==='number'){check(Number.isSafeInteger(v),'noninteger');return String(v);}
 if(typeof v==='string'){check(v.isWellFormed(),'lone surrogate');return JSON.stringify(v);}
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 check(v&&typeof v==='object','invalid json');
 return '{'+Object.keys(v).sort().map(k=>canonical(k)+':'+canonical(v[k])).join(',')+'}';
}
const payload=m=>{const {signature,...rest}=m;return Buffer.from(canonical(rest));};
export function descriptor(dir,{sourceSha,runId,runAttempt,runNumber,artifactId,artifactDigest,createdAt,requestId}){
 check(/^[0-9a-f]{40}$/.test(sourceSha)&&[runId,runAttempt,artifactId].every(x=>/^[1-9][0-9]{0,19}$/.test(x))&&/^sha256:[0-9a-f]{64}$/.test(artifactDigest),'bad provenance');
 check(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(createdAt)&&new Date(createdAt).toISOString().replace('.000Z','Z')===createdAt,'bad request/timestamp');
 check(Number.isSafeInteger(runNumber)&&runNumber>0&&runNumber<2_000_000_000,'bad build');
 check(fs.readdirSync(dir).sort().join('|')===FILES.join('|'),'unexpected local interface file');
 const objects=new Map(),files=FILES.map(p=>{
  const f=path.join(dir,p);check(fs.lstatSync(f).isFile(),'nonregular file');const d=fs.readFileSync(f);
  check(d.length>0&&d.length<=25*1024*1024,'oversized object');
  const h=sha(d);objects.set(h,d);return {path:p,kind:'interface',sizeBytes:d.length,sha256:h};
 });
 const total=files.reduce((n,f)=>n+f.sizeBytes,0);check(total<=128*1024*1024,'oversized bundle');
 const m={schemaVersion:2,appId:'axiom',channel:'stable',releaseId:'axiom-'+sha(Buffer.from(files.map(f=>f.path+':'+f.sha256).join('\n'))).slice(0,16),version:'1.0.0',buildNumber:1_000_000+runNumber,createdAt,expiresAt:null,minNativeVersion:'1.0.0',minSurVersion:'0.1.0',bridge:{min:1,max:1},entrypoint:'index.html',blobBaseUrl:BASE+'objects/',files,totalSizeBytes:total,rollout:{percent:100},health:{timeoutMs:8000,requiredChecks:['booted','codec-roundtrip','export-ready']}};
 const dispatch={request_id:requestId,repository:REPO,app_id:'axiom',source_sha:sourceSha,run_id:String(runId),run_attempt:String(runAttempt),artifact_id:String(artifactId),artifact_digest:artifactDigest,created_at:createdAt,descriptor_sha256:sha(payload(m))};
 return {manifest:m,objects,dispatch};
}
function verify(m,signed,pin){
 check(canonical(Object.keys(signed).sort())===canonical([...Object.keys(m),'signature'].sort())&&payload(signed).equals(payload(m)),'central manifest mismatch');
 const s=signed.signature;check(s&&Object.keys(s).sort().join('|')==='algorithm|keyId|value'&&s.algorithm==='ecdsa-p256-sha256'&&s.keyId===KEY,'wrong signing identity');
 const b=Buffer.from(s.value,'base64');check(b.toString('base64')===s.value&&b.length>=8&&b.length<=72&&b[0]===0x30&&b[1]===b.length-2,'invalid DER');
 const k=crypto.createPublicKey({key:Buffer.from(pin,'base64'),format:'der',type:'spki'});check(k.asymmetricKeyType==='ec'&&k.asymmetricKeyDetails.namedCurve==='prime256v1','wrong pin curve');
 check(crypto.verify('sha256',payload(signed),{key:k,dsaEncoding:'der'},b),'bad signature');
 return true;
}
export function verifyCentralResponse(candidate,signed,pin){return verify(candidate.manifest,signed,pin);}
export function unchanged(candidate,previous,pin){
 if(!previous||previous.releaseId!==candidate.manifest.releaseId)return null;
 const {signature,...unsigned}=previous;check(Object.keys(unsigned).sort().join('|')===Object.keys(candidate.manifest).sort().join('|')&&Number.isSafeInteger(unsigned.buildNumber)&&unsigned.buildNumber<=candidate.manifest.buildNumber,'old manifest shape/floor');verify(unsigned,previous,pin);
 const expected=candidate.manifest,comparable=['schemaVersion','appId','channel','releaseId','expiresAt','minNativeVersion','minSurVersion','bridge','entrypoint','blobBaseUrl','files','totalSizeBytes','rollout','health'];
 for(const key of comparable)check(canonical(previous[key])===canonical(expected[key]),'previous content/policy differs');
 return previous;
}
// This function is intentionally inert on main: no live workflow invokes it.
// It writes only into a newly created v2 directory under a supplied staging root,
// without touching ordinary website files, legacy feed, or GitHub state.
export function stage(candidate,signed,stagingRoot,configuration=cfg){
 check(configuration.enabled===true&&configuration.nativePinProvisioned===true&&configuration.authority.policyApproved===true&&/^sha256:[a-f0-9]{64}$/.test(configuration.authority.workflowDigest||'')&&configuration.repository===REPO&&configuration.appId==='axiom'&&configuration.keyId===KEY&&configuration.blobBaseUrl===BASE+'objects/'&&configuration.manifestUrl===BASE+'stable.json'&&configuration.publicSpkiB64,'publisher disabled/unprovisioned');
 verifyCentralResponse(candidate,signed,configuration.publicSpkiB64);
 const dst=path.join(stagingRoot,'sur-v2');check(!fs.existsSync(dst),'v2 destination already exists');
 const temp=fs.mkdtempSync(path.join(stagingRoot,'.axiom-v2-'));
 try{fs.mkdirSync(path.join(temp,'objects'));
  for(const f of signed.files){const b=candidate.objects.get(f.sha256);check(b&&b.length===f.sizeBytes&&sha(b)===f.sha256,'invalid local object');fs.writeFileSync(path.join(temp,'objects',f.sha256),b);}
  fs.writeFileSync(path.join(temp,'stable.json'),canonical(signed)+'\n');fs.renameSync(temp,dst);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
 return dst;
}
