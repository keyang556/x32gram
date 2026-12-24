import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalPeerId,exactDialogWrapper,boundedPeerLookup,newMessageDeduper,checkedReadback,sortedRecentDialogs,focusReadTarget} from '../src/live-sync.mjs';
import {demoAdapter} from '../src/demo.js';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';

const peerId=p=>p?.id;
const input={className:'InputPeerUser',id:'42'};
const entity={className:'User',id:'42'};
const d={className:'Dialog',peer:{id:'42'},topMessage:22,unreadCount:3,folderId:1};
test('exact peer lookup rejects mismatched peers and empty dialogs; carries actual message/watermark',()=>{
 const other={className:'Dialog',peer:{id:'4'},topMessage:22};
 const result={dialogs:[other,d],users:[{className:'User',id:'4'},entity],
 messages:[{id:22,peerId:{id:'4'}},{id:22,peerId:{id:'42'}}]};
 assert.equal(exactDialogWrapper(result,input,'4',peerId,'1'),null);
 const wrapped=exactDialogWrapper(result,input,'42',peerId,'1');
 assert.equal(wrapped.entity,entity);
 assert.equal(wrapped.dialog,d);
 assert.equal(wrapped.message,result.messages[1]);
 assert.equal(wrapped.archived,true);
 assert.equal(exactDialogWrapper({...result,users:[]},input,'42',peerId,'1'),null);
 assert.equal(canonicalPeerId({className:'InputPeerSelf'},peerId,'1'),'1');
 assert.equal(canonicalPeerId({id:'username'},peerId,'1'),'');
});
test('deduplicate peer lookup Promise, bound concurrent lookups, allow retry on rejection',async()=>{
 let resolves=[],calls=0;const lookup=boundedPeerLookup(()=>{calls++;return new Promise(resolve=>resolves.push(resolve))},{limit:1});
 const a=lookup('1',input);assert.equal(a,lookup('1',input));assert.equal(await lookup('2',input),null);
 assert.equal(calls,1);resolves[0]('found');assert.equal(await a,'found');
 const b=lookup('2',input);await Promise.resolve();assert.equal(calls,2);resolves[1](null);assert.equal(await b,null);
});
test('message dedup is scoped by peer and bounded',()=>{
 const fresh=newMessageDeduper(2);assert.equal(fresh('a',1),true);assert.equal(fresh('a',1),false);assert.equal(fresh('b',1),true);
 assert.equal(fresh('a',2),true);assert.equal(fresh('a',1),true);assert.equal(fresh('a',0),false);
});
test('readback only handles explicit empties and same peer messages',()=>{
 const rows=[undefined,{id:7,className:'MessageEmpty'},{id:8,className:'MessageEmpty',peerId:{id:'9'}},{id:9,peerId:{id:'42'}},{id:11,peerId:{id:'8'}}];
 const result=checkedReadback(rows,[7,8,9,10,11],'42',peerId,'1');
 assert.deepEqual(result.deleted,[7]);assert.deepEqual(result.updated,[rows[3]]);
});
test('recent chats sort by date without disturbing server pin order or Saved Messages',()=>{
 const rows=[{id:'a',pinned:true,lastDate:1},{id:'b',pinned:true,lastDate:100},{id:'c',lastDate:10},{id:'d',lastDate:99},{id:'s',isSelf:true}];
 assert.deepEqual(sortedRecentDialogs(rows,3).map(d=>d.id),['a','b','d','s']);
});
test('focus-triggered read never uses newest implicitly or acknowledges a historical window',()=>{
 const state={mid:6,history:[{id:6},{id:9}],dialog:{readInboxMaxId:5}};
 assert.equal(focusReadTarget(state),6);
 assert.equal(focusReadTarget({...state,mid:10}),null);
 assert.equal(focusReadTarget({...state,historical:true}),null);
 assert.equal(focusReadTarget({...state,visible:false}),null);
 assert.equal(focusReadTarget({...state,active:false}),null);
 assert.equal(focusReadTarget({...state,lastRead:8}),null);
 assert.equal(focusReadTarget({...state,dialog:{readInboxMaxId:7}}),null);
});
test('demo acknowledges only selected watermark and leaves later unread',async()=>{
 const demo=demoAdapter();const result=await demo.markRead('1',35);
 assert.equal(result.dialog.readInboxMaxId,35);assert.equal(result.dialog.unread,1);
 const result2=await demo.markRead('1',36);assert.equal(result2.dialog.unread,0);
});
test('reconnect gap warning is localized in six languages',()=>{
 const key='重新連線後尚有較新的訊息，請在聊天室選單前往最新訊息。';
 for(const l of LANGUAGES){setLocale(l.code);assert.ok(t(key));if(l.code!=='zh-Hant')assert.notEqual(t(key),key);}
 setLocale('zh-Hant');
});
