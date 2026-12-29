// Ordinary Telegram message reactions, pinned Teleproto layer 237.
// https://core.telegram.org/api/reactions
import {canonicalPeerId} from './live-sync.mjs';
import {CALL_EMOJI_TABLE} from './calls/emoji-table.mjs';
export const MAX_REACTION_TYPES=256;
export const REACTOR_PAGE_SIZE=30;
export const MAX_REACTORS=300;
const emojiPattern=/^(?:\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*|\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3)$/u;
export function validReactionEmoji(e){return typeof e==='string'&&e.length>0&&e.length<=32&&emojiPattern.test(e);}
const safeCount=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const safeLimit=(n,fallback,max=MAX_REACTION_TYPES)=>Number.isSafeInteger(n)&&n>0?Math.min(n,max):fallback;
const normalizeSymbol=s=>s.replace(/\uFE0F/g,'');
const emojiNames=new Map(CALL_EMOJI_TABLE.map(row=>[normalizeSymbol(row[0]),row]));
// Supplement common standard reactions that are not in the call fingerprint
// symbol list. These short translated names are client-local and do not
// alter the exact server emoji string used for sending.
for(const row of [
 ['❤️','red heart','紅心','红心','corazón rojo','красное сердце','червоне серце'],
 ['😂','face with tears of joy','笑哭','笑哭','cara llorando de risa','смех до слёз','сміх до сліз'],
 ['🤣','rolling on the floor laughing','笑翻了','笑翻了','revolcarse de risa','катается от смеха','качатися від сміху'],
 ['😁','beaming face','露齒而笑','露齿而笑','cara radiante','сияющая улыбка','сяйлива усмішка'],
 ['🎉','party popper','拉炮','礼花','confeti','хлопушка','хлопавка'],
 ['😢','crying face','哭泣','哭泣','cara llorando','плач','плач'],
 ['🥰','smiling face with hearts','愛心笑臉','爱心笑脸','cara sonriente con corazones','улыбка с сердечками','усмішка із серцями'],
 ['🤔','thinking face','思考','思考','cara pensativa','задумчивое лицо','замислене обличчя'],
 ['🤯','exploding head','腦袋爆炸','脑袋爆炸','cabeza explotando','взрыв головы','вибух голови'],
 ['💔','broken heart','心碎','心碎','corazón roto','разбитое сердце','розбите серце'],
 ['🫡','saluting face','敬禮','敬礼','cara saludando','отдаёт честь','віддає честь'],
 ['😱','face screaming in fear','驚嚇','惊吓','cara gritando de miedo','ужас','жах']
])emojiNames.set(normalizeSymbol(row[0]),row);
const localeColumn={'en':1,'zh-Hant':2,'zh-Hans':3,'es':4,'ru':5,'uk':6};
export function reactionLabel(reaction,t,locale='en'){
 if(reaction.kind==='paid')return t('付費星星');
 if(reaction.kind==='custom')return t('自訂表情');
 if(reaction.kind!=='emoji')return t('未知表情');
 const row=emojiNames.get(normalizeSymbol(reaction.emoji));
 const text=row?.[localeColumn[locale]||1];
 // Include the symbol, as it has native screen-reader pronunciation even
 // when the finite local name table does not contain a future emoji.
 return text?reaction.emoji+' '+text:reaction.title?reaction.emoji+' '+reaction.title:reaction.emoji;
}
export function reactionIdentity(value){
 if(value?.className==='ReactionEmoji'&&validReactionEmoji(value.emoticon))return {kind:'emoji',emoji:value.emoticon,key:'e:'+value.emoticon};
 if(value?.className==='ReactionCustomEmoji'&&/^-?\d{1,20}$/.test(String(value.documentId??'')))return {kind:'custom',key:'c:'+String(value.documentId)};
 if(value?.className==='ReactionPaid')return {kind:'paid',key:'paid'};
 return null;
}
export function normalizeReactions(raw){
 // Full exact message rows with no reaction constructor have no reactions.
 if(raw==null)return {results:[],selectionKnown:true,canSeeList:false,tags:false};
 const rows=raw.results;
 if(raw.className!=='MessageReactions'||!Array.isArray(rows)||rows.length>MAX_REACTION_TYPES)
  return {results:[],selectionKnown:false,canSeeList:false,tags:!!raw.reactionsAsTags};
 let selectionKnown=!raw.min;const results=[],keys=new Set(),orders=new Set();
 for(const row of rows){
  const identity=reactionIdentity(row?.reaction),count=safeCount(row?.count);
  if(!identity||count===null||keys.has(identity.key)){selectionKnown=false;continue;}
  const order=row.chosenOrder??null;
  if(order!==null&&(!Number.isSafeInteger(order)||order<0||count===0))selectionKnown=false;
  // Paid stars have a separate API and never belong in SendReaction.
  if(identity.kind!=='paid'&&order!==null){if(orders.has(order))selectionKnown=false;orders.add(order);}
  keys.add(identity.key);results.push({...identity,count,order:identity.kind==='paid'?null:order});
 }
 return {results,selectionKnown,canSeeList:!!raw.canSeeList,tags:!!raw.reactionsAsTags};
}
export function selectedReactions(model){
 return (model?.results||[]).filter(r=>r.order!==null&&r.order!==undefined&&r.kind!=='paid').sort((a,b)=>a.order-b.order);
}
export function reactionSummary(model,t,locale){
 if(!model||model.tags)return '';
 const rows=model.results.filter(r=>r.count>0);
 if(!rows.length)return '';
 const shown=rows.slice(0,8).map(r=>t('{reaction}：{count}',{reaction:reactionLabel(r,t,locale),count:r.count})+(model.selectionKnown&&r.order!==null?' ('+t('您的表情回應')+')':''));
 if(rows.length>shown.length)shown.push(t('另有 {count} 種表情回應',{count:rows.length-shown.length}));
 return t('表情回應：{reactions}',{reactions:shown.join(' · ')});
}
export function availableReactionOptions(raw,restriction,{premium=false}={}){
 if(raw?.className!=='messages.AvailableReactions'||!Array.isArray(raw.reactions)||raw.reactions.length>MAX_REACTION_TYPES)return [];
 if(restriction?.className!=='ChatReactionsAll'&&restriction?.className!=='ChatReactionsSome')return [];
 const allowed=restriction.className==='ChatReactionsSome'?new Set((restriction.reactions||[]).slice(0,MAX_REACTION_TYPES).filter(r=>r?.className==='ReactionEmoji').map(r=>r.emoticon)):null;
 const options=[],seen=new Set();
 for(const r of raw.reactions){
  if(r?.className!=='AvailableReaction'||r.inactive||r.premium&&!premium||!validReactionEmoji(r.reaction)||seen.has(r.reaction)||allowed&&!allowed.has(r.reaction))continue;
  seen.add(r.reaction);
  options.push({kind:'emoji',emoji:r.reaction,key:'e:'+r.reaction,title:cleanName(r.title).slice(0,80)});
 }
 return options;
}
export function reactionCanOpen(message,chat){
 return !!(message&&Number.isSafeInteger(message.id)&&message.id>0&&message.id<2147483647&&!chat?.isSelf&&!message.reactions?.tags&&
  !message.serviceAction&&!message.raw?.action&&!message.sponsor);
}
export function reactionCanList(message,chat){
 return !!(reactionCanOpen(message,chat)&&chat?.type==='group'&&message.reactions?.canSeeList&&message.reactions.results.some(r=>r.count>0&&r.kind!=='paid'));
}
export function sameReactionSelection(a,b){
 return !!(a?.selectionKnown&&b?.selectionKnown&&JSON.stringify(selectedReactions(a).map(r=>r.key))===JSON.stringify(selectedReactions(b).map(r=>r.key)));
}
export function reactionChange(details,emoji,add){
 if(!details?.canMutate||!details.reactions?.selectionKnown||!validReactionEmoji(emoji)||typeof add!=='boolean')throw Error('REACTIONS_UNAVAILABLE');
 const current=selectedReactions(details.reactions);
 if(current.some(r=>r.kind!=='emoji'))throw Error('REACTIONS_UNSUPPORTED_SELECTION');
 const present=current.some(r=>r.emoji===emoji);
 if(add===present)throw Error('REACTIONS_CHANGED');
 if(!add)return current.filter(r=>r.emoji!==emoji).map(r=>r.emoji);
 if(!details.available.some(r=>r.emoji===emoji)||current.length>=details.limit)throw Error('REACTIONS_NOT_ALLOWED');
 // Count all non-paid existing types, including custom emoji, toward the
 // limit. Never automatically replace another reaction to free a slot.
 if(!details.reactions.results.some(r=>r.kind==='emoji'&&r.emoji===emoji&&r.count>0)&&
    details.reactions.results.filter(r=>r.kind!=='paid'&&r.count>0).length>=details.uniqueLimit)throw Error('REACTIONS_NOT_ALLOWED');
 return [...current.map(r=>r.emoji),emoji];
}
export function reactionSelectionConfirmed(model,expected){
 return !!(model?.selectionKnown&&JSON.stringify(selectedReactions(model).map(r=>r.emoji))===JSON.stringify(expected)&&selectedReactions(model).every(r=>r.kind==='emoji'));
}
export const validReactorOffset=offset=>offset===null||typeof offset==='string'&&offset.length>0&&offset.length<=1024;
const cleanName=s=>String(s??'').replace(/[\u0000-\u001F\u007F-\u009F]/g,' ').trim().slice(0,256);
export function reactorPage(response,{peerId,selfId,offset=null}){
 if(response?.className!=='messages.MessageReactionsList'||!Array.isArray(response.reactions)||response.reactions.length>REACTOR_PAGE_SIZE||safeCount(response.count)===null)
  throw Error('REACTIONS_LIST_INVALID');
 // Match the exact attributed peer; never guess sender from positional data.
 const entities=new Map();
 for(const e of [...(response.users||[]).slice(0,REACTOR_PAGE_SIZE*2),...(response.chats||[]).slice(0,REACTOR_PAGE_SIZE*2)]){
  if(!['User','Chat','Channel','ChatForbidden','ChannelForbidden'].includes(e?.className))continue;
  const id=canonicalPeerId(e,peerId,selfId);if(id)entities.set(id,e);
 }
 const rows=[],keys=new Set();
 for(const row of response.reactions){
  if(row?.className!=='MessagePeerReaction')continue;
  const id=canonicalPeerId(row.peerId,peerId,selfId),r=reactionIdentity(row.reaction);
  // Do not reveal any paid-reaction senders, even if a malformed result
  // contains one; that feature has its own privacy controls.
  if(!id||!r||r.kind==='paid')continue;
  const key=id+'/'+r.key;if(keys.has(key))continue;keys.add(key);
  const e=entities.get(id),name=cleanName(e?.title||[e?.firstName,e?.lastName].filter(Boolean).join(' ')||e?.username);
  rows.push({...r,key,peerId:id,name,my:!!row.my});
 }
 const next=response.nextOffset??null;
 if(!validReactorOffset(next)||next!==null&&next===offset)throw Error('REACTIONS_LIST_INVALID');
 return {rows,count:response.count,next};
}
export function createReactionAdapter({client,Api,utils,getDialog,peer,selfId,premium=false}){
 const pid=x=>canonicalPeerId(x,utils.getPeerId,selfId);
 const pending=new Set();
 function target(id,mid){
  const d=getDialog(id),input=peer(id);
  if(!d||!Number.isSafeInteger(mid)||mid<=0||mid>=2147483647||String(id)===String(selfId)||pid(input)!==String(id))
   throw Error('REACTIONS_NOT_AVAILABLE');
  return {d,input};
 }
 const exact=(id,mid,m)=>m?.className==='Message'&&m.id===mid&&pid(m.peerId)===String(id);
 async function read(id,mid,input){
  const m=Array.from(await client.getMessages(input,{ids:[mid]})).find(x=>exact(id,mid,x));
  if(!m||m.reactions?.reactionsAsTags)throw Error('REACTIONS_NOT_AVAILABLE');
  let reactions=normalizeReactions(m.reactions);
  if(m.reactions?.min){
   const result=await client.invoke(new Api.messages.GetMessagesReactions({peer:input,id:[mid]}));
   const u=(result?.updates||[]).find(x=>x?.className==='UpdateMessageReactions'&&x.msgId===mid&&!x.savedPeerId&&pid(x.peer)===String(id));
   if(u)reactions=normalizeReactions(u.reactions);
  }
  return {m,reactions};
 }
 async function policy(id,d,input){
  const e=d.entity;
  const mayReact=!!e&&!e.left&&!e.kicked&&!e.deleted&&!e.deactivated&&!e.min&&!e.monoforum&&['User','Chat','Channel'].includes(e.className);
  if(!mayReact)return {available:[],limit:1,uniqueLimit:1,allowed:false};
  let restriction={className:'ChatReactionsAll'},uniqueLimit;
  if(!d.isUser){
   const bare=d.isChannel?input.channelId:input.chatId;
   if(!bare||String(bare)!==String(e.id))throw Error('REACTIONS_NOT_AVAILABLE');
   const result=await client.invoke(d.isChannel?new Api.channels.GetFullChannel({channel:input}):new Api.messages.GetFullChat({chatId:bare}));
   const info=result?.fullChat;
   if(!info||info.className!==(d.isChannel?'ChannelFull':'ChatFull')||String(info.id)!==String(bare))throw Error('REACTIONS_NOT_AVAILABLE');
   // Server default identity may be an anonymous admin/channel; never
   // silently react as an identity different from this signed-in user.
   if(info.defaultSendAs&&pid(info.defaultSendAs)!==String(selfId))return {available:[],limit:1,uniqueLimit:1,allowed:false};
   restriction=info.availableReactions;uniqueLimit=info.reactionsLimit;
   if(!['ChatReactionsAll','ChatReactionsSome'].includes(restriction?.className))return {available:[],limit:1,uniqueLimit:1,allowed:false};
  }
  const [catalog,config]=await Promise.all([
   client.invoke(new Api.messages.GetAvailableReactions({hash:0})),
   client._getAppConfig()
  ]);
  if(catalog?.className!=='messages.AvailableReactions')throw Error('REACTIONS_NOT_AVAILABLE');
  return {available:availableReactionOptions(catalog,restriction,{premium}),
   limit:safeLimit(config?.[premium?'reactions_user_max_premium':'reactions_user_max_default'],1,50),
   uniqueLimit:safeLimit(uniqueLimit,safeLimit(config?.reactions_uniq_max,1)),allowed:true};
 }
 async function detail(id,mid){
  const {d,input}=target(id,mid);let p;
  try{p=await policy(id,d,input);}catch{p={available:[],limit:1,uniqueLimit:1,allowed:false};}
  // Read the exact message after potentially slow permission/capability RPCs.
  const {reactions}=await read(id,mid,input);
  const canMutate=p.allowed&&reactions.selectionKnown&&!reactions.tags&&selectedReactions(reactions).every(r=>r.kind==='emoji');
  return {mid,reactions,available:p.available,limit:p.limit,uniqueLimit:p.uniqueLimit,canMutate,
   canList:reactionCanList({id:mid,reactions},{type:d.isGroup?'group':'user'})};
 }
 return {
  getReactionDetails:detail,
  refreshReactionCounts:async(id,mids)=>{
   if(!Array.isArray(mids)||!mids.length||mids.length>30||new Set(mids).size!==mids.length)throw Error('REACTIONS_NOT_AVAILABLE');
   const {input}=target(id,mids[0]);
   if(mids.some(mid=>!Number.isSafeInteger(mid)||mid<=0||mid>=2147483647))throw Error('REACTIONS_NOT_AVAILABLE');
   const result=await client.invoke(new Api.messages.GetMessagesReactions({peer:input,id:mids})),wanted=new Set(mids),patches=new Map();
   for(const u of (result?.updates||[]).slice(0,100)){
    if(u?.className!=='UpdateMessageReactions'||u.savedPeerId||!wanted.has(u.msgId)||pid(u.peer)!==String(id))continue;
    patches.set(u.msgId,normalizeReactions(u.reactions));
   }
   return [...patches].map(([mid,reactions])=>({mid,reactions}));
  },
  changeReaction:async(id,mid,emoji,add,expected,signal)=>{
   const key=id+'/'+mid;
   if(pending.has(key))throw Error('REACTIONS_PENDING');
   pending.add(key);
   try{
    const {input}=target(id,mid),fresh=await detail(id,mid);
    if(!sameReactionSelection(expected,fresh.reactions))throw Error('REACTIONS_CHANGED');
    const requested=reactionChange(fresh,emoji,add);
    if(signal?.aborted)throw Error('REACTIONS_CANCELLED');
    // This request replaces the user's ordinary vector. No paid reaction
    // constructor, no purchase RPC, and no speculative optimistic changes.
    try{await client.invoke(new Api.messages.SendReaction({peer:input,msgId:mid,reaction:requested.map(emoticon=>new Api.ReactionEmoji({emoticon})),addToRecent:add||undefined}));}catch{}
    const {reactions}=await read(id,mid,input);
    if(!reactionSelectionConfirmed(reactions,requested))throw Error('REACTIONS_UNCONFIRMED');
    return {mid,reactions};
   }finally{pending.delete(key);}
  },
  listReactors:async(id,mid,offset=null)=>{
   if(!validReactorOffset(offset))throw Error('REACTIONS_LIST_INVALID');
   const {d,input}=target(id,mid);
   if(!d.isGroup)throw Error('REACTIONS_LIST_NOT_ALLOWED');
   const {reactions}=await read(id,mid,input);
   if(!reactionCanList({id:mid,reactions},{type:'group'}))throw Error('REACTIONS_LIST_NOT_ALLOWED');
   const response=await client.invoke(new Api.messages.GetMessageReactionsList({peer:input,id:mid,...(offset?{offset}:{}),limit:REACTOR_PAGE_SIZE}));
   return reactorPage(response,{peerId:utils.getPeerId,selfId,offset});
  }
 };
}
