import test from 'node:test';
import assert from 'node:assert/strict';
import {hasUnread,FOREVER_MUTE_UNTIL,validOwnReply,boundedReplyContext,mergeMessageWindow} from '../src/chat-actions.mjs';
import {canJumpToOriginal} from '../src/mobile-navigation.mjs';
import {demoAdapter} from '../src/demo.js';
import {t,setLocale,LANGUAGES} from '../src/i18n.mjs';
test('Mark unread and mute are dialog-scoped reversible changes, not outgoing read receipts',async()=>{
 const a=demoAdapter(),old=(await a.dialogs(50,0)).find(d=>d.id==='3');
 assert.equal(hasUnread(old),false);assert.equal(FOREVER_MUTE_UNTIL,2147483647);
 assert.deepEqual(await a.setUnread('3',true),{unreadMark:true});
 const marked=(await a.dialogs(50,0)).find(d=>d.id==='3');
 assert.equal(hasUnread(marked),true);assert.equal(marked.unread,0);assert.equal(marked.readOutboxMaxId,old.readOutboxMaxId);
 assert.deepEqual(await a.setMuted('3',true),{muted:true});
 assert.equal((await a.dialogs(50,0)).find(d=>d.id==='3').muted,true);
 await a.setMuted('3',false);await a.setUnread('3',false);
 const restored=(await a.dialogs(50,0)).find(d=>d.id==='3');
 assert.equal(restored.muted,false);assert.equal(hasUnread(restored),false);
 assert.equal((await a.dialogs(50,0)).find(d=>d.id==='1').muted,true);
});
test('Unloaded same-peer reply opens bounded older window; no gap or cross-peer jump',async()=>{
 const a=demoAdapter(),latest=await a.messages('1'),reply=latest.find(m=>m.id===35);
 assert.equal(reply.replyTo,5);assert.equal(canJumpToOriginal(reply,latest),false);
 assert.equal(canJumpToOriginal(reply,latest,{allowFetch:true}),true);
 assert.equal(validOwnReply({...reply,replyOutsideChat:true}),false);
 assert.equal(validOwnReply({replyTo:2147483647}),false);
 const context=boundedReplyContext(await a.replyContext('1',5),5);
 assert.deepEqual(context.map(m=>m.id),[1,2,3,4,5]);
 assert.equal(boundedReplyContext([{id:6},{id:4}],5),null);
 assert.deepEqual(mergeMessageWindow(context,[{id:36},{id:37}],5).map(m=>m.id),[1,2,3,4,5]);
 await assert.rejects(a.replyContext('1',99));
 const after=await a.messages('1');
 assert.deepEqual(after.map(m=>m.id),latest.map(m=>m.id));
});
test('Six localized chat controls and historical navigation notices',()=>{
 for(const l of LANGUAGES){setLocale(l.code);const labels=['靜音聊天室','取消靜音聊天室','聊天室已標記為已讀','已前往原始訊息','目前顯示原始訊息及較舊訊息；按前往最新訊息返回最新清單。'];for(const key of labels){assert.ok(t(key));if(l.code!=='zh-Hant')assert.notEqual(t(key),key);}}
});
