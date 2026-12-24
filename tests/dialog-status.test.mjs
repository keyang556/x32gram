import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDialogStatus,lastOutgoingRead,dialogBadges,noteDialogMessage,noteDialogRead,dialogUpdatePatch,applyDialogPatch} from '../src/dialog-status.mjs';
import {setLocale,t,LANGUAGES} from '../src/i18n.mjs';

test('Normalize Telegram peer flags and dialog states without guessing',()=>{
 const d={type:'user',...normalizeDialogStatus({
  pinned:true,dialog:{unreadMark:true,unreadCount:0,unreadMentionsCount:2,unreadReactionsCount:1,notifySettings:{muteUntil:200},readOutboxMaxId:40,readInboxMaxId:45,topMessage:50,folderId:1},
  entity:{verified:true,scam:true,fake:true,premium:true,botVerificationIcon:1n},message:{id:50,out:true}
 },100)};
 assert.equal(lastOutgoingRead(d),false);
 assert.equal(d.pinned,true);assert.equal(d.muted,true);assert.equal(d.archived,true);
 assert.equal(d.thirdPartyVerified,true);assert.equal(d.unreadMark,true);assert.equal(d.unreadMentions,2);
 setLocale('zh-Hant');const labels=dialogBadges(d,t);
 assert.ok(labels.includes('詐騙'));assert.ok(labels.includes('假冒'));assert.ok(labels.includes('標記為未讀'));assert.ok(!labels.includes('已驗證'));assert.ok(!labels.includes('第三方驗證'));
 // Zero unread messages does not mean a recipient has read our newest message.
 assert.ok(labels.includes('最新傳送訊息未讀'));
 assert.equal(lastOutgoingRead({...d,readOutboxMaxId:50}),true);
 assert.equal(lastOutgoingRead({...d,latest:{id:51,out:false}}),null);
 assert.equal(lastOutgoingRead({...d,type:'group'}),null);
 assert.equal(lastOutgoingRead({...d,type:'channel'}),null);
 assert.equal(lastOutgoingRead({...d,isSelf:true}),null);
 assert.equal(lastOutgoingRead({...d,bot:true}),null);
 assert.equal(lastOutgoingRead({...d,readOutboxMaxId:null}),null);
 const missing=normalizeDialogStatus({dialog:{topMessage:2},message:{id:1},entity:{botVerificationIcon:0n}},100);
 assert.equal(missing.latest,null);assert.equal(missing.thirdPartyVerified,false);assert.equal(missing.muted,false);
});
test('New messages and reads preserve monotonic cursor and suppress duplicate events',()=>{
 const d={type:'user',latest:{id:10,out:true},readInboxMaxId:10,readOutboxMaxId:10,unread:0};
 assert.equal(noteDialogMessage(d,{id:12,out:false}),true);assert.equal(d.unread,1);
 assert.equal(noteDialogMessage(d,{id:12,out:false}),false);assert.equal(d.unread,1);
 noteDialogRead(d,11);assert.equal(d.unread,1);
 noteDialogRead(d,12);assert.equal(d.unread,0);
 noteDialogMessage(d,{id:13,out:true});assert.equal(lastOutgoingRead(d),false);
 assert.equal(applyDialogPatch(d,dialogUpdatePatch({className:'UpdateReadHistoryOutbox',maxId:13})),true);
 assert.equal(lastOutgoingRead(d),true);
 assert.equal(applyDialogPatch(d,{readOutboxMaxId:12}),false);assert.equal(d.readOutboxMaxId,13);
 assert.equal(dialogUpdatePatch({className:'UpdateReadHistoryInbox',topMsgId:1,maxId:13,stillUnreadCount:0}),null);
 assert.deepEqual(dialogUpdatePatch({className:'UpdateReadHistoryInbox',maxId:13,stillUnreadCount:0}),{readInboxMaxId:13,unread:0});
 assert.deepEqual(dialogUpdatePatch({className:'UpdateNotifySettings',notifySettings:{muteUntil:100}},50),{muted:true});
 assert.deepEqual(dialogUpdatePatch({className:'UpdateDialogUnreadMark',unread:true}),{unreadMark:true});
 assert.equal(dialogUpdatePatch({className:'UpdateDialogUnreadMark',unread:true,savedPeerId:1}),null);
 assert.deepEqual(dialogUpdatePatch({className:'UpdateDialogPinned',pinned:true}),{pinned:true});
});
test('Every language has localized labels and title excludes unread noise',()=>{
 const d={type:'user',pinned:true,verified:true,thirdPartyVerified:true,muted:true,archived:true,unreadMark:true,unread:0,readOutboxMaxId:4,latest:{id:4,out:true},premium:true,forum:true};
 setLocale('zh-Hant');const fallback=dialogBadges(d,t);
 for(const language of LANGUAGES){
  setLocale(language.code);const labels=dialogBadges(d,t);
  assert.equal(labels.length,fallback.length);
  if(language.code!=='zh-Hant')assert.notDeepEqual(labels,fallback);
  assert.ok(!dialogBadges(d,t,{includeUnread:false}).includes(t('最新傳送訊息已讀')));
 }
});
