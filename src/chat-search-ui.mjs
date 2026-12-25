import {installResultNavigation} from './list-keyboard.mjs';
import {searchRequest,searchPage} from './chat-search.mjs';
import {boundedReplyContext} from './chat-actions.mjs';

export function createChatSearchUI({$,t,getAdapter,getCurrent,isBusy,onJump,describe,canJump=()=>true}){
 const d=$('chatSearchDialog'),q=$('chatSearchQuery'),form=$('chatSearchForm'),submit=$('chatSearchSubmit'),
       results=$('chatSearchResults'),heading=$('chatSearchResultsTitle'),more=$('chatSearchMore'),status=$('chatSearchStatus'),error=$('chatSearchError');
 let state=null,serial=0;
 installResultNavigation({input:q,results:results,enabled:()=>!!state&&!state.pending&&d.open});
 const valid=s=>state===s&&d.open&&s.a===getAdapter()&&s.id===getCurrent();
 const note=(key,vars)=>{status.textContent=t(key,vars)};
 function clearResults(){
  heading.hidden=true;results.replaceChildren();more.hidden=true;more.disabled=true;
 }
 function setBusy(s,value){
  s.pending=value;form.setAttribute('aria-busy',String(value));results.setAttribute('aria-busy',String(value));
  // Keep the focused control operable for AT; guard its handler using pending.
  submit.setAttribute('aria-disabled',String(value));more.setAttribute('aria-disabled',String(value));
  for(const b of results.querySelectorAll('button'))b.setAttribute('aria-disabled',String(value));
 }
 function open(a,id,opener,name){
  if(!a?.searchMessages||!a.replyContext||!id||isBusy()||d.open||document.querySelector('dialog[open]'))return;
  state={a,id,opener,pending:false,query:'',next:0};
  serial++;q.value='';q.removeAttribute('aria-invalid');error.textContent='';status.textContent='';clearResults();
  $('chatSearchName').textContent=name;setBusy(state,false);
  d.showModal();q.focus();
 }
 function close({jump=false}={}){
  const s=state;state=null;serial++;d.close();
  clearResults();q.value='';status.textContent='';error.textContent='';$('chatSearchName').textContent='';
  if(!jump&&s?.opener?.isConnected)s.opener.focus();
 }
 function renderMatches(s,page){
  const first=document.createDocumentFragment();
  for(const m of page.matches){
   const li=document.createElement('li'),b=document.createElement('button');b.type='button';
   b.textContent=describe(m);b.dataset.messageId=String(m.id);b.addEventListener('click',()=>void jump(s,m,b));li.append(b);first.append(li);
  }
  results.replaceChildren(first);heading.hidden=false;s.next=page.next;more.hidden=!s.next;more.disabled=!s.next;
  note(page.matches.length?'本頁找到 {count} 則訊息。':'沒有找到訊息。',{count:page.matches.length});
 }
 async function run(s,query,before=0){
  if(!valid(s)||s.pending)return;
  error.textContent='';
  let request;try{request=searchRequest(query,before)}catch{
   q.setAttribute('aria-invalid','true');error.textContent=t('請輸入搜尋文字（最多 256 個字元）。');q.focus();return;
  }
  q.removeAttribute('aria-invalid');
  const token=++serial;setBusy(s,true);note('正在搜尋訊息…');
  let page;
  try{
   const response=await s.a.searchMessages(s.id,request.q,request.before);
   if(!valid(s)||token!==serial)return;
   // The adapter already validates same-peer rows and cursor. Also reject
   // malformed or non-progressing data before exposing anything to the UI.
   const checked=searchPage(response?.matches,{before:request.before});
   page={matches:checked.matches,next:checked.matches.length&&response.next===checked.matches.at(-1).id&&response.next>1?response.next:0};
   // If query changed while waiting, leave current form focus/value alone.
   if(q.value.trim()!==request.q){note('搜尋文字已變更，請重新搜尋。');return;}
   s.query=request.q;renderMatches(s,page);
  }catch{
   if(valid(s)&&token===serial){note('');error.textContent=t('無法搜尋訊息，請檢查 Telegram 連線後再試。');}
  }finally{
   if(valid(s)&&token===serial){setBusy(s,false);if(page&&q.value.trim()===request.q&&[q,submit,more,document.body].includes(document.activeElement)){if(page.matches.length||before) (results.querySelector('button')||heading).focus();}}
  }
 }
 async function jump(s,m,opener){
  if(!valid(s)||s.pending||isBusy())return;
  const token=++serial;setBusy(s,true);error.textContent='';note('正在載入搜尋結果…');
  try{
   const window=boundedReplyContext(await s.a.replyContext(s.id,m.id),m.id);
   if(!valid(s)||token!==serial)return;
   if(q.value.trim()!==s.query){note('搜尋文字已變更，請重新搜尋。');return;}
   if(!window||isBusy()||!canJump(m.id))throw Error('MESSAGE_NOT_AVAILABLE');
   close({jump:true});onJump(window,m.id);return;
  }catch{
   if(valid(s)&&token===serial){note('');error.textContent=t('無法讀取搜尋結果，可能已刪除或無存取權限。');if(document.activeElement===document.body)opener?.focus();}
  }finally{if(valid(s)&&token===serial)setBusy(s,false);}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(state)void run(state,q.value)});
 q.addEventListener('input',()=>{q.removeAttribute('aria-invalid');error.textContent='';if(!state)return;if(q.value.trim()!==state.query){state.next=0;clearResults();if(!state.pending)status.textContent='';}});
 more.addEventListener('click',()=>{if(state?.next&&q.value.trim()===state.query)void run(state,state.query,state.next)});
 $('chatSearchClose').addEventListener('click',()=>close());
 d.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();close();}});
 d.addEventListener('cancel',e=>{e.preventDefault();close()});
 d.addEventListener('close',()=>{if(!d.open&&state){const s=state;state=null;serial++;clearResults();q.value='';status.textContent='';error.textContent='';$('chatSearchName').textContent='';if(s.opener?.isConnected)s.opener.focus();}});
 return {open,close};
}
