import test from 'node:test';
import assert from 'node:assert/strict';
import {Api,utils} from 'teleproto';
import {normalizeReactions,selectedReactions,reactionIdentity,validReactionEmoji,availableReactionOptions,reactionChange,reactionSelectionConfirmed,reactionCanList,reactorPage,createReactionAdapter,MAX_REACTION_TYPES} from '../src/message-reactions.mjs';
import {demoAdapter} from '../src/demo.js';
import {messageSummary} from '../src/message-summary.mjs';
import {t,setLocale,LANGUAGES} from '../src/i18n.mjs';
import {reactionRows} from '../src/reaction-i18n.mjs';
const emoji=emoticon=>new Api.ReactionEmoji({emoticon});
const count=(reaction,n,chosenOrder)=>new Api.ReactionCount({reaction,count:n,chosenOrder});
const raw=(rows,flags={})=>new Api.MessageReactions({results:rows,canSeeList:true,...flags});
const symbol=(emoji)=>({kind:'emoji',emoji,key:'e:'+emoji});
const catalog=(values=['👍','❤️','🔥'])=>({className:'messages.AvailableReactions',reactions:values.map(reaction=>({className:'AvailableReaction',reaction}))});
const details=(reactions,overrides={})=>({reactions,available:['👍','❤️','🔥'].map(symbol),canMutate:true,limit:3,uniqueLimit:11,...overrides});

test('Ordinary, custom and paid reaction counts retain exact identities and order 0 is selected; min/malformed are not authoritative',()=>{
 const c=new Api.ReactionCustomEmoji({documentId:123n}),stars=new Api.ReactionPaid();
 const r=normalizeReactions(raw([count(emoji('👍'),3,2),count(emoji('❤️'),2,0),count(c,1),count(stars,100,3)]));
 assert.deepEqual(selectedReactions(r).map(x=>x.emoji),['❤️','👍']);assert.equal(r.results[2].kind,'custom');assert.equal(r.results[3].kind,'paid');
 assert.equal(r.results[3].order,null);assert.ok(r.selectionKnown);
 assert.equal(normalizeReactions(raw([count(emoji('👍'),1)],{min:true})).selectionKnown,false);
 assert.equal(normalizeReactions(raw([count(emoji('👍'),1),count(emoji('👍'),2)])).selectionKnown,false);
 assert.equal(normalizeReactions(raw([count(emoji('👍'),1,1),count(emoji('❤️'),1,1)])).selectionKnown,false);
 assert.equal(normalizeReactions(raw(Array(MAX_REACTION_TYPES+1).fill(count(emoji('👍'),1)))).selectionKnown,false);
 assert.equal(normalizeReactions(null).selectionKnown,true);
 for(const x of ['hello','<script>','👍\n','123','',null])assert.equal(validReactionEmoji(x),false);
 for(const x of ['👍','❤️','👨‍👩‍👧‍👧','1️⃣','🇹🇼'])assert.equal(validReactionEmoji(x),true);
 assert.equal(reactionIdentity(new Api.ReactionPaid()).kind,'paid');
});
test('Catalog is restricted by real Telegram policy, inactive/premium and custom/paid choices are excluded',()=>{
 const full=catalog();full.reactions.push({className:'AvailableReaction',reaction:'👎',premium:true},{className:'AvailableReaction',reaction:'👏',inactive:true});
 const all=new Api.ChatReactionsAll({});
 assert.deepEqual(availableReactionOptions(full,all).map(x=>x.emoji),['👍','❤️','🔥']);
 assert.deepEqual(availableReactionOptions(full,all,{premium:true}).map(x=>x.emoji),['👍','❤️','🔥','👎']);
 const some=new Api.ChatReactionsSome({reactions:[emoji('❤️'),new Api.ReactionCustomEmoji({documentId:42n}),new Api.ReactionPaid()]});
 assert.deepEqual(availableReactionOptions(full,some).map(x=>x.emoji),['❤️']);
 assert.deepEqual(availableReactionOptions(full,new Api.ChatReactionsNone()),[]);
});
test('Ordinary changes preserve selected order, never auto-replace others or clear unknown/custom choices; exact readback',()=>{
 const r=normalizeReactions(raw([count(emoji('👍'),3,1),count(emoji('❤️'),2,0)]));
 assert.deepEqual(reactionChange(details(r),'🔥',true),['❤️','👍','🔥']);
 assert.deepEqual(reactionChange(details(r),'❤️',false),['👍']);
 assert.throws(()=>reactionChange(details(r,{limit:2}),'🔥',true),/REACTIONS_NOT_ALLOWED/);
 assert.throws(()=>reactionChange(details(r,{uniqueLimit:2}),'🔥',true),/REACTIONS_NOT_ALLOWED/);
 assert.throws(()=>reactionChange(details(r),'❤️',true),/REACTIONS_CHANGED/);
 assert.throws(()=>reactionChange(details(normalizeReactions(raw([count(new Api.ReactionCustomEmoji({documentId:1n}),1,0)]))),'🔥',true),/REACTIONS_UNSUPPORTED_SELECTION/);
 assert.throws(()=>reactionChange(details({...r,selectionKnown:false}),'🔥',true),/REACTIONS_UNAVAILABLE/);
 assert.ok(reactionSelectionConfirmed(r,['❤️','👍']));
 assert.equal(reactionSelectionConfirmed(r,['👍','❤️']),false);
});
test('Reactor page matches exact peer IDs and limits, paid identities never exposed, broadcast and hidden identities not queried',()=>{
 const u={className:'User',id:41n,firstName:'Alice'},ch={className:'Channel',id:41n,title:'Channel'};
 const result={className:'messages.MessageReactionsList',count:3,reactions:[
  {className:'MessagePeerReaction',peerId:new Api.PeerUser({userId:41n}),reaction:emoji('👍')},
  {className:'MessagePeerReaction',peerId:new Api.PeerChannel({channelId:41n}),reaction:emoji('❤️')},
  {className:'MessagePeerReaction',peerId:new Api.PeerUser({userId:42n}),reaction:new Api.ReactionPaid()}
 ],users:[u],chats:[ch],nextOffset:'next'};
 const pid=x=>x.className==='User'?String(x.id):x.className==='Channel'?String(utils.getPeerId(new Api.PeerChannel({channelId:x.id}))):utils.getPeerId(x);
 const page=reactorPage(result,{peerId:pid});
 assert.deepEqual(page.rows.map(x=>x.name),['Alice','Channel']);assert.equal(page.next,'next');
 assert.throws(()=>reactorPage(result,{peerId:pid,offset:'next'}),/REACTIONS_LIST_INVALID/);
 assert.equal(reactionCanList({id:1,reactions:normalizeReactions(raw([count(emoji('👍'),1)]))},{type:'channel'}),false);
 assert.equal(reactionCanList({id:1,reactions:normalizeReactions(raw([count(emoji('👍'),1)],{canSeeList:false}))},{type:'group'}),false);
});

function mockAdapter({isChannel=false,hidden=false,identity=false,restriction='all'}={}){
 const id=isChannel?String(utils.getPeerId(new Api.PeerChannel({channelId:1n}))):'-1';
 const input=isChannel?new Api.InputPeerChannel({channelId:1n,accessHash:2n}):new Api.InputPeerChat({chatId:1n});
 const peerId=isChannel?new Api.PeerChannel({channelId:1n}):new Api.PeerChat({chatId:1n});
 const d={entity:{id:1n,className:isChannel?'Channel':'Chat'},isChannel,isGroup:!isChannel};
 let row={className:'Message',id:4,peerId,reactions:raw([count(emoji('👍'),2,0)],{canSeeList:!hidden})};
 const sent=[],listed=[];
 let readback=true,updates=[];
 const client={
  getMessages:async()=>[row],
  _getAppConfig:async()=>({reactions_user_max_default:3,reactions_uniq_max:11}),
  invoke:async req=>{
   if(req instanceof Api.messages.GetFullChat||req instanceof Api.channels.GetFullChannel)
    return {fullChat:{className:isChannel?'ChannelFull':'ChatFull',id:1n,availableReactions:restriction==='all'?new Api.ChatReactionsAll({}):new Api.ChatReactionsNone(),...(identity?{defaultSendAs:new Api.PeerChannel({channelId:22n})}:{})}};
   if(req instanceof Api.messages.GetAvailableReactions)return catalog();
   if(req instanceof Api.messages.GetMessagesReactions)return {updates};
   if(req instanceof Api.messages.SendReaction){
    assert.ok(req.getBytes().length>12);assert.ok(req.reaction.every(r=>r instanceof Api.ReactionEmoji));
    sent.push(req.reaction.map(r=>r.emoticon));
    if(readback)row={...row,reactions:raw(req.reaction.map((r,i)=>count(r,1,i)))};
    throw Error('network transport uncertain'); // exact server readback is authoritative
   }
   if(req instanceof Api.messages.GetMessageReactionsList){
    listed.push(req);assert.ok(req.getBytes().length>12);
    return {className:'messages.MessageReactionsList',count:0,reactions:[],users:[],chats:[]};
   }
   throw Error('unexpected request '+req.className);
  }
 };
 const a=createReactionAdapter({client,Api,utils,getDialog:()=>d,peer:()=>input,selfId:'99'});
 return {a,id,sent,listed,altRow:fn=>{row=fn(row)},readback:v=>{readback=v},updates:v=>{updates=v}};
}
test('Exact peer and message readback; serialize real TL ordinary requests, including empty removal; no auto retry on ambiguous send',async()=>{
 const m=mockAdapter(),start=await m.a.getReactionDetails(m.id,4);
 assert.ok(start.canMutate);assert.equal(start.limit,3);
 const changed=await m.a.changeReaction(m.id,4,'❤️',true,start.reactions);
 assert.deepEqual(m.sent,[['👍','❤️']]);assert.ok(reactionSelectionConfirmed(changed.reactions,['👍','❤️']));
 await assert.rejects(m.a.changeReaction(m.id,4,'❤️',true,start.reactions),/REACTIONS_CHANGED/);
 const removed=await m.a.changeReaction(m.id,4,'👍',false,changed.reactions);
 const empty=await m.a.changeReaction(m.id,4,'❤️',false,removed.reactions);
 assert.deepEqual(m.sent.at(-1),[]);assert.ok(reactionSelectionConfirmed(empty.reactions,[]));
 m.readback(false);
 await assert.rejects(m.a.changeReaction(m.id,4,'🔥',true,empty.reactions),/REACTIONS_UNCONFIRMED/);
 assert.equal(m.sent.length,4);
 await assert.rejects(m.a.getReactionDetails('-999',4),/REACTIONS_NOT_AVAILABLE/);
 m.altRow(row=>({...row,id:5}));await assert.rejects(m.a.getReactionDetails(m.id,4),/REACTIONS_NOT_AVAILABLE/);
 assert.equal(m.sent.length,4);
});
test('Min reaction models require exact full UpdateMessageReactions, poll patches only matching visible message ids and peers',async()=>{
 const m=mockAdapter();m.altRow(r=>({...r,reactions:raw([count(emoji('👍'),4)],{min:true})}));
 const good={className:'UpdateMessageReactions',peer:new Api.PeerChat({chatId:1n}),msgId:4,reactions:raw([count(emoji('👍'),4,0)])};
 m.updates([{...good,peer:new Api.PeerChat({chatId:2n})},{...good,msgId:5},{...good,savedPeerId:new Api.PeerChat({chatId:3n})}]);
 const unknown=await m.a.getReactionDetails(m.id,4);assert.equal(unknown.canMutate,false);
 assert.deepEqual(await m.a.refreshReactionCounts(m.id,[4]),[]);
 m.updates([good]);const full=await m.a.getReactionDetails(m.id,4);assert.equal(full.canMutate,true);
 assert.deepEqual(selectedReactions(full.reactions).map(r=>r.emoji),['👍']);
 const patches=await m.a.refreshReactionCounts(m.id,[4]);assert.equal(patches.length,1);assert.equal(patches[0].mid,4);
 await assert.rejects(m.a.refreshReactionCounts(m.id,[4,4]),/REACTIONS_NOT_AVAILABLE/);
});
test('Target can become disallowed; canceled request, wrong peer, hidden/broadcast reactor lists never send',async()=>{
 for(const args of [{restriction:'none'},{identity:true}]){
  const m=mockAdapter(args),s=await m.a.getReactionDetails(m.id,4);
  assert.equal(s.canMutate,false);await assert.rejects(m.a.changeReaction(m.id,4,'❤️',true,s.reactions),/REACTIONS_UNAVAILABLE/);assert.equal(m.sent.length,0);
 }
 for(const args of [{hidden:true},{isChannel:true}]){
  const m=mockAdapter(args);await assert.rejects(m.a.listReactors(m.id,4),/REACTIONS_LIST_NOT_ALLOWED/);assert.equal(m.listed.length,0);
 }
 const m=mockAdapter(),details=await m.a.getReactionDetails(m.id,4),controller=new AbortController();controller.abort();
 await assert.rejects(m.a.changeReaction(m.id,4,'❤️',true,details.reactions,controller.signal),/REACTIONS_CANCELLED/);assert.equal(m.sent.length,0);
 await m.a.listReactors(m.id,4);assert.equal(m.listed.length,1);
 m.altRow(row=>({...row,peerId:new Api.PeerChat({chatId:3n})}));
 await assert.rejects(m.a.listReactors(m.id,4),/REACTIONS_NOT_AVAILABLE/);assert.equal(m.listed.length,1);
});
test('Demo contains a genuine two-page synthetic reactor list, toggle and removal update counts and headings without adding navigation focus to empty text',async()=>{
 const a=demoAdapter(),m=(await a.messages('1')).find(x=>x.id===36),d=await a.getReactionDetails('1',36);
 setLocale('en');assert.match(messageSummary(m,{type:'group'},[]),/Reactions:.*31.*Your reaction/);
 const page=await a.listReactors('1',36);assert.equal(page.rows.length,30);assert.ok(page.next);
 const page2=await a.listReactors('1',36,page.next);assert.equal(page2.rows.length,2);assert.equal(page2.next,null);
 const updated=await a.changeReaction('1',36,'👍',true,d.reactions);
 assert.equal(updated.reactions.results.find(r=>r.emoji==='👍').count,32);
 const removed=await a.changeReaction('1',36,'❤️',false,updated.reactions);assert.ok(reactionSelectionConfirmed(removed.reactions,['👍']));
 setLocale('zh-Hant');
});
test('All six reaction interface translations and native dialog controls',async()=>{
 for(const {code} of LANGUAGES){setLocale(code);for(const line of reactionRows.split('\n')){const [key,...values]=line.split('|');assert.equal(values.length,5);assert.ok(t(key));assert.equal(t(key),code==='zh-Hant'?key:values[['en','zh-Hans','es','ru','uk'].indexOf(code)]);}}
 setLocale('zh-Hant');
 const {readFile}=await import('node:fs/promises'),html=await readFile(new URL('../static/index.html',import.meta.url),'utf8'),app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(html,/<dialog id="reactionDialog" aria-labelledby="reactionTitle">/);assert.match(app,/reactionButton.className='message-reactions'/);
 const {applyMessageTabStops}=await import('../src/message-focus.mjs'),control={};
 applyMessageTabStops({querySelectorAll(sel){assert.match(sel,/\.message-reactions/);return [control]}},{selected:false});assert.equal(control.tabIndex,-1);
});
