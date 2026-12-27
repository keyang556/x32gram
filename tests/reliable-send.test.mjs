import test from 'node:test';
import assert from 'node:assert/strict';
import {createSendAttempt,runSendAttempt,canRetrySend,reviewSend,acknowledgedSendId} from '../src/reliable-send.mjs';
import {demoAdapter} from '../src/demo.js';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';

test('Precommit failures retain content without creating ambiguous delivery',async()=>{
 const attempt=createSendAttempt('text','42',{text:'draft'});
 const r=await runSendAttempt(attempt,async()=>{throw Error('before commit')});
 assert.equal(r.status,'failed');assert.equal(attempt.payload.text,'draft');assert.equal(attempt.phase,'failed');assert.equal(canRetrySend(attempt),false);
});
test('Postcommit failure blocks blind retry and keeps exact same token and content',async()=>{
 const payload={text:'original',reply:7};const attempt=createSendAttempt('text','id1',payload);assert.notEqual(attempt.payload,payload);
 const fail=async(a,commit)=>{assert.deepEqual(a.payload,payload);commit();throw Error('lost response')};
 assert.equal((await runSendAttempt(attempt,fail)).status,'uncertain');
 assert.equal((await runSendAttempt(attempt,()=>assert.fail('must not send'))).status,'blocked');
 reviewSend(attempt);assert.equal(canRetrySend(attempt),true);
 const r=await runSendAttempt(attempt,async(a,commit)=>{assert.equal(a.randomId,'id1');assert.deepEqual(a.payload,payload);commit();return {id:43}});
 assert.equal(r.status,'sent');assert.equal(attempt.acknowledgedId,43);
});
test('Precommit failure during a retry does not erase original uncertainty',async()=>{
 const prepared={blob:new Blob(['voice']),duration:1};const attempt=createSendAttempt('voice','id',{prepared});
 await runSendAttempt(attempt,async(a,commit)=>{commit();throw Error('lost')});reviewSend(attempt);
 const result=await runSendAttempt(attempt,async()=>{throw Error('offline before upload')});
 assert.equal(result.status,'uncertain');assert.equal(attempt.payload.prepared.blob,prepared.blob);assert.equal(canRetrySend(attempt),false);
});
test('Exact acknowledged message ID prohibits any retry when readback fails',async()=>{
 const attempt=createSendAttempt('text','42',{text:'hi'});
 await runSendAttempt(attempt,async(a,commit,ack)=>{commit();ack(75);throw Error('readback failed')});
 reviewSend(attempt);assert.equal(attempt.acknowledgedId,75);assert.equal(canRetrySend(attempt),false);
 assert.equal((await runSendAttempt(attempt,()=>assert.fail('already acknowledged'))).status,'blocked');
});
test('Wrong message ID or missing result remains uncertain',async()=>{
 for(const message of [{id:80},null]){
  const attempt=createSendAttempt('text',1,{text:'hi'});
  const r=await runSendAttempt(attempt,async(a,commit,ack)=>{commit();ack(79);return message});
  assert.equal(r.status,'uncertain');assert.equal(attempt.acknowledgedId,79);
 }
});
test('Only exact UpdateMessageID mapping or short RPC result yields acknowledged ID',()=>{
 const updates=[{className:'UpdateMessageID',randomId:'wrong',id:5},{className:'UpdateMessageID',randomId:77n,id:6},{className:'UpdateNewMessage',message:{id:7}}];
 assert.equal(acknowledgedSendId({className:'Updates',updates},'77'),6);
 assert.equal(acknowledgedSendId({className:'Updates',updates},'missing'),null);
 assert.equal(acknowledgedSendId({className:'UpdateShortSentMessage',id:8},'anything'),8);
 assert.equal(acknowledgedSendId({className:'UpdateShort',update:updates[1]},'77'),6);
 assert.equal(acknowledgedSendId({className:'Updates',updates:[...updates,{className:'UpdateMessageID',randomId:'77',id:9}]},77),null);
});
test('Demo text and voice retries reuse one existing message per random ID',async()=>{
 const adapter=demoAdapter(),id=(await adapter.dialogs())[0].id;
 const textId=adapter.newSendId(),voiceId=adapter.newSendId();
 const first=await adapter.sendTextReliable(id,'demo',null,textId,()=>{},()=>{});
 const second=await adapter.sendTextReliable(id,'demo',null,textId,()=>{},()=>{});
 assert.equal(first.id,second.id);
 const prepared={blob:new Blob(['demo voice'],{type:'audio/ogg'}),duration:1};
 const voice=await adapter.sendVoice(id,prepared,null,()=>{},undefined,voiceId,()=>{},()=>{});
 const voiceRetry=await adapter.sendVoice(id,prepared,null,()=>{},undefined,voiceId,()=>{},()=>{});
 assert.equal(voice.id,voiceRetry.id);assert.equal(voice.file.blob,prepared.blob);
 assert.equal((await adapter.readConfirmedSend(id,first.id)).id,first.id);
});
test('Recovery controls and notices have all six fallback translations',()=>{
 for(const {code} of LANGUAGES){setLocale(code);if(code==='zh-Hant')continue;
 for(const key of ['待確認的傳送','重新整理並檢查聊天','重試原本的傳送（使用相同識別碼）','捨棄待確認內容（不重送）','已確認原本傳送的訊息。','已有四個待確認的傳送，請前往原本的聊天處理後再傳送。'])assert.notEqual(t(key),key);}
 setLocale('zh-Hant');
});
test('integrated demo reliable text preserves selected formatting and forum General target', async()=>{
 const {demoAdapter}=await import('../src/demo.js');
 const {getEditEntities}=await import('../src/composer-entities.mjs');
 const a=demoAdapter(),text='formatted demo',entities=[{className:'MessageEntityBold',offset:0,length:9}];
 const m=await a.sendTextReliable('8',text,null,a.newSendId(),()=>{},()=>{},{entities});
 assert.equal(m.forumTopic,1);assert.deepEqual(getEditEntities(m,text),entities);
});
