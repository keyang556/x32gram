import test from 'node:test';
import assert from 'node:assert/strict';
import {Api,utils} from 'teleproto';
import {createDiscoveryAdapter,globalPage,discoveryQuery,validGlobalCursor} from '../src/discovery.mjs';
import {demoAdapter} from '../src/demo.js';
const peer=id=>new Api.PeerUser({userId:BigInt(id)});
const user=id=>new Api.User({id:BigInt(id),firstName:'User '+id,accessHash:BigInt(id+100),contact:true});
const raw=(id,p)=>({id,peerId:peer(p),className:'Message',message:'sample'});
function fixture(responder){
 const requests=[],map=new Map();
 const formatDialog=d=>{map.set(String(d.id),d);return {id:String(d.id),name:d.name,isContact:!!d.entity?.contact,type:d.isGroup?'group':d.isChannel?'channel':'user'}};
 const adapter=createDiscoveryAdapter({client:{invoke:async req=>{requests.push(req);assert.ok(req.getBytes().length);return responder(req)}},Api,utils,map,formatDialog,normalize:m=>({id:m.id,text:m.message}),name:e=>e.firstName||e.title,selfId:'999'});
 return {adapter,requests,map};
}
test('global discovery keeps IDs scoped to peers and serializes cursor rate, peer and message ID',async()=>{
 const ids=[user(1),user(2)];
 const results=Array.from({length:30},(_,i)=>raw(100-Math.floor(i/2),i%2+1));
 const f=fixture(req=>req.offsetId?{users:ids,chats:[],messages:[]}:{users:ids,chats:[],messages:results,nextRate:77});
 const page=await f.adapter.globalSearch('sample','all');
 assert.equal(page.matches.length,30);assert.equal(page.matches[0].message.id,page.matches[1].message.id);
 assert.notEqual(page.matches[0].dialog.id,page.matches[1].dialog.id);
 assert.deepEqual(page.next,{peer:'2',id:86,rate:77});
 const second=await f.adapter.globalSearch('sample','all',page.next);
 assert.deepEqual(second.matches,[]);assert.equal(second.next,null);
 assert.equal(f.requests[1].offsetRate,77);assert.equal(f.requests[1].offsetId,86);assert.equal(String(f.requests[1].offsetPeer.userId),'2');
});
test('global cursor requires a known last peer and cannot repeat the same page',()=>{
 const rows=Array.from({length:30},(_,i)=>raw(30-i,1));
 const opts={getPeerId:e=>utils.getPeerId(e),dialogOf:id=>({id}),normalize:m=>m};
 assert.equal(globalPage({messages:[]},opts).next,null);
 assert.equal(globalPage({messages:rows},opts).next,null);
 assert.equal(globalPage({messages:rows,nextRate:3},{...opts,cursor:{peer:'1',id:1,rate:3}}).next,null);
 assert.equal(globalPage({messages:[...rows.slice(0,-1),raw(1,2)],nextRate:3},{...opts,dialogOf:id=>id==='1'?{id}:null}).next,null);
 assert.equal(validGlobalCursor({peer:'1',id:NaN,rate:1}),false);
 assert.throws(()=>discoveryQuery('   '));
});
test('peer discovery resolves exact username, uses no contact mutation, and ignores unreferenced/min entities',async()=>{
 const f=fixture(req=>{
  if(req.className==='contacts.ResolveUsername')return {peer:peer(1),users:[user(1),user(2)],chats:[]};
  if(req.className==='contacts.Search')return {myResults:[peer(1)],results:[peer(2),peer(1),peer(3)],users:[user(1),user(2),new Api.User({id:3n,min:true,firstName:'Min'})]};
  throw Error(req.className);
 });
 assert.deepEqual((await f.adapter.findPeers('@example')).rows.map(d=>d.id),['1']);
 assert.equal(f.map.has('2'),false);
 assert.deepEqual((await f.adapter.findPeers('user')).rows.map(d=>d.id),['1','2']);
 assert.equal(f.map.has('3'),false);
 assert.deepEqual(f.requests.map(r=>r.className),['contacts.ResolveUsername','contacts.GetSponsoredPeers','contacts.Search','contacts.GetSponsoredPeers']);
});
test('contact browsing caches one capped snapshot across pages and shares exact peer actions',async()=>{
 const f=fixture(req=>{assert.equal(req.className,'contacts.GetContacts');return {users:Array.from({length:31},(_,i)=>user(i+1))}});
 const page=await f.adapter.contacts();assert.equal(page.rows.length,30);assert.equal(page.next,30);
 assert.deepEqual((await f.adapter.contacts(page.next)).rows.map(d=>d.id),['31']);assert.equal(f.requests.length,1);
});
test('shared media filters current chat, rejects colliding ID from other peer, paginates only older',async()=>{
 const f=fixture(req=>{
  if(req.className==='contacts.Search')return {myResults:[peer(1)],results:[],users:[user(1)]};
  assert.equal(req.className,'messages.Search');assert.equal(req.filter.className,'InputMessagesFilterDocument');assert.equal(String(req.peer.userId),'1');
  return {messages:[raw(9,2),raw(9,1),raw(10,1),raw(1,1)]};
 });
 await f.adapter.findPeers('one');
 const page=await f.adapter.sharedMessages('1','files',10);
 assert.deepEqual(page.matches.map(m=>m.id),[9,1]);assert.equal(page.next,0);
 await assert.rejects(f.adapter.sharedMessages('2','files'));
});
test('offline demo supports global search, unknown chat and shared file/link browsing without network',async()=>{
 const d=demoAdapter(),glob=await d.globalSearch('測試','all');
 assert.ok(glob.matches.length);assert.ok(glob.matches.every(x=>x.dialog.id&&x.message.id));
 assert.ok((await d.sharedMessages('1','files')).matches.some(m=>m.file?.name==='report.txt'));
 assert.ok((await d.sharedMessages('1','links')).matches.some(m=>m.id===31));
 const found=(await d.findPeers('@demo_contact')).rows[0];assert.equal(found.id,'7');
 assert.deepEqual(await d.messages(found.id),[]);
 assert.ok((await d.send(found.id,'hello',null,null,()=>{})).id);
});
test('sponsored peers sit between own and other results, and never stop a search',async()=>{
 const ad=new Api.SponsoredPeer({randomId:Buffer.from([1]),peer:peer(2),sponsorInfo:'Info'});let sponsored=()=>({peers:[ad],users:[user(2)],chats:[]});
 const f=fixture(req=>req.className==='contacts.GetSponsoredPeers'?sponsored():req.className==='contacts.ResolveUsername'?{peer:peer(1),users:[user(1)],chats:[]}:{myResults:[peer(1)],results:[peer(2),peer(3)],users:[user(1),user(2),user(3)],chats:[]});
 const {rows}=await f.adapter.findPeers('user');
 assert.deepEqual(rows.map(d=>[d.id,d.sponsored]),[['1',undefined],['2',ad],['3',undefined]]);
 assert.deepEqual((await f.adapter.findPeers('@example')).rows.map(d=>[d.id,d.sponsored]),[['1',undefined],['2',ad]]);
 sponsored=()=>{throw Error('offline')};
 assert.deepEqual((await f.adapter.findPeers('user')).rows.map(d=>[d.id,d.sponsored]),[['1',undefined],['2',undefined],['3',undefined]]);
});
test('a full page of own results leaves room for sponsored ones',async()=>{
 const own=Array.from({length:30},(_,i)=>i+1),ad=new Api.SponsoredPeer({randomId:Buffer.from([1]),peer:peer(40)});
 const f=fixture(req=>req.className==='contacts.GetSponsoredPeers'?{peers:[ad],users:[user(40)],chats:[]}:{myResults:own.map(peer),results:[],users:own.map(user),chats:[]});
 const {rows}=await f.adapter.findPeers('user');assert.equal(rows.length,30);assert.equal(rows.at(-1).sponsored,ad);
});
test('disabling sponsored loading skips GetSponsoredPeers requests',async()=>{
 const requests=[],map=new Map();
 const formatDialog=d=>{map.set(String(d.id),d);return {id:String(d.id),name:d.name,isContact:!!d.entity?.contact,type:'user'}};
 const adapter=createDiscoveryAdapter({
  client:{invoke:async req=>{requests.push(req);return req.className==='contacts.ResolveUsername'?{peer:peer(1),users:[user(1)],chats:[]}:{myResults:[peer(1)],results:[peer(2)],users:[user(1),user(2)],chats:[]};}},
  Api,utils,map,formatDialog,normalize:m=>({id:m.id,text:m.message}),name:e=>e.firstName,selfId:'999',loadSponsored:()=>false
 });
 assert.deepEqual((await adapter.findPeers('@example')).rows.map(d=>d.id),['1']);
 assert.deepEqual((await adapter.findPeers('user')).rows.map(d=>d.id),['1','2']);
 assert.deepEqual(requests.map(r=>r.className),['contacts.ResolveUsername','contacts.Search']);
});
