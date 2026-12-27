import {forumTopicLabel} from './forum-topics.mjs';
import {installResultNavigation,listNavigationKey,listTarget} from './list-keyboard.mjs';
import {messageSummary} from './message-summary.mjs';
// Stand-alone, read-only forum browser: no operation reuses the ordinary
// chat composer or its draft, search result, edit ID or reply target.
export function createForumUI({$,t,getAdapter,onSnapshot=()=>{},isBusy=()=>false}){
 const d=$('forumDialog'),query=$('forumQuery'),form=$('forumForm'),topics=$('forumTopics'),history=$('forumHistory'),
       status=$('forumStatus'),more=$('forumMore'),older=$('forumOlder'),back=$('forumBack'),title=$('forumTopicTitle');
 const picker=$('forumPicker'),reader=$('forumReader');
 let state=null;
 const valid=s=>state===s&&d.open&&s.a===getAdapter();
 const announce=(key,vars)=>{status.textContent=t(key,vars)};
 const controls=(s,pending)=>{s.pending=pending;d.setAttribute('aria-busy',String(pending));
  for(const el of [form.querySelector('button[type=submit]'),more,older,...topics.querySelectorAll('button')])
   el.setAttribute('aria-disabled',String(pending));};
 installResultNavigation({input:query,results:topics,enabled:()=>!!state&&!state.pending&&!picker.hidden&&d.open});
 function clearReader(){history.replaceChildren();title.textContent='';reader.hidden=true;picker.hidden=false;}
 function close(){const s=state;state=null;if(d.open)d.close();query.value='';clearReader();topics.replaceChildren();status.textContent='';
  if(s?.opener?.isConnected)s.opener.focus();}
 async function load(s,cursor=null){
  if(!valid(s)||s.pending)return;
  controls(s,true);announce('正在載入主題…');const q=query.value.trim();
  try{
   const page=await s.a.forumTopics(s.id,{query:q,cursor});
   if(!valid(s))return;
   if(q!==query.value.trim()){announce('搜尋文字已變更，請重新搜尋。');return;}
   s.cursor=page.next;s.query=q;s.topics=page.topics;topics.replaceChildren();
   for(const item of page.topics){
    const li=document.createElement('li'),button=document.createElement('button');button.type='button';button.textContent=forumTopicLabel(item,t);
    button.dataset.topicId=String(item.id);button.addEventListener('click',()=>void showTopic(s,item,button));li.append(button);topics.append(li);
   }
   more.hidden=!s.cursor;
   announce(page.complete?'已載入全部 {count} 個主題。':'本頁載入 {count} 個主題；未讀數只代表已載入主題。',{count:page.topics.length});
   if(page.limited)status.append(' '+t('其他主題可能尚未載入。'));
   if(topics.firstElementChild&&[query,more,form.querySelector('button[type=submit]'),document.body].includes(document.activeElement))topics.querySelector('button')?.focus();
   else if(!topics.firstElementChild&&document.activeElement===document.body)query.focus();
  }catch{if(valid(s))announce('無法載入主題，請重新搜尋。');}
  finally{if(valid(s))controls(s,false);}
 }
 async function mark(s,m){
  if(!valid(s)||reader.hidden||document.visibilityState==='hidden'||m.id<=(s.topic?.readInboxMaxId||0)||m.out)return;
  const topic=s.topic,id=topic.id;
  if(s.reading){if(!s.queuedRead||s.queuedRead.topic!==id||s.queuedRead.message.id<m.id)s.queuedRead={topic:id,message:m};return;} s.reading=true;
  try{
   const result=await s.a.markForumRead(s.id,id,m.id);
   if(!valid(s))return;
   if(result?.dialog)onSnapshot(result.dialog);
   if(s.topic?.id===id&&result?.topic){s.topic=result.topic;updateTopicLabel(s);}
  }catch{if(valid(s)&&s.topic?.id===id)announce('無法確認此主題的已讀狀態。');}
  finally{if(valid(s)){s.reading=false;const queued=s.queuedRead;s.queuedRead=null;
   if(!reader.hidden&&queued?.topic===s.topic?.id)void mark(s,queued.message);
  }}
 }
 function updateTopicLabel(s){title.textContent=forumTopicLabel(s.topic,t);}
 async function showTopic(s,item,opener,before=0){
  if(!valid(s)||s.pending||!s.a.forumMessages)return;
  controls(s,true);announce('正在載入主題訊息…');
  try{
   const result=await s.a.forumMessages(s.id,item.id,before);
   if(!valid(s)||result?.topic?.id!==item.id)return;
   s.topic=result.topic;s.openerTopic=opener;s.nextMessage=result.next;s.messages=result.messages;
   picker.hidden=true;reader.hidden=false;updateTopicLabel(s);history.replaceChildren();older.hidden=!s.nextMessage;
   result.messages.forEach((message,index)=>{
    const li=document.createElement('li'),heading=document.createElement('h4');
    heading.textContent=messageSummary(message,{type:'group'},result.messages);heading.tabIndex=index===0?0:-1;
    heading.addEventListener('focus',()=>{for(const h of history.querySelectorAll('h4'))h.tabIndex=h===heading?0:-1;void mark(s,message)});
    li.append(heading);history.append(li);
   });
   announce('已載入 {count} 則主題訊息。',{count:result.messages.length});
   // Heading focus gives context; the user deliberately Tab/arrow moves
   // into a message to acknowledge it, as in the existing chat.
   if(document.activeElement===opener||document.activeElement===older||document.activeElement===document.body)title.focus();
  }catch{if(valid(s))announce('無法讀取此主題，可能已刪除或沒有存取權限。');}
  finally{if(valid(s))controls(s,false);}
 }
 history.addEventListener('keydown',e=>{
  if(!state||state.pending)return;
  const key=listNavigationKey(e),items=[...history.querySelectorAll('h4')],idx=items.indexOf(e.target);
  if(!key||idx<0)return;
  const target=listTarget(key,idx,items.length);if(target<0)return;
  e.preventDefault();items[target].focus();items[target].scrollIntoView({block:'nearest'});
 });
 form.addEventListener('submit',e=>{e.preventDefault();if(state)void load(state)});
 more.addEventListener('click',()=>{if(state?.cursor&&state.query===query.value.trim())void load(state,state.cursor);else if(state)announce('搜尋文字已變更，請重新搜尋。')});
 older.addEventListener('click',()=>{if(state?.nextMessage)void showTopic(state,state.topic,state.openerTopic,state.nextMessage)});
 back.addEventListener('click',()=>{
  if(!state||state.pending)return;const opener=state.openerTopic;state.topic=null;clearReader();
  announce('返回主題清單');if(opener?.isConnected)opener.focus();else query.focus();
  // Re-query after reading so that list counts never use guessed deltas.
  void load(state);
 });
 $('forumClose').addEventListener('click',()=>close());
 d.addEventListener('cancel',e=>{e.preventDefault();close()});
 d.addEventListener('close',()=>{if(state)close()});
 return {open(a,id,opener,name){
  if(!a?.forumTopics||!a?.forumMessages||!id||d.open||document.querySelector('dialog[open]')||isBusy())return;
  state={a,id,opener,cursor:null,query:'',pending:false};clearReader();topics.replaceChildren();query.value='';more.hidden=true;
  $('forumName').textContent=name;status.textContent='';d.showModal();query.focus();void load(state);
 },close};
}
