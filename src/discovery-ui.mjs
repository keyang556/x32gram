import {installResultNavigation} from './list-keyboard.mjs';
import {DISCOVERY_LIMIT,DISCOVERY_PAGE_LIMIT,discoveryQuery,validGlobalCursor} from './discovery.mjs';
import {sponsorViewWatch} from './sponsor-view.mjs';
import {sponsorInfo} from './sponsor-ui.mjs';
import {boundedReplyContext} from './chat-actions.mjs';

export function createDiscoveryUI({$,t,getAdapter,getCurrent,isBusy,describePeer,describeMessage,canDownload,onOpen,onDownload,sponsorReport,canOpen=()=>true,canJump=()=>true}){
 const d=$('discoveryDialog'),title=$('discoveryTitle'),hint=$('discoveryHint'),form=$('discoveryForm'),query=$('discoveryQuery'),
 qWrap=$('discoveryQueryWrap'),kWrap=$('discoveryKindWrap'),kind=$('discoveryKind'),submit=$('discoverySubmit'),contactBtn=$('discoveryContacts'),
 results=$('discoveryResults'),heading=$('discoveryResultsTitle'),more=$('discoveryMore'),status=$('discoveryStatus'),error=$('discoveryError');
 let state=null,serial=0,sponsorObserver=null;
 installResultNavigation({input:query,results:results,selector:'li > button:first-of-type',enabled:()=>!!state&&!state.pending&&d.open});
 const valid=s=>!!s&&state===s&&d.open&&s.a===getAdapter()&&(s.mode!=='shared'||s.id===getCurrent());
 const note=(key,vars)=>{status.textContent=t(key,vars)};
 const problem=key=>{error.textContent=t(key)};
 function clearResults(){sponsorObserver?.disconnect();heading.hidden=true;results.replaceChildren();more.hidden=true;more.disabled=true}
 function setBusy(s,v){
  s.pending=v;form.setAttribute('aria-busy',String(v));results.setAttribute('aria-busy',String(v));
  for(const b of [submit,more,contactBtn,...results.querySelectorAll('button')])b.setAttribute('aria-disabled',String(v));
 }
 function open(mode,opener,name=''){
  const a=getAdapter(),id=getCurrent();
  if(!a||isBusy()||document.querySelector('dialog[open]')||(mode==='shared'&&(!id||!a.sharedMessages))||(mode==='global'&&!a.globalSearch)||(mode==='peers'&&(!a.findPeers||!a.contacts)))return;
  state={a,id,mode,opener,pending:false,query:'',kind:'',next:null,contacts:false,pages:0};
  serial++;query.value='';query.removeAttribute('aria-invalid');error.textContent='';status.textContent='';clearResults();
  title.textContent=t(mode==='shared'?'共享媒體、檔案及連結':mode==='peers'?'開始新聊天':'全域搜尋');
  hint.textContent=t(mode==='shared'?'瀏覽 {name} 的共享內容，選擇結果可前往原始訊息。':mode==='peers'?'搜尋 Telegram 使用者名稱或名稱，或瀏覽您的聯絡人。不會自動新增聯絡人或加入群組。':'搜尋 Telegram 聊天中的訊息及媒體。',{name});
  qWrap.hidden=mode==='shared';kWrap.hidden=mode==='peers';contactBtn.hidden=mode!=='peers';
  kind.options[0].hidden=mode==='shared';kind.value=mode==='shared'?'files':'all';
  submit.textContent=t(mode==='shared'?'顯示共享內容':'搜尋');setBusy(state,false);
  d.showModal();(mode==='shared'?kind:query).focus();
  if(mode==='shared')void run(state,{kind:kind.value});
 }
 function close({jump=false}={}){
  const s=state;state=null;serial++;d.close();clearResults();query.value='';status.textContent='';error.textContent='';hint.textContent='';
  if(!jump&&s?.opener?.isConnected)s.opener.focus();
 }
 const actionButton=(label,click)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',click);return b};
 function render(s,response){
  sponsorObserver?.disconnect();sponsorObserver=sponsorViewWatch(ad=>s.a.viewSponsor(ad).catch(()=>{}));
  const fragment=document.createDocumentFragment(),rows=s.mode==='peers'||s.contacts?response.rows:response.matches;
  for(const result of Array.from(rows||[]).slice(0,DISCOVERY_LIMIT)){
   const row=s.mode==='shared'?{dialog:null,message:result}:s.mode==='peers'||s.contacts?{dialog:result,message:null}:result;
   const peer=row.dialog,m=row.message;
   // Only the adapter's wrapped peer and message identities can be selected.
   if(s.mode==='shared'&&(!Number.isInteger(m?.id)||m.id<=0))continue;
   if(s.mode!=='shared'&&(typeof peer?.id!=='string'||!peer.id||m&&(!Number.isInteger(m.id)||m.id<=0)))continue;
   const li=document.createElement('li'),ad=!m&&peer.sponsored;
   const label=ad?t('贊助結果：{name}',{name:describePeer(peer)}):m?(peer?[describePeer(peer),describeMessage(m,peer)].filter(Boolean).join(' · '):describeMessage(m,null)):describePeer(peer);
   const b=actionButton(label,()=>void activate(s,row));li.append(b);
   if(ad){
    const [start,end]=sponsorObserver.marks(ad);li.dataset.sponsored='';b.before(start);
    li.append(end,...sponsorInfo(t,ad),sponsorReport.button(ad));
   }
   if(s.mode==='shared'&&m&&canDownload(m)){
    const dl=actionButton(t('下載 {filename}',{filename:m.file.name}),()=>{
     if(!valid(s)||s.pending||isBusy()||!canJump(s.id,m.id))return;
     // Close the modal before invoking download so transfer progress/cancel
     // remain accessible and the browser picker retains the activation.
     close();onDownload(m);
    });li.append(dl);
   }
   fragment.append(li);
  }
  results.replaceChildren(fragment);heading.hidden=false;const count=results.children.length;
  s.next=response.next??null;
  if(s.mode==='global'&&!validGlobalCursor(s.next))s.next=null;
  if(s.mode!=='global'&&(!Number.isInteger(s.next)||s.next<=0))s.next=null;
  const capped=s.pages>=DISCOVERY_PAGE_LIMIT;
  more.hidden=!s.next||capped;more.disabled=more.hidden;
  note(capped&&s.next||response.limited?'顯示 {count} 個結果；請縮小搜尋範圍以查看更多。':count?'顯示 {count} 個結果。':'沒有符合的結果。',{count});
 }
 async function run(s,{query:raw='',kind:category='all',before=null,contacts=false}={}){
  if(!valid(s)||s.pending||isBusy())return;
  let q='';try{if(s.mode!=='shared'&&!contacts)q=discoveryQuery(raw)}catch{query.setAttribute('aria-invalid','true');problem('請輸入搜尋文字（最多 256 個字元）。');query.focus();return;}
  query.removeAttribute('aria-invalid');error.textContent='';
  const token=++serial;s.invalidated=false;setBusy(s,true);note('正在載入搜尋結果…');
  const originalFocus=document.activeElement,morePage=!!before;
  if(!morePage){s.pages=0;clearResults();}
  let response;
  try{
   if(s.mode==='shared')response=await s.a.sharedMessages(s.id,category,before||0);
   else if(s.mode==='peers'&&contacts)response=await s.a.contacts(before||0);
   else if(s.mode==='peers')response=await s.a.findPeers(q);
   else response=await s.a.globalSearch(q,category,before);
   if(!valid(s)||token!==serial)return;
   if(s.invalidated||s.mode!=='shared'&&!contacts&&query.value.trim()!==q||s.mode!=='peers'&&kind.value!==category){note('搜尋文字已變更，請重新搜尋。');return;}
   s.query=q;s.kind=category;s.contacts=contacts;s.pages++;render(s,response);
   if([originalFocus,document.body].includes(document.activeElement)&&[query,submit,more,contactBtn].includes(originalFocus)){
    (results.querySelector('button')||heading).focus();
   }
  }catch{if(valid(s)&&token===serial){status.textContent='';problem('無法搜尋訊息，請檢查 Telegram 連線後再試。');if(!morePage)clearResults();}}
  finally{if(valid(s)&&token===serial)setBusy(s,false);}
 }
 async function activate(s,{dialog:peer,message:m}){
  if(!valid(s)||s.pending||isBusy())return;
  const id=s.mode==='shared'?s.id:peer?.id;if(!id||!canOpen(id)){problem('請先傳送或移除目前選取的附件，再切換聊天室。');return}
  if(!m){
   const {sponsored,...details}=peer;if(sponsored)s.a.clickSponsor(sponsored).catch(()=>{});
   close({jump:true});onOpen(id,details,null,null);return;
  }
  if(!canJump(id,m.id))return;
  const token=++serial;s.invalidated=false;setBusy(s,true);error.textContent='';note('正在載入搜尋結果…');
  try{
   const window=boundedReplyContext(await s.a.replyContext(id,m.id),m.id);
   if(!valid(s)||token!==serial)return;
   if(s.invalidated||!window||isBusy()||!canOpen(id)||!canJump(id,m.id))throw Error('DISCOVERY_MESSAGE_UNAVAILABLE');
   close({jump:true});onOpen(id,peer,window,m.id);
  }catch{if(valid(s)&&token===serial){status.textContent='';problem('無法讀取搜尋結果，可能已刪除或無存取權限。');}}
  finally{if(valid(s)&&token===serial)setBusy(s,false);}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(state)void run(state,{query:query.value,kind:kind.value})});
 contactBtn.addEventListener('click',()=>{if(state?.mode==='peers')void run(state,{contacts:true})});
 more.addEventListener('click',()=>{const s=state;if(s?.next&&s.pages<DISCOVERY_PAGE_LIMIT)void run(s,{query:s.query,kind:s.kind,before:s.next,contacts:s.contacts})});
 function changed(){
  if(!state)return;state.invalidated=true;state.next=null;state.query='';state.contacts=false;clearResults();status.textContent='';error.textContent='';query.removeAttribute('aria-invalid');if(!state.pending)setBusy(state,false);
 }
 query.addEventListener('input',changed);kind.addEventListener('change',changed);
 $('discoveryClose').addEventListener('click',()=>close());
 d.addEventListener('cancel',e=>{e.preventDefault();close()});
 d.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();close()}});
 d.addEventListener('close',()=>{if(!d.open&&state){const s=state;state=null;serial++;clearResults();query.value='';status.textContent='';error.textContent='';hint.textContent='';if(s.opener?.isConnected)s.opener.focus()}});
 function removeSponsored(){
  const rows=results.querySelectorAll('[data-sponsored]');if(!rows.length)return;
  const focused=[...rows].some(li=>li.contains(document.activeElement));
  for(const li of rows)li.remove();
  if(focused)heading.focus();
  note('顯示 {count} 個結果。',{count:results.children.length});
 }
 return {open,close,removeSponsored};
}
