import {pinScopes,validPinId} from './message-pin.mjs';
import {boundedReplyContext} from './chat-actions.mjs';
function timed(operation,ms=25000){
 let timer;return Promise.race([operation,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('PIN_TIMEOUT')),ms))]).finally(()=>clearTimeout(timer));
}
export function createPinUI({$,t,getAdapter,getChat,isBusy,setBusy,summary,onChanged,onJump,say,focusFallback,canJump=()=>true}){
 let change=null,list=null;
 const valid=s=>s&&getAdapter()===s.adapter&&getChat()?.id===s.chat.id;
 const restore=s=>{if(valid(s)){if(s.opener?.isConnected)s.opener.focus();else focusFallback()}};
 const makeButton=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);return b};
 const changeD=$('messagePinDialog'), listD=$('pinnedMessagesDialog');
 function changeScopeLabel(s,scope){
  const p=s.pinned,chat=s.chat;
  if(scope==='self')return p?'只為自己置頂':'只為自己取消置頂';
  if(chat.type==='user')return p?'為雙方置頂':'為雙方取消置頂';
  return p?'為所有人置頂（不通知）':'為所有人取消置頂';
 }
 function openChange(message,opener){
  const chat=getChat(),a=getAdapter(),scopes=pinScopes(message,chat);
  if(isBusy()||!a?.setMessagePinned||!scopes.length||changeD.open||document.querySelector('dialog[open]'))return;
  change={chat,adapter:a,message,opener,pinned:!message.pinned,pending:false};
  $('messagePinTitle').textContent=t(change.pinned?'置頂訊息':'取消置頂訊息');
  $('messagePinSummary').textContent=summary(message);
  $('messagePinStatus').textContent='';
  $('cancelMessagePin').disabled=false;
  $('messagePinChoices').replaceChildren(...scopes.map(scope=>makeButton(t(changeScopeLabel(change,scope)),()=>performPin(scope))));
  changeD.showModal();$('cancelMessagePin').focus();
 }
 async function performPin(scope){
  const s=change;if(!valid(s)||s.pending||isBusy())return;
  s.pending=true;setBusy(true);
  $('messagePinStatus').textContent=t('載入中…');$('messagePinStatus').focus();
  $('cancelMessagePin').disabled=true;
  for(const b of $('messagePinChoices').querySelectorAll('button'))b.disabled=true;
  try{
   const patch=await timed(s.adapter.setMessagePinned(s.chat.id,s.message,s.pinned,scope));
   if(!valid(s)||s!==change)return;
   if(patch?.id!==s.message.id||patch.pinned!==s.pinned)throw Error('PIN_UNCONFIRMED');
   onChanged(patch);s.pending=false;changeD.close();say(s.pinned?'訊息已置頂':'已取消訊息置頂');
  }catch{
   if(change===s){$('messagePinStatus').textContent=t('無法確認置頂操作，請重新整理。');$('cancelMessagePin').disabled=false;$('cancelMessagePin').focus();}
  }finally{s.pending=false;setBusy(false);$('cancelMessagePin').disabled=false;}
 }
 $('cancelMessagePin').addEventListener('click',()=>{if(!change?.pending)changeD.close()});
 changeD.addEventListener('cancel',e=>{if(change?.pending)e.preventDefault()});
 changeD.addEventListener('close',()=>{const s=change;change=null;restore(s);$('messagePinChoices').replaceChildren();$('messagePinSummary').textContent='';$('messagePinStatus').textContent='';});
 async function openList(opener){
  const chat=getChat(),a=getAdapter();if(!chat||!a?.pinnedMessages||isBusy()||listD.open||document.querySelector('dialog[open]'))return;
  const s={chat,adapter:a,opener,jumping:false,selected:false};list=s;
  $('pinnedResults').replaceChildren();$('pinnedStatus').textContent=t('正在載入置頂訊息…');
  $('closePinnedMessages').disabled=false;
  listD.showModal();$('closePinnedMessages').focus();
  try{
   const result=await timed(a.pinnedMessages(chat.id));if(!valid(s)||list!==s)return;
   const messages=result?.messages||[];
   for(const m of messages){const li=document.createElement('li');li.append(makeButton(t('前往置頂訊息 {text}',{text:summary(m)}),event=>jump(s,m,event.currentTarget)));$('pinnedResults').append(li);}
   $('pinnedStatus').textContent=t(messages.length?(result.more?'目前僅顯示最新 {count} 則置頂訊息。':'目前顯示 {count} 則置頂訊息。'):'沒有置頂訊息。',{count:messages.length});
  }catch{if(valid(s)&&list===s)$('pinnedStatus').textContent=t('無法載入置頂訊息。請重試。')}
 }
 async function jump(s,message,opener){
  if(!valid(s)||list!==s||s.jumping||isBusy()||!validPinId(message.id))return;
  s.jumping=true;setBusy(true);$('pinnedStatus').textContent=t('正在前往置頂訊息…');$('pinnedStatus').focus();
  $('closePinnedMessages').disabled=true;
  for(const b of $('pinnedResults').querySelectorAll('button'))b.disabled=true;
  try{
   const window=boundedReplyContext(await timed(s.adapter.replyContext(s.chat.id,message.id)),message.id);
   if(!valid(s)||list!==s)return;
   if(!window||!canJump(message.id))throw Error('PIN_NOT_FOUND');
   s.selected=true;s.jumping=false;listD.close();onJump(window,message.id);
  }catch{if(valid(s)&&list===s){$('pinnedStatus').textContent=t('無法前往置頂訊息，可能已被刪除或沒有存取權限。');for(const b of $('pinnedResults').querySelectorAll('button'))b.disabled=false;opener?.focus();}}
  finally{s.jumping=false;setBusy(false);$('closePinnedMessages').disabled=false;}
 }
 $('closePinnedMessages').addEventListener('click',()=>{if(!list?.jumping)listD.close()});
 listD.addEventListener('cancel',e=>{if(list?.jumping)e.preventDefault()});
 listD.addEventListener('close',()=>{const s=list;list=null;$('pinnedResults').replaceChildren();$('pinnedStatus').textContent='';if(!s?.selected)restore(s)});
 return {openChange,openList};
}
