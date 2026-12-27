// Telegram layer 237: pollAnswer.option is opaque bytes, not an answer index.
// https://core.telegram.org/api/poll
import {normalizeMessageSpoilers} from './message-spoilers.mjs';

const integer=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const plain=(text,max=1024)=>normalizeMessageSpoilers(String(text?.text||''),text?.entities).text.slice(0,max);
export function pollOptionKey(option){
 if(!(option instanceof Uint8Array)||!option.length||option.length>128)return null;
 return Array.from(option,b=>b.toString(16).padStart(2,'0')).join('');
}
export function normalizePoll(media,{now=Math.floor(Date.now()/1000)}={}){
 if(media?.className!=='MessageMediaPoll'||media.poll?.className!=='Poll')return null;
 const p=media.poll,r=media.results,answers=p.answers;
 if(!Array.isArray(answers)||answers.length<2||answers.length>100)return null;
 const id=String(p.id??'');if(!/^-?\d+$/.test(id))return null;
 const full=r?.className==='PollResults'&&!r.min;
 const closed=!!p.closed||Number.isInteger(p.closeDate)&&p.closeDate<=now;
 const hidden=!!p.hideResultsUntilClose&&!closed;
 const byKey=new Map((r?.results||[]).map(a=>[pollOptionKey(a.option),a]));
 const keys=new Set(),options=[];
 for(const a of answers){
  const key=pollOptionKey(a.option);
  if(a.className!=='PollAnswer'||!key||keys.has(key))return null;
  keys.add(key);
  const x=byKey.get(key);
  options.push({key,text:plain(a.text,512),chosen:full&&!!x?.chosen,count:hidden?null:integer(x?.voters),hasMedia:!!a.media});
 }
 return {id,question:plain(p.question),options,closed,multiple:!!p.multipleChoice,quiz:!!p.quiz,
  publicVoters:!!p.publicVoters,selectionKnown:full,
  // Restricted/open-answer/media polls are view-only until their eligibility
  // and richer answer editors can be implemented. Do not guess access.
  unsupported:!!(p.subscribersOnly||p.countriesIso2?.length||p.openAnswers||media.attachedMedia||
   options.some(a=>a.hasMedia||!a.text)||p.question?.entities?.some(e=>e.className==='MessageEntitySpoiler')||answers.some(a=>a.text?.entities?.some(e=>e.className==='MessageEntitySpoiler'))),revotingDisabled:!!p.revotingDisabled,hiddenResults:hidden,
  total:hidden?null:integer(r?.totalVoters)};
}
export function canVotePoll(poll){
 return !!(poll&&!poll.closed&&!poll.unsupported&&poll.selectionKnown&&!poll.options.some(a=>a.chosen));
}
export function pollSelection(poll,keys){
 if(!canVotePoll(poll)||!Array.isArray(keys)||!keys.length||(!poll.multiple&&keys.length!==1))throw Error('POLL_VOTE_INVALID');
 const selected=new Set(keys);
 if(selected.size!==keys.length||keys.some(k=>!poll.options.some(a=>a.key===k)))throw Error('POLL_VOTE_INVALID');
 return keys;
}
export function pollSelectionConfirmed(poll,keys){
 const chosen=poll?.options?.filter(a=>a.chosen).map(a=>a.key)||[];
 return !!poll?.selectionKnown&&chosen.length===keys.length&&keys.every(k=>chosen.includes(k));
}
export function normalizePollDraft(input){
 const q=typeof input?.question==='string'?input.question.trim():'';
 const answers=Array.isArray(input?.answers)?input.answers.map(a=>typeof a==='string'?a.trim():''):[];
 // Conservative common Telegram limits; server may impose stricter limits.
 if(!q||q.length>300||answers.length<2||answers.length>10||answers.some(a=>!a||a.length>100)||new Set(answers).size!==answers.length)throw Error('POLL_DRAFT_INVALID');
 return {question:q,answers,multiple:!!input.multiple};
}
export function canCreatePollInDialog(d){
 const e=d?.entity;
 if(!e||e.left||e.kicked||e.deleted||e.deactivated||e.min||e.forum||e.monoforum||e.restricted)return false;
 if(!d.isGroup&&!d.isChannel)return false;
 if(e.sendPaidMessagesStars&&String(e.sendPaidMessagesStars)!=='0')return false;
 if(d.isChannel&&!d.isGroup)return !!(e.creator||e.adminRights?.postMessages);
 if(e.creator||e.adminRights)return true;
 const banned=e.bannedRights,defaults=e.defaultBannedRights;
 return ![banned,defaults].some(r=>r?.sendPolls||r?.sendMessages||r?.sendMedia||r?.viewMessages);
}
export function createPollAdapter({client,Api,utils,getDialog,peer,normalize,randomId,buffer}){
 const exact=(id,mid,m)=>{try{return Number.isSafeInteger(m?.id)&&m.id>0&&(mid===null||m.id===mid)&&
   m.peerId&&String(utils.getPeerId(m.peerId))===String(id)&&m.media?.className==='MessageMediaPoll';}catch{return false}};
 const read=async(id,mid,expectedPollId)=>{
  if(!Number.isSafeInteger(mid)||mid<=0)throw Error('POLL_NOT_AVAILABLE');
  const rows=Array.from(await client.getMessages(peer(id),{ids:[mid]}));
  const m=rows.find(x=>exact(id,mid,x)),poll=normalizePoll(m?.media);
  if(!poll||poll.id!==String(expectedPollId))throw Error('POLL_NOT_AVAILABLE');
  return {m,poll};
 };
 return {
  canCreatePoll:id=>canCreatePollInDialog(getDialog(id)),
  getPoll:async(id,mid,pollId)=>{const {m}=await read(id,mid,pollId);return normalize(m,getDialog(id));},
  votePoll:async(id,mid,pollId,keys,expected)=>{
   // Refetch exact poll immediately before committing. Never send stale
   // answer offsets or an option that came from a different message.
   const {m,poll}=await read(id,mid,pollId);pollSelection(poll,keys);
   if(!expected||expected.id!==poll.id||expected.question!==poll.question||expected.publicVoters!==poll.publicVoters||expected.multiple!==poll.multiple||
    keys.some(k=>expected.options.find(a=>a.key===k)?.text!==poll.options.find(a=>a.key===k)?.text))throw Error('POLL_CONTENT_CHANGED');
   const options=keys.map(k=>m.media.poll.answers.find(a=>pollOptionKey(a.option)===k).option);
   // A failed transport result may still correspond to a committed vote. Read
   // back from Telegram once regardless of success; never blindly resubmit.
   try{await client.invoke(new Api.messages.SendVote({peer:peer(id),msgId:mid,options}));}catch{}
   try{const current=await read(id,mid,pollId);if(pollSelectionConfirmed(current.poll,keys))return normalize(current.m,getDialog(id));}catch{}
   throw Error('POLL_VOTE_UNCONFIRMED');
  },
  createPoll:async(id,input)=>{
   if(!canCreatePollInDialog(getDialog(id)))throw Error('POLL_CREATE_NOT_ALLOWED');
   const spec=normalizePollDraft(input),target=peer(id),rid=randomId();
   const text=text=>new Api.TextWithEntities({text,entities:[]});
   const poll=new Api.Poll({id:rid,hash:0n,question:text(spec.question),multipleChoice:spec.multiple,answers:spec.answers.map((a,i)=>new Api.PollAnswer({text:text(a),option:buffer([i])}))});
   const media=new Api.InputMediaPoll({poll});
   // Separate from the ordinary composer; never clear a text/reply draft.
   const request=new Api.messages.SendMedia({peer:target,media,message:'',randomId:rid});
   try{
    const result=await client.invoke(request),row=client._getResponseMessage(request,result,target),sent=normalizePoll(row?.media);
    if(!exact(id,null,row)||!row.out||!sent||sent.question!==spec.question||sent.multiple!==spec.multiple||sent.publicVoters||sent.options.length!==spec.answers.length||
     sent.options.some((a,i)=>a.text!==spec.answers[i]))throw Error('POLL_CREATE_UNCONFIRMED');
    return normalize(row,getDialog(id));
   }catch{throw Error('POLL_CREATE_UNCONFIRMED');}
  }
 };
}
