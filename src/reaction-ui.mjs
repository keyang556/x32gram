import {installActionNavigation} from './list-keyboard.mjs';
import {MAX_REACTORS,reactionCanOpen,reactionLabel,reactionChange,selectedReactions} from './message-reactions.mjs';

function timed(p,controller,ms=25000){
 let timer;return Promise.race([p,new Promise((_,reject)=>timer=setTimeout(()=>{controller?.abort();reject(Error('REACTIONS_TIMEOUT'));},ms))]).finally(()=>clearTimeout(timer));
}
export function createReactionUI({$,t,getLocale,getAdapter,getChat,getMessage,getGeneration,isBusy,setBusy,onChanged,focusFallback}){
 const dialog=$('reactionDialog'),choices=$('reactionChoices'),rows=$('reactionReactors'),title=$('reactionTitle');
 const status=$('reactionStatus'),listStatus=$('reactionListStatus'),showList=$('reactionViewList'),loadMore=$('reactionMore');
 let active=null;
 const valid=s=>s===active&&s.a===getAdapter()&&s.id===getChat()?.id&&s.gen===getGeneration()&&!!getMessage(s.mid);
 const setStatus=key=>{status.textContent=key?t(key):'';};
 const selected=(s,row)=>s.details.reactions.selectionKnown&&row.order!==null&&row.order!==undefined&&row.kind!=='paid';
 const usable=el=>!!el?.isConnected&&!el.disabled&&!el.closest('[hidden]');
 function focusDefault(){
  const target=[$('reactionRefresh'),$('reactionClose'),title].find(usable);
  target?.focus();
 }
 function restoreReactionFocus(key){
  const target=[...choices.querySelectorAll('button')].find(x=>x.dataset.reactionKey===key&&usable(x));
  if(target)target.focus();else focusDefault();
 }
 function resetList(s){
  const hadListFocus=dialog.open&&$('reactionList').contains(document.activeElement);
  s.rows=new Map();s.offset=null;s.offsets=new Set();s.listStarted=false;s.listLoading=false;s.listVersion++;
  rows.replaceChildren();listStatus.textContent='';$('reactionList').hidden=true;loadMore.hidden=true;
  // Permissions can change while a row or the pager is focused.
  if(hadListFocus)focusDefault();
 }
 function render(s,focusKey){
  if(!valid(s))return;
  const d=s.details;
  // Capture identity before replacing children. Focus may have moved onto an
  // emoji while an unrelated async read was pending; preserve that specific
  // button, not a stale opener supplied by the earlier request.
  const focused=document.activeElement,hadFocus=dialog.open&&dialog.contains(focused);
  const key=focusKey||(hadFocus&&choices.contains(focused)?focused.dataset?.reactionKey:null);
  $('reactionMessage').textContent=s.summary();
  choices.replaceChildren();
  $('reactionNotice').textContent=d&&!d.canMutate?t('目前無法變更此訊息的表情回應。'):'';
  const byKey=new Map((d?.reactions.results||[]).map(r=>[r.key,r]));
  for(const r of d?.available||[])byKey.set(r.key,{...r,count:0,order:null,...byKey.get(r.key)});
  const enabled=!!d?.canMutate&&!s.loading&&!s.pending&&!s.uncertain;
  const listable=!!d?.canList;
  // Existing counts are always readable. Unsupported custom/paid reactions
  // are plain text, never controls that could spend Stars or erase reactions.
  for(const r of byKey.values()){
   if(r.count===0&&!d.available.some(a=>a.key===r.key))continue;
   const li=document.createElement('li'),isChosen=selected(s,r),label=t('{reaction}：{count}',{reaction:reactionLabel(r,t,getLocale()),count:r.count});
   let canToggle=false;
   if(r.kind==='emoji'&&enabled){try{reactionChange(d,r.emoji,!isChosen);canToggle=true;}catch{}}
   if(r.kind==='emoji'&&(canToggle||isChosen)){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.reactionKey=r.key;
    b.setAttribute('aria-pressed',String(isChosen));b.disabled=!canToggle;
    b.addEventListener('click',()=>{void mutate(s,r.emoji,!isChosen,r.key)});li.append(b);
   }else li.textContent=label+(isChosen?' ('+t('您的表情回應')+')':'');
   choices.append(li);
  }
  if(d?.reactions.selectionKnown===false)$('reactionNotice').textContent=t('目前無法確認您的表情回應。');
  if(d?.canMutate&&selectedReactions(d.reactions).length>=d.limit)
   $('reactionNotice').textContent=t('已達個人表情回應上限。可先移除您自己的表情回應。');
  showList.hidden=!listable;showList.disabled=s.loading||s.pending||s.listLoading;
  $('reactionRefresh').disabled=s.loading||s.pending||s.listLoading;
  $('reactionClose').disabled=s.pending;
  loadMore.disabled=s.loading||s.pending||s.listLoading;
  if(!listable){resetList(s);}
  if(dialog.open&&key)restoreReactionFocus(key);
  else if(hadFocus&&(!usable(focused)||!dialog.contains(document.activeElement))){
   // Native disabling/hiding may send focus to body. Recover only a focus
   // we owned when this synchronous redraw began.
   if(usable(focused))focused.focus({preventScroll:true});else if(!dialog.contains(document.activeElement)||!usable(document.activeElement))focusDefault();
  }
 }
 async function refresh(s,{fromMutation=false,focusKey,focusAnchor}={}){
  if(!valid(s)||s.loading||s.pending)return;
  s.loading=true;resetList(s);render(s);setStatus('載入中…');
  try{
   const d=await timed(s.a.getReactionDetails(s.id,s.mid));
   if(!valid(s))return;
   if(d?.mid!==s.mid||!d.reactions||!Array.isArray(d.available))throw Error('REACTIONS_NOT_AVAILABLE');
   s.details=d;s.uncertain=false;onChanged(s.mid,d.reactions);
   setStatus(fromMutation?'表情回應已更新。':'');
  }catch{if(valid(s)){s.uncertain=true;setStatus('無法載入表情回應。請重試。');}}
  finally{if(valid(s)){s.loading=false;render(s,focusAnchor&&document.activeElement===focusAnchor?focusKey:undefined);}}
 }
 async function mutate(s,emoji,add,key){
  if(!valid(s)||s.loading||s.pending||s.uncertain||isBusy())return;
  const expected=s.details.reactions;
  try{reactionChange(s.details,emoji,add);}catch{return;}
  const controller=new AbortController();s.controller=controller;s.pending=true;
  setBusy(true);resetList(s);setStatus('正在更新表情回應…');status.focus();render(s);
  let success=false;
  try{
   const result=await timed(s.a.changeReaction(s.id,s.mid,emoji,add,expected,controller.signal),controller);
   if(!valid(s))return;
   if(result?.mid!==s.mid||!result.reactions?.selectionKnown)throw Error('REACTIONS_UNCONFIRMED');
   s.details={...s.details,reactions:result.reactions};onChanged(s.mid,result.reactions);success=true;
  }catch{
   if(valid(s)){s.uncertain=true;setStatus('無法確認表情回應是否已更新。請重新載入後再操作。');}
  }finally{
   if(s===active){s.pending=false;s.controller=null;setBusy(false);if(valid(s)){render(s);if(success)void refresh(s,{fromMutation:true,focusKey:key,focusAnchor:status});else if(document.activeElement===status)focusDefault();}}
  }
 }
 async function fetchList(s,next=false){
  if(!valid(s)||s.pending||s.loading||s.listLoading||!s.details?.canList||next&&!s.offset)return;
  const trigger=next?loadMore:showList,ownsTrigger=document.activeElement===trigger;
  if(!next)resetList(s);
  s.listLoading=true;const version=s.listVersion,offset=next?s.offset:null;
  $('reactionList').hidden=false;listStatus.textContent=t('載入中…');
  // The native paging button will be disabled while loading. Move focus
  // to the list only if that button was actually focused. On later pages,
  // keep the currently displayed end in view.
  const anchor=next&&rows.lastElementChild?rows.lastElementChild:$('reactionReactorsTitle');
  if(ownsTrigger){anchor.tabIndex=-1;anchor.focus();}
  render(s);
  let destination=null;
  try{
   const result=await timed(s.a.listReactors(s.id,s.mid,offset));
   if(!valid(s)||version!==s.listVersion)return;
   if(!Array.isArray(result.rows)||!Number.isSafeInteger(result.count)||result.count<0)throw Error('REACTIONS_LIST_INVALID');
   // Bound pages, ignore duplicates if the server's live list moves.
   const added=[];
   for(const r of result.rows)if(!s.rows.has(r.key)&&s.rows.size<MAX_REACTORS){
    s.rows.set(r.key,r);const li=document.createElement('li');
    li.textContent=t('{name}：{reaction}',{name:r.my?t('我'):r.name||t('未知回應者'),reaction:reactionLabel(r,t,getLocale())});
    rows.append(li);added.push(li);
   }
   if(offset!==null)s.offsets.add(offset);
   const truncated=!!result.next&&(s.rows.size>=MAX_REACTORS||s.offsets.size>=19||s.offsets.has(result.next));
   s.offset=truncated?null:result.next;s.listStarted=true;
   loadMore.hidden=!s.offset;
   listStatus.textContent=t('已載入 {count} 筆表情回應',{count:s.rows.size})+(truncated?' · '+t('清單已達載入上限。'):'');
   if(next&&added.length){destination=added[0];destination.tabIndex=-1;}
   else if(next&&s.offset)destination=loadMore;
  }catch{if(valid(s)&&version===s.listVersion){listStatus.textContent=t('無法載入回應者清單。');if(next)destination=loadMore;}}
  finally{if(valid(s)&&version===s.listVersion){
   // If the user has moved into an emoji, Refresh, or Close, the list
   // response is announced through its live status instead of taking
   // their focus. render() preserves the new focus during replacement.
   s.listLoading=false;render(s);
   if(ownsTrigger&&document.activeElement===anchor&&usable(destination))destination.focus();
  }}
 }
 showList.addEventListener('click',()=>{if(active)void fetchList(active)});
 loadMore.addEventListener('click',()=>{if(active)void fetchList(active,true)});
 $('reactionRefresh').addEventListener('click',()=>{if(active){title.focus();void refresh(active)}});
 $('reactionClose').addEventListener('click',()=>{if(!active?.pending)dialog.close()});
 dialog.addEventListener('cancel',e=>{if(active?.pending)e.preventDefault()});
 dialog.addEventListener('close',()=>{
  // Close events are queued; do not clear a subsequently opened dialog.
  if(dialog.open)return;
  const s=active;if(!s)return;const restore=valid(s)&&!s.noRestore;
  active=null;s.controller?.abort();if(s.pending)setBusy(false);
  rows.replaceChildren();choices.replaceChildren();$('reactionMessage').textContent='';setStatus('');
  if(restore){if(s.opener?.isConnected&&!s.opener.disabled)s.opener.focus();else focusFallback();}
 });
 installActionNavigation(dialog);
 return {
  open(message,opener,summary){
   const a=getAdapter(),chat=getChat();
   if(!a?.getReactionDetails||!chat?.id||!reactionCanOpen(message,chat)||isBusy()||document.querySelector('dialog[open]'))return;
   const mid=message.id;
   if(getMessage(mid)!==message)return;
   const s={a,id:chat.id,gen:getGeneration(),mid,opener,summary,details:null,loading:false,pending:false,uncertain:false,listVersion:0};
   active=s;resetList(s);setStatus('');render(s);dialog.showModal();title.focus();void refresh(s);
  },
  close(){
   if(active){active.noRestore=true;active.controller?.abort();}
   if(dialog.open)dialog.close();
  },
  notify(mid,reactions){
   const s=active;if(!s||s.mid!==mid||!valid(s)||!s.details||s.pending||s.loading)return;
   // The list can become inaccessible while the dialog is open. Never
   // retain names after a server update revokes visibility.
   if(!reactions.canSeeList)resetList(s);
   s.details={...s.details,reactions,canList:!!(s.details?.canList&&reactions.canSeeList)};
   s.uncertain=true;setStatus('請重新載入表情回應。');render(s);
  },
  invalidate(){
   if(active&&!valid(active)){active.noRestore=true;active.controller?.abort();if(dialog.open)dialog.close();}
  }
 };
}
