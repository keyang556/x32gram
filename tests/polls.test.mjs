import test from 'node:test';
import assert from 'node:assert/strict';
import {Api,helpers} from 'teleproto';
import {Buffer} from 'buffer';
import {canVotePoll,canCreatePollInDialog,normalizePoll,normalizePollDraft,pollOptionKey,pollSelection,pollSelectionConfirmed,createPollAdapter} from '../src/polls.mjs';
import {demoAdapter} from '../src/demo.js';
import {messageSummary} from '../src/message-summary.mjs';
import {t,setLocale,LANGUAGES} from '../src/i18n.mjs';
import {pollRows} from '../src/poll-i18n.mjs';

const text=text=>new Api.TextWithEntities({text,entities:[]});
function media({flags={},results={},answerTexts=['One','Two'],id=123n}={}){
 const options=answerTexts.map((a,i)=>new Api.PollAnswer({text:text(a),option:Buffer.from([255-i,0,i])}));
 return new Api.MessageMediaPoll({poll:new Api.Poll({id,hash:0n,question:text('Question?'),answers:options,...flags}),results:new Api.PollResults(results)});
}
const votes=(keys=[0])=>keys.map(i=>new Api.PollAnswerVoters({option:Buffer.from([255-i,0,i]),chosen:true,voters:1}));
test('Poll normalization joins results to opaque bytes; missing counts are unknown; min and restrictions fail closed',()=>{
 const m=media({results:{totalVoters:9,results:votes([1])}});
 const p=normalizePoll(m);
 assert.equal(p.options[1].key,'fe0001');assert.equal(p.options[1].chosen,true);assert.equal(p.options[0].count,null);
 assert.equal(p.total,9);assert.equal(canVotePoll(p),false);assert.ok(pollSelectionConfirmed(p,['fe0001']));
 for(const flags of [{closed:true},{closeDate:1},{subscribersOnly:true},{countriesIso2:['TW']},{openAnswers:true}]){
  assert.equal(canVotePoll(normalizePoll(media({flags}))),false);
 }
 assert.equal(canVotePoll(normalizePoll(media({results:{min:true}}))),false);
 const hidden=normalizePoll(media({flags:{hideResultsUntilClose:true},results:{totalVoters:1,results:votes()}}));
 assert.equal(hidden.total,null);assert.equal(hidden.options[0].count,null);assert.ok(hidden.options[0].chosen);
 assert.equal(pollOptionKey(Buffer.from([0,255])),'00ff');
 assert.equal(pollOptionKey('ab'),null);
});
test('Poll creation/vote validation fails closed for blank, duplicate, stale and excess choices',()=>{
 const p=normalizePoll(media());
 assert.ok(canVotePoll(p));assert.deepEqual(pollSelection(p,['ff0000']),['ff0000']);
 assert.throws(()=>pollSelection(p,['ff0000','fe0001']),/POLL_VOTE_INVALID/);
 assert.throws(()=>pollSelection(p,['aaaa']),/POLL_VOTE_INVALID/);
 assert.throws(()=>pollSelection({...p,multiple:true},['ff0000','ff0000']),/POLL_VOTE_INVALID/);
 assert.deepEqual(normalizePollDraft({question:' Hello ',answers:[' A ','B'],multiple:true}),{question:'Hello',answers:['A','B'],multiple:true});
 for(const bad of [{question:' ',answers:['a','b']},{question:'q',answers:['A',' A ']},{question:'q',answers:['a']},{question:'q',answers:['a',' '.repeat(3)]},{question:'q',answers:['a','b'.repeat(101)]}])assert.throws(()=>normalizePollDraft(bad),/POLL_DRAFT_INVALID/);
 assert.ok(canCreatePollInDialog({isGroup:true,entity:{}}));
 for(const e of [{left:true},{forum:true},{monoforum:true},{defaultBannedRights:{sendPolls:true}},{bannedRights:{sendPolls:true}},{sendPaidMessagesStars:1}])assert.equal(canCreatePollInDialog({isGroup:true,entity:e}),false);
 assert.equal(canCreatePollInDialog({isChannel:true,entity:{}}),false);
 assert.equal(canCreatePollInDialog({isChannel:true,entity:{adminRights:{postMessages:true}}}),true);
});
test('Vote sends actual MTProto option bytes, handles ambiguous transport with exact readback, rejects changed content and wrong peer',async()=>{
 let row={id:44,peerId:{id:'chat'},media:media()},invokes=0;
 const client={
  getMessages:async()=>[row],
  invoke:async r=>{invokes++;assert.ok(r instanceof Api.messages.SendVote);assert.deepEqual([...r.options[0]],[254,0,1]);assert.ok(r.getBytes().length);
   row={...row,media:media({results:{results:votes([1]),totalVoters:1}})};throw Error('NETWORK_UNCERTAIN');}
 };
 const a=createPollAdapter({client,Api,utils:{getPeerId:x=>x.id},getDialog:()=>({}),peer:()=>new Api.InputPeerChat({chatId:1n}),
  normalize:m=>({id:m.id,poll:normalizePoll(m.media)}),randomId:()=>helpers.generateRandomLong(true),buffer:x=>Buffer.from(x)});
 const initial=await a.getPoll('chat',44,'123');
 await assert.rejects(a.votePoll('chat',44,'123',['fe0001'],{...initial.poll,question:'Changed'}),/POLL_CONTENT_CHANGED/);assert.equal(invokes,0);
 const result=await a.votePoll('chat',44,'123',['fe0001'],initial.poll);assert.ok(pollSelectionConfirmed(result.poll,['fe0001']));assert.equal(invokes,1);
 await assert.rejects(a.votePoll('chat',44,'123',['fe0001'],initial.poll),/POLL_VOTE_INVALID/);assert.equal(invokes,1);
 row={...row,peerId:{id:'wrong'}};await assert.rejects(a.votePoll('chat',44,'123',['fe0001'],initial.poll),/POLL_NOT_AVAILABLE/);assert.equal(invokes,1);
});
test('Create serializes layer 237 anonymous poll and verifies exact returned media and peer without clearing ordinary draft',async()=>{
 let wrongPeer=false,invokes=0;
 const response={};
 const client={invoke:async req=>{invokes++;assert.ok(req instanceof Api.messages.SendMedia);assert.ok(req.media instanceof Api.InputMediaPoll);assert.ok(req.getBytes().length>60);
  assert.notEqual(req.clearDraft,true);assert.ok(!req.media.poll.publicVoters);assert.ok(req.media.poll.multipleChoice);assert.equal(req.message,'');
  response.row={id:99,out:true,peerId:{id:wrongPeer?'wrong':'chat'},media:new Api.MessageMediaPoll({poll:req.media.poll,results:new Api.PollResults({totalVoters:0})})};
  return response},_getResponseMessage:(_req,r)=>r.row};
 const a=createPollAdapter({client,Api,utils:{getPeerId:x=>x.id},getDialog:()=>({isGroup:true,entity:{}}),peer:()=>new Api.InputPeerChat({chatId:1n}),normalize:m=>({id:m.id,out:m.out,poll:normalizePoll(m.media)}),randomId:()=>helpers.generateRandomLong(true),buffer:x=>Buffer.from(x)});
 const draft={question:'Question',answers:['A','B'],multiple:true};
 assert.equal((await a.createPoll('chat',draft)).poll.question,'Question');
 wrongPeer=true;await assert.rejects(a.createPoll('chat',draft),/POLL_CREATE_UNCONFIRMED/);assert.equal(invokes,2);
});
test('Demo supports read-only synthetic poll viewing, multi-vote and creation; normal message summary retains heading semantics',async()=>{
 const a=demoAdapter(),m=(await a.messages('1')).find(x=>x.poll);assert.ok(m);assert.ok(canVotePoll(m.poll));
 const keys=m.poll.options.slice(0,2).map(a=>a.key);
 assert.ok(pollSelectionConfirmed((await a.votePoll('1',m.id,m.poll.id,keys,m.poll)).poll,keys));
 const created=await a.createPoll('1',{question:'New poll',answers:['A','B']});
 assert.ok((await a.messages('1')).some(m=>m.id===created.id&&m.poll));assert.match(messageSummary(created,{type:'group'},[]),/New poll/);
 assert.equal(a.canCreatePoll('3'),false);
});
test('Every poll interface string has six local translations',()=>{
 for(const {code} of LANGUAGES){setLocale(code);for(const row of pollRows.split('\n')){const [key,...values]=row.split('|');assert.equal(values.length,5);assert.ok(t(key));}}
 setLocale('zh-Hant');
});
test('Native poll forms, independent message control and explicit submit are included in the app',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../static/index.html',import.meta.url),'utf8'),ui=await readFile(new URL('../src/poll-ui.mjs',import.meta.url),'utf8'),app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(html,/<dialog id="pollDialog" aria-labelledby="pollTitle" aria-describedby="pollQuestion pollPrivacy"/);
 assert.match(html,/<form id="pollVoteForm"><fieldset aria-labelledby="pollOptionsTitle" aria-describedby="pollQuestion pollType pollPrivacy"/);
 assert.match(html,/<button id="pollVoteSubmit" type="submit" disabled hidden>/);
 assert.match(html,/<textarea id="pollCreateQuestion"[^>]+required/);
 assert.match(ui,/input\.type=p\.multiple\?'checkbox':'radio'/);
 assert.match(ui,/voteForm\.addEventListener\('submit'/);
 assert.match(app,/pollButton\.className='message-poll'/);
 const {applyMessageTabStops}=await import('../src/message-focus.mjs');const control={};
 const row={querySelectorAll(selector){assert.match(selector,/\.message-poll/);return [control]}};
 applyMessageTabStops(row,{selected:false});assert.equal(control.tabIndex,-1);
 applyMessageTabStops(row,{mobile:true});assert.equal(control.tabIndex,0);
});
