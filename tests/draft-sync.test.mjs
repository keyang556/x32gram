import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {normalizeDraft,apiDraft,createDraftSync,draftValue} from '../src/draft-sync.mjs';
const d=text=>({text,entities:[],replyTo:null});
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function fixture({local='',remote='',delay=1}={}){
 let value=d(local),server=d(remote),statuses=[],writes=[],blocked=false,reads=0;
 const a={getDraft:async()=>{reads++;return server},saveCloudDraft:async(_id,v)=>{writes.push(v);server=v;return true;}};
 const sync=createDraftSync({read:()=>value,apply:v=>{value=v},status:kind=>statuses.push(kind),canRead:()=>!blocked,delay});
 return {sync,a,statuses,writes,reads:()=>reads,value:()=>value,server:()=>server,setLocal:v=>{value=d(v)},setRemote:v=>{server=d(v)},block:v=>{blocked=v}};
}
test('draft normalization safely serializes entities and ordinary reply',()=>{
 const raw=new Api.DraftMessage({message:'abc',date:0,entities:[new Api.MessageEntityBold({offset:0,length:1})], replyTo:new Api.InputReplyToMessage({replyToMsgId:42})});
 const normalized=normalizeDraft(raw);
 assert.deepEqual(normalized,{text:'abc',entities:[{className:'MessageEntityBold',offset:0,length:1}],replyTo:42});
 const request=apiDraft(Api,new Api.InputPeerSelf(),normalized);
 assert.equal(request.replyTo.replyToMsgId,42);assert.equal(request.entities[0].className,'MessageEntityBold');
 assert.ok(request.getBytes().length>0);
 assert.deepEqual(normalizeDraft(new Api.DraftMessageEmpty({})),d(''));
});
test('unsupported remote rich/attached/quoted/thread drafts never become blank',()=>{
 for(const extra of [{media:{}},{richMessage:{}},{noWebpage:true},{replyTo:{className:'InputReplyToMessage',replyToMsgId:2,topMsgId:3}},{entities:[{className:'MessageEntityCustomEmoji',offset:0,length:2}]}]){
  assert.throws(()=>normalizeDraft({className:'DraftMessage',message:'abc',...extra}),/DRAFT_UNSUPPORTED/);
 }
});
test('no synchronization without opt-in; blank local loads existing cloud draft',async()=>{
 const f=fixture({remote:'cloud'});
 f.sync.configure(f.a,false);f.sync.activate('1');f.sync.changed();await tick();assert.equal(f.reads(),0);
 f.sync.configure(f.a,true);f.sync.activate('1');await tick();
 assert.equal(f.value().text,'cloud');assert.equal(f.writes.length,0);
 f.sync.configure(null,false);
});
test('local nonempty draft is not uploaded on opt-in and conflicts are explicit',async()=>{
 const f=fixture({local:'local',remote:'cloud'});
 f.sync.configure(f.a,true);f.sync.activate('1');await tick();assert.equal(f.statuses.at(-1),'conflict');assert.equal(f.writes.length,0);
 f.sync.chooseCloud();await tick();assert.equal(f.value().text,'cloud');
 f.setLocal('new local');f.sync.changed();await new Promise(r=>setTimeout(r,15));
 assert.equal(f.server().text,'new local');assert.equal(f.writes.length,1);
 f.sync.configure(null,false);
});
test('fresh read catches conflicting remote edits, local choice rechecks cloud',async()=>{
 const f=fixture({remote:'original'});f.sync.configure(f.a,true);f.sync.activate('1');await tick();
 f.setLocal('mine');f.sync.changed();f.setRemote('theirs');await new Promise(r=>setTimeout(r,15));
 assert.equal(f.value().text,'mine');assert.equal(f.statuses.at(-1),'conflict');assert.equal(f.writes.length,0);
 f.setRemote('newer theirs');f.sync.chooseLocal();await tick();assert.equal(f.statuses.at(-1),'conflict');assert.equal(f.writes.length,0);
 f.sync.chooseLocal();await tick();assert.equal(f.server().text,'mine');assert.equal(f.writes.length,1);
 f.sync.configure(null,false);
});
test('remote change only updates clean active draft without writing back',async()=>{
 const f=fixture({remote:'old'});f.sync.configure(f.a,true);f.sync.activate('1');await tick();
 f.setRemote('new');f.sync.remoteChanged('1');await tick();
 assert.equal(f.value().text,'new');assert.equal(f.writes.length,0);
 f.sync.configure(null,false);
});
test('disabling stops queued writes; busy composer defers remote read',async()=>{
 const f=fixture({remote:'old'});f.sync.configure(f.a,true);f.sync.activate('1');await tick();
 f.block(true);f.setRemote('new');f.sync.remoteChanged('1');await tick();assert.equal(f.value().text,'old');f.block(false);
 await new Promise(r=>setTimeout(r,15));assert.equal(f.value().text,'new');
 f.setLocal('will not upload');f.sync.changed();f.sync.configure(null,false);await tick();assert.equal(f.writes.length,0);
});
test('a rejected composer adoption does not mark the remote draft synchronized or overwrite it',async()=>{
 let value=d(''),writes=0,statuses=[];
 const server=d('remote with unsupported formatting');
 const a={getDraft:async()=>server,saveCloudDraft:async()=>{writes++;return true;}};
 const sync=createDraftSync({read:()=>value,apply:()=>false,status:s=>statuses.push(s),delay:1});
 sync.configure(a,true);sync.activate('1');await tick();
 assert.equal(statuses.at(-1),'unsupported');
 value=d('local');sync.changed();await new Promise(r=>setTimeout(r,10));assert.equal(writes,0);
 sync.configure(null,false);
});
test('an uncertain send suspends cloud draft changes until its peer is resolved',async()=>{
 let value=d('original'),server=d('original'),blocked=false,writes=0;
 const a={getDraft:async()=>server,saveCloudDraft:async(_id,v)=>{server=v;writes++;return true;}};
 const sync=createDraftSync({read:()=>value,apply:v=>{value=v;},status:()=>{},canSync:id=>id!=='1'||!blocked,delay:1});
 sync.configure(a,true);sync.activate('1');await tick();
 blocked=true;value=d('new local');sync.changed();await new Promise(r=>setTimeout(r,15));assert.equal(writes,0);
 blocked=false;sync.remoteChanged('1');await tick();assert.equal(writes,1);assert.equal(server.text,'new local');
 sync.configure(null,false);
});
