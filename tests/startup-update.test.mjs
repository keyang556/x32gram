import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVersion,compareVersions,updateTarget,startupUpdateURL} from '../src/startup-update.mjs';
const current='0.1.0-alpha.9',next='0.1.0-alpha.10';
const page='https://keyang556.github.io/x32gram/?a=1&v='+current+'#main';
const valid={version:next};
const response=(data,extra={})=>({ok:true,text:async()=>JSON.stringify(data),...extra});
test('Strict SemVer precedence handles multi-digit alpha, dotted alpha, and stable releases',()=>{
 assert.equal(compareVersions(next,current),1);
 assert.equal(compareVersions(current,next),-1);
 assert.equal(compareVersions('0.1.0-alpha.9.1',current),1);
 assert.equal(compareVersions('0.1.0','0.1.0-rc.1'),1);
 assert.equal(compareVersions('0.1.0-alpha.9+build.1',current),0);
 assert.equal(compareVersions('0.1.1-alpha.1','0.1.0'),1);
 for(const bad of ['01.1.0','0.1.0-alpha.01','0.1.0-alpha.','0.1.0-alpha.9\n','0.1','../unsafe','v0.1.0','0.1.0-alpha.999999999999999999999']){
  assert.equal(parseVersion(bad),null);
  assert.equal(compareVersions(bad,current),null);
 }
});
test('Update target keeps same origin, page path, other parameters and hash; skips equal/stale version',()=>{
 const updated=new URL(updateTarget(page,current,{...valid,url:'https://other.example/'}));
 assert.equal(updated.origin,'https://keyang556.github.io');
 assert.equal(updated.pathname,'/x32gram/');
 assert.equal(updated.searchParams.get('a'),'1');
 assert.equal(updated.searchParams.get('v'),next);
 assert.equal(updated.hash,'#main');
 assert.equal(updateTarget(updated.href,current,valid),null); // stale CDN loop guard
 assert.equal(updateTarget(page,current,{version:current}),null);
 assert.equal(updateTarget(page,current,{version:'0.1.0-alpha.8'}),null);
 assert.equal(updateTarget(page,current,{version:'https://other.example'}),null);
});
test('Startup fetch checks only same-origin manifest, not session storage or credentials',async()=>{
 const target=await startupUpdateURL({page,currentVersion:current,now:()=>12345,fetchImpl:async(url,options)=>{
  assert.equal(url,'https://keyang556.github.io/x32gram/version.json?check=12345');
  assert.equal(options.cache,'no-store');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  assert.ok(options.signal instanceof AbortSignal);
  return response(valid);
 }});
 assert.equal(new URL(target).searchParams.get('v'),next);
});
test('Unreachable, invalid, stale, oversized or cross-origin manifests fail open',async()=>{
 for(const fetchImpl of [
  async()=>{throw Error('offline')},
  async()=>({ok:false}),
  async()=>response(valid,{url:'https://other.example/version.json'}),
  async()=>response({version:'no'}),
  async()=>response({version:'0.1.0-alpha.8'}),
  async()=>response([]),
  async()=>response({version:next,junk:'a'.repeat(2000)}),
  async()=>({ok:true,text:async()=>'{invalid'})
 ]){
  assert.equal(await startupUpdateURL({page,currentVersion:current,fetchImpl}),null);
 }
});
test('Timeout aborts fetch and also bounds body retrieval',async()=>{
 let signal;
 assert.equal(await startupUpdateURL({page,currentVersion:current,timeoutMs:10,fetchImpl:async(_url,options)=>{
  signal=options.signal;return new Promise(()=>{});
 }}),null);
 assert.equal(signal.aborted,true);
 assert.equal(await startupUpdateURL({page,currentVersion:current,timeoutMs:10,fetchImpl:async()=>({ok:true,text:()=>new Promise(()=>{})})}),null);
});

test('Stale HTML requested for a newer manifest triggers one notice, not a second navigation',async()=>{
 let noticed=0;const stale=updateTarget(page,current,valid);
 const result=await startupUpdateURL({page:stale,currentVersion:current,fetchImpl:async()=>response(valid),onStale:()=>noticed++});
 assert.equal(result,null);assert.equal(noticed,1);
});
