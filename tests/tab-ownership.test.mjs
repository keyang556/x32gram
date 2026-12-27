import test from 'node:test';
import assert from 'node:assert/strict';
import {createTabOwnership} from '../src/tab-ownership.mjs';
import {scopeFor} from '../src/remember-session.mjs';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';

function fakeLockManager(){
 const held=new Set(),requests=[];
 return {held,requests,async request(name,options,callback){
  requests.push({name,options});
  assert.deepEqual(options,{ifAvailable:true,mode:'exclusive'});
  if(held.has(name))return callback(null);
  held.add(name);
  try{return await callback({name});}finally{held.delete(name);}
 }};
}
test('Only one live tab owns a deployment and retry requires a released lock',async()=>{
 const locks=fakeLockManager();
 const a=createTabOwnership(locks,scopeFor('/x32gram/index.html'));
 const b=createTabOwnership(locks,scopeFor('/x32gram/'));
 const [first,second]=await Promise.all([a.acquire(),b.acquire()]);
 assert.deepEqual([first,second],['owned','blocked']);
 assert.equal(a.isOwned(),true);assert.equal(b.isOwned(),false);
 // No forced takeover, TTL or heartbeat can release the owner's lock.
 assert.equal(await b.acquire(),'blocked');
 assert.equal(locks.held.size,1);
 const release=a.release();
 // A retry after disconnect and release completes can acquire.
 await release;
 assert.equal(await b.acquire(),'owned');
 assert.equal(a.isOwned(),false);assert.equal(b.isOwned(),true);
 await b.release();
 assert.equal(locks.held.size,0);
 assert.equal(locks.requests.every(r=>r.name==='x32gram:live:'+scopeFor('/x32gram')),true);
});
test('Separate deployments do not compete; duplicate acquire/release is idempotent',async()=>{
 const locks=fakeLockManager();
 const a=createTabOwnership(locks,scopeFor('/x32gram'));
 const b=createTabOwnership(locks,scopeFor('/other'));
 assert.deepEqual(await Promise.all([a.acquire(),b.acquire(),a.acquire()]),['owned','owned','owned']);
 assert.equal(locks.requests.length,2);
 assert.equal(await a.acquire(),'owned');
 assert.equal(locks.requests.length,2);
 await Promise.all([a.release(),a.release(),b.release()]);
 assert.equal(locks.held.size,0);
 assert.equal(await a.acquire(),'owned');await a.release();
});
test('Unavailable, synchronous exceptions and asynchronous lock errors fail closed',async()=>{
 for(const locks of [null,{}, {request(){throw Error('unsupported')}}, {request(){return Promise.reject(Error('denied'))}}]){
  const a=createTabOwnership(locks,scopeFor('/x32gram'));
  assert.equal(await a.acquire(),'unavailable');
  assert.equal(a.isOwned(),false);
  await a.release();
 }
});
test('Tab retry and explanation have local translations',()=>{
 for(const {code} of LANGUAGES){
  setLocale(code);
  const key='重試自動登入';
  if(code!=='zh-Hant')assert.notEqual(t(key),key);
  assert.ok(t(key));
  assert.ok(t('此瀏覽器的另一個分頁正在使用 x32gram 的 Telegram 連線。請先在其他分頁完成操作並關閉分頁，再重試。'));
 }
 setLocale('zh-Hant');
});
test('Platform LockManager, when provided by Node, grants exclusive ownership without polling',async t=>{
 if(!globalThis.navigator?.locks?.request){t.skip('Platform LockManager not available in this Node version');return;}
 const scope=scopeFor('/x32gram-tab-integration-test');
 const a=createTabOwnership(navigator.locks,scope),b=createTabOwnership(navigator.locks,scope);
 try{
  assert.equal(await a.acquire(),'owned');
  assert.equal(await b.acquire(),'blocked');
  const current=await navigator.locks.query();
  assert.equal(current.held.filter(x=>x.name==='x32gram:live:'+scope).length,1);
  assert.equal(current.pending.filter(x=>x.name==='x32gram:live:'+scope).length,0);
  await a.release();assert.equal(await b.acquire(),'owned');
 }finally{await a.release();await b.release();}
});
