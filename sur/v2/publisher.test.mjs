import {test} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import crypto from 'node:crypto';
import cfg from './production-config.json' with {type:'json'};
import {canonical,descriptor,verifyCentralResponse,unchanged,stage} from './publisher.mjs';
test('disabled production, exact descriptor, scoped signature, atomic sibling staging and unchanged reuse',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'axiom-publisher-'));
 try{
  const dir=path.join(root,'interface');fs.cpSync('sur/v2-fixture-interface',dir,{recursive:true});
  const meta={sourceSha:'a'.repeat(40),runId:'123',runAttempt:'1',runNumber:7,artifactId:'234',artifactDigest:'sha256:'+'b'.repeat(64),createdAt:'2026-12-23T00:00:00Z',requestId:'00000000-0000-4000-8000-000000000000'};
  const k=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}),pin=k.publicKey.export({type:'spki',format:'der'}).toString('base64');
  const candidate=descriptor(dir,meta),m=candidate.manifest,sign=(x,key=k.privateKey)=>({...x,signature:{algorithm:'ecdsa-p256-sha256',keyId:'axiom-sur-2026-1',value:crypto.sign('sha256',Buffer.from(canonical(x)),{key,dsaEncoding:'der'}).toString('base64')}});
  const result=sign(m);assert.equal(verifyCentralResponse(candidate,result,pin),true);assert.equal(m.files.length,7);
  assert.equal(cfg.enabled,false);assert.equal(cfg.publicSpkiB64,null);assert.equal(cfg.authority.policyApproved,false);
  assert.equal(candidate.dispatch.repository,'marcusdhaynes/Axiom');assert.equal(candidate.dispatch.app_id,'axiom');
  assert.equal(candidate.dispatch.descriptor_sha256,crypto.createHash('sha256').update(canonical(m)).digest('hex'));
  const stageRoot=path.join(root,'staging');fs.mkdirSync(stageRoot);fs.mkdirSync(path.join(stageRoot,'sur'));fs.writeFileSync(path.join(stageRoot,'sur','stable.json'),'old untouched');fs.writeFileSync(path.join(stageRoot,'index.html'),'web untouched');
  assert.throws(()=>stage(candidate,result,stageRoot),/disabled/);assert.equal(fs.existsSync(path.join(stageRoot,'sur-v2')),false);
  assert.throws(()=>verifyCentralResponse(candidate,sign({...m,blobBaseUrl:'https://other.invalid/objects/'}),pin),/mismatch/);
  assert.throws(()=>verifyCentralResponse(candidate,sign(m,crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey),pin),/signature/);
  assert.throws(()=>canonical('\ud800'),/surrogate/);
  const enabledFixture={...cfg,enabled:true,nativePinProvisioned:true,publicSpkiB64:pin,authority:{...cfg.authority,policyApproved:true,workflowDigest:'sha256:'+'c'.repeat(64)}};
  const dst=stage(candidate,result,stageRoot,enabledFixture);assert.equal(JSON.parse(fs.readFileSync(path.join(dst,'stable.json'),'utf8')).signature.value,result.signature.value);
  for(const f of m.files)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dst,'objects',f.sha256))).digest('hex'),f.sha256);
  assert.equal(fs.readFileSync(path.join(stageRoot,'sur','stable.json'),'utf8'),'old untouched');assert.equal(fs.readFileSync(path.join(stageRoot,'index.html'),'utf8'),'web untouched');
  assert.throws(()=>stage(candidate,result,stageRoot,enabledFixture),/already exists/);
  const next=descriptor(dir,{...meta,runNumber:8});assert.deepEqual(unchanged(next,result,pin),result);
  fs.appendFileSync(path.join(dir,'index.html'),'<!-- new fixture -->');const changed=descriptor(dir,{...meta,runNumber:9});assert.equal(unchanged(changed,result,pin),null);
  fs.writeFileSync(path.join(dir,'secret.txt'),'forbidden');assert.throws(()=>descriptor(dir,meta),/unexpected/);
  console.log('PASS local exact Axiom descriptor, disabled production, wrong pin/origin denial, atomic v2-only staging, unchanged reuse, legacy untouched');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
