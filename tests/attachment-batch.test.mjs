import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_ATTACHMENTS,attachmentError,groupedAttachmentId,sendAttachmentBatch} from '../src/attachment-batch.mjs';
import {canSubmitMessage} from '../src/composer.mjs';
import {demoAdapter} from '../src/demo.js';
import {setLocale,t,LANGUAGES} from '../src/i18n.mjs';
import {messageSummary} from '../src/message-summary.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {Api,helpers}=require('teleproto');
const file=(name='a.txt',size=1)=>({name,size});
const files=[file('a.zip',100),file('b.txt',20),file('c.pdf',40)];
test('attachment selection is capped; invalid sizes or edits never enable send',()=>{
 assert.equal(attachmentError([]),'');
 assert.equal(attachmentError(Array(MAX_ATTACHMENTS+1).fill(file())),'ATTACHMENT_COUNT');
 assert.equal(attachmentError([file('x',0)]),'ATTACHMENT_EMPTY');
 assert.equal(attachmentError([file('x',4)],3),'ATTACHMENT_SIZE');
 assert.equal(attachmentError([file()],3,true),'ATTACHMENT_EDIT');
 assert(!canSubmitMessage({text:'caption',files:[file('zero',0)]}));
 assert(canSubmitMessage({files}));
 assert(!canSubmitMessage({files,maxBytes:50}));
});
test('separate sends preserve order, caption once and monotonic aggregate progress',async()=>{
 const captions=[],progress=[],stages=[];
 const result=await sendAttachmentBatch({files,text:'caption',sendOne:async(f,text,report,commit)=>{captions.push([f.name,text]);report(.5);report(1);commit();return {id:captions.length};},onProgress:v=>progress.push(v),onStage:s=>stages.push(s)});
 assert.deepEqual(captions,[['a.zip','caption'],['b.txt',''],['c.pdf','']]);
 assert.equal(result.sent.length,3);assert.equal(result.uncertain.length,0);assert.equal(result.remaining.length,0);
 assert.equal(result.captionConsumed,true);assert.equal(progress.at(-1),1);assert(progress.every((v,i)=>i===0||v>=progress[i-1]));
 assert.deepEqual(stages.map(s=>[s.index,s.committing]),[[1,false],[1,true],[2,false],[2,true],[3,false],[3,true]]);
});
test('a partial failure before commit retains only the unsent, while an ambiguous commit is excluded from retry',async()=>{
 for(const ambiguous of [false,true]){
  let attempts=0;
  const result=await sendAttachmentBatch({files,text:'caption',sendOne:async(f,text,progress,commit)=>{
   attempts++;
   if(attempts===2){if(ambiguous)commit();throw Error('failure');}
   commit();return {id:1};
  }});
  assert.equal(attempts,2);assert.deepEqual(result.sent,[{id:1}]);
  assert.deepEqual(result.uncertain,ambiguous?[files[1]]:[]);
  assert.deepEqual(result.remaining,ambiguous?[files[2]]:files.slice(1));assert(result.captionConsumed);assert(result.failed);
 }
});
test('cancellation before commit never retries or consumes the first caption',async()=>{
 const controller=new AbortController();
 const result=await sendAttachmentBatch({files,text:'caption',signal:controller.signal,sendOne:async()=>{controller.abort();throw new DOMException('Aborted','AbortError')}});
 assert(result.canceled&&!result.failed&&!result.captionConsumed);assert.deepEqual(result.remaining,files);assert.equal(result.sent.length,0);
});
test('an album must confirm every distinct item with one actual group ID',async()=>{
 for(const rows of [[{id:1,groupedId:'12'},{id:2,groupedId:'12'},{id:3,groupedId:'12'}],[{id:1,groupedId:'12'},undefined,{id:3,groupedId:'12'}],[{id:1},{id:2},{id:3}],[{id:1,groupedId:'12'},{id:1,groupedId:'12'},{id:3,groupedId:'12'}]]){
  const r=await sendAttachmentBatch({files,group:true,sendGroup:async(fs,caption,progress,commit)=>{assert.deepEqual(fs,files);commit();return rows;}});
  const valid=rows.every(m=>m?.groupedId)&&new Set(rows.map(m=>m?.id)).size===3;
  assert.equal(r.sent.length,valid?3:0);assert.equal(r.uncertain.length,valid?0:3);assert.equal(r.remaining.length,0);
 }
 assert.equal(groupedAttachmentId('0'),null);assert.equal(groupedAttachmentId('1234567890123456789'),'1234567890123456789');
});
test('offline demo sends each attachment separately or as distinct messages with shared group ID',async()=>{
 const a=demoAdapter(),actual=[new File(['one'],'one.txt'),new File(['two'],'two.zip')];
 const first=await sendAttachmentBatch({files:actual,sendOne:(f,caption,progress,commit)=>a.sendAttachment('1',f,caption,null,progress,undefined,commit)});
 assert.equal(first.sent.length,2);assert(!first.sent[0].groupedId);assert.deepEqual(first.sent.map(m=>m.file.name),['one.txt','two.zip']);
 const group=await sendAttachmentBatch({files:actual,text:'group caption',group:true,sendGroup:(fs,caption,progress,commit)=>a.sendAttachmentGroup('1',fs,caption,null,progress,undefined,commit)});
 assert.equal(group.sent.length,2);assert.equal(group.sent[0].groupedId,group.sent[1].groupedId);assert.notEqual(group.sent[0].id,group.sent[1].id);
 assert(group.sent[0].text==='group caption'&&group.sent[1].text==='');
 for(const item of group.sent){const blob=await a.download(item,()=>{});assert.equal(await blob.text(),item.file.name==='one.txt'?'one':'two')}
 setLocale('en');assert.match(messageSummary(group.sent[1],{type:'group'},[]),/Grouped attachment.*two\.zip/);setLocale('zh-Hant');
});
test('Teleproto pinned TL serializes actual SendMultiMedia with document IDs, reply and independent random IDs',()=>{
 const peer=new Api.InputPeerSelf();
 const doc=()=>new Api.InputMediaDocument({id:new Api.InputDocument({id:helpers.generateRandomLong(true),accessHash:helpers.generateRandomLong(true),fileReference:Buffer.from([1])})});
 const multiMedia=[0,1].map(i=>new Api.InputSingleMedia({media:doc(),randomId:helpers.generateRandomLong(true),message:i?'':'caption',entities:[]}));
 const request=new Api.messages.SendMultiMedia({peer,multiMedia,replyTo:new Api.InputReplyToMessage({replyToMsgId:12})});
 assert(request.getBytes().byteLength>0);assert.equal(request.multiMedia.length,2);assert.notEqual(multiMedia[0].randomId.toString(),multiMedia[1].randomId.toString());
});
test('all six languages provide explicit attachment count and uncertainty labels',()=>{
 for(const {code} of LANGUAGES){setLocale(code);assert(t('已選取 {count} 個附件',{count:3}).includes('3'));assert(t('移除附件 {index}：{name}',{index:2,name:'hello.pdf'}).includes('hello.pdf'));assert(t('無法確認 {count} 個附件的傳送結果。請重新整理聊天室並確認後再重新選取，不會自動重試。',{count:2}).includes('2'));}
 setLocale('zh-Hant');
});
