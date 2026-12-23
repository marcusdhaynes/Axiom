import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('../android/app/src/main/assets/sur-export.js',import.meta.url),'utf8');
function fixture({origin='https://appassets.androidplatform.net',frame=false,bridge=true,size=3}={}) {
 const posts=[],status=[];let listener,prevented=0;
 const window={};window.top=frame?{}:window;
 if(bridge)window.AxiomSurSave={postMessage:x=>posts.push(JSON.parse(x))};
 const doc={addEventListener:(name,fn,cap)=>{assert.equal(name,'click');assert.equal(cap,true);listener=fn},
 getElementById:id=>({append:x=>status.push(x)}),createTextNode:x=>x};
 class Reader {readAsDataURL(){this.result='data:application/octet-stream;base64,AQID';this.onload()}}
 const context=vm.createContext({window,location:{origin},document:doc,URL,FileReader:Reader,fetch:async()=>({ok:true,blob:async()=>({size})})});
 vm.runInContext(code,context);
 return {posts,status,listener,trigger:async href=>listener?.({target:{closest:()=>({href,download:'example.axm'})},preventDefault:()=>prevented++}),get prevented(){return prevented}};
}
test('local blob export is handed to scoped native bridge with original name and bytes',async()=>{
 const f=fixture();await f.trigger('blob:https://appassets.androidplatform.net/fixture');assert.equal(f.prevented,1);
 assert.deepEqual(f.posts,[{name:'example.axm',base64:'AQID'}]);
});
test('other origin/frame cannot install adapter',()=>{
 assert.equal(fixture({origin:'https://example.org'}).listener,undefined);
 assert.equal(fixture({frame:true}).listener,undefined);
});
test('cross-origin blob rejected; ordinary non-blob link not intercepted',async()=>{
 const f=fixture();await f.trigger('blob:https://example.org/fixture');assert.equal(f.posts.length,0);
 assert.match(f.status.join(' '),/Invalid export origin/);
 await f.trigger('https://appassets.androidplatform.net/foo');assert.equal(f.prevented,1);
});
test('bounded file and unsupported WebView surface explicit failures',async()=>{
 const f=fixture({size:12*1024*1024+1});await f.trigger('blob:https://appassets.androidplatform.net/fixture');
 assert.equal(f.posts.length,0);assert.match(f.status.join(' '),/12 MiB/);
 const g=fixture({bridge:false});await g.trigger('blob:https://appassets.androidplatform.net/fixture');assert.match(g.status.join(' '),/Update Android System WebView/);
});
