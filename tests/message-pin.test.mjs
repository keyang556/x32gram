import test from 'node:test';
import assert from 'node:assert/strict';
import {pinPermission,pinScopes,pinRequestOptions,pinnedPage,validPinId} from '../src/message-pin.mjs';
import {demoAdapter} from '../src/demo.js';
import {setLocale,t,LANGUAGES} from '../src/i18n.mjs';
const m={id:42};
test('pin permission uses actual membership, creator, group and channel rights',()=>{
 assert.equal(pinPermission({isUser:true,entity:{className:'User'}}),true);
 assert.equal(pinPermission({isUser:true,entity:{deleted:true}}),false);
 assert.equal(pinPermission({isChannel:true,entity:{adminRights:{postMessages:true}}}),false);
 assert.equal(pinPermission({isChannel:true,entity:{adminRights:{editMessages:true}}}),true);
 assert.equal(pinPermission({isChannel:true,isGroup:true,entity:{creator:true}}),true);
 assert.equal(pinPermission({isChannel:true,isGroup:true,entity:{defaultBannedRights:{pinMessages:true}}}),false);
 assert.equal(pinPermission({isGroup:true,entity:{left:true,creator:true}}),false);
 assert.equal(pinPermission({isGroup:true,entity:{}}),true);
});
test('scope is explicit, no pin notification, group never personal',()=>{
 assert.deepEqual(pinScopes(m,{canPinMessages:true,isSelf:true,type:'user'}),['self']);
 assert.deepEqual(pinScopes(m,{canPinMessages:true,type:'user'}),['self','shared']);
 assert.deepEqual(pinScopes(m,{canPinMessages:true,type:'group'}),['shared']);
 assert.deepEqual(pinScopes(m,{canPinMessages:false,type:'group'}),[]);
 assert.deepEqual(pinScopes({id:42,serviceAction:'test'},{canPinMessages:true}),[]);
 assert.equal(validPinId(0),false);assert.equal(validPinId(2147483647),false);
 assert.deepEqual(pinRequestOptions('self',true,{isSelf:false}),{silent:true,unpin:false,pmOneside:true});
 assert.deepEqual(pinRequestOptions('self',false,{isSelf:true}),{silent:true,unpin:true,pmOneside:false});
 assert.deepEqual(pinRequestOptions('shared',false,{isSelf:false}),{silent:true,unpin:true,pmOneside:false});
});
test('pinned list is bounded, sorted, and deduplicated',()=>{
 const data=Array.from({length:52},(_,i)=>({id:i+1,pinned:true}));
 data.push({id:100,pinned:false},data[0]);
 const result=pinnedPage(data);assert.equal(result.messages.length,50);assert.equal(result.messages[0].id,52);assert.equal(result.more,true);
});
test('demo pin and unpin, and pinned-list reads stay in the correct chat',async()=>{
 const a=demoAdapter();const p=await a.pinnedMessages('1');assert.deepEqual(p.messages.map(m=>m.id),[35,5]);
 const msg=(await a.messages('1')).find(x=>!x.pinned);
 await assert.rejects(a.setMessagePinned('1',msg,true,'self'));
 assert.equal((await a.setMessagePinned('1',msg,true,'shared')).pinned,true);
 assert.ok((await a.pinnedMessages('1')).messages.some(x=>x.id===msg.id));assert.equal((await a.pinnedMessages('2')).messages.length,0);
 assert.equal((await a.setMessagePinned('1',msg,false,'shared')).pinned,false);
 assert.equal((await a.pinnedMessages('1')).messages.length,2);
});
test('all supported locales have scope, status and pinned-list translations',()=>{
 for(const l of LANGUAGES){setLocale(l.code);for(const key of ['置頂訊息','為雙方取消置頂','為所有人置頂（不通知）','正在載入置頂訊息…','無法載入置頂訊息。請重試。']){
  assert.ok(t(key));if(!l.code.startsWith('zh'))assert.notEqual(t(key),key);
 }}
});
