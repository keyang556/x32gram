import {installSelectNavigation} from './list-keyboard.mjs';
import {BATCH_LIMIT,batchRows,batchCanForward,batchDownloadable,batchDeleteScopes,validateBatchRows,unchangedBatchMedia,buildBatchArchive,executeBatchDelete,boundedBatchRequest} from './batch-actions.mjs';
import {uniqueDialogs} from './chat-folders.mjs';

export function createBatchUI({$,t,getAdapter,getChat,getHistory,getSelected,isBusy,setBusy,summary,dialogName,onForward,onDelete,focusFallback}){
 const dialog=$('batchDialog'),items=$('batchItems'),status=$('batchStatus'),choices=$('batchChoices'),confirmation=$('batchConfirmation'),dest=$('batchDestination'),search=$('batchDestinationSearch'),downloadLink=$('batchArchive');
 const close=$('batchClose'),cancelTransfer=$('batchCancelTransfer'),download=$('batchDownload'),forward=$('batchForward'),del=$('batchDelete'),clear=$('batchClear'),back=$('batchBack'),local=$('batchDeleteLocal'),everyone=$('batchDeleteEveryone'),send=$('batchForwardSend'),selectionPanel=$('batchSelectionPanel'),forwardPanel=$('batchForwardPanel'),deletePanel=$('batchDeletePanel');
 let state=null;
 const text=(key,vars)=>{status.textContent=t(key,vars)};
 const valid=s=>!!s&&state===s&&dialog.open&&s.adapter===getAdapter()&&s.id===getChat()?.id;
 const selected=s=>s.rows.filter(m=>s.ids.has(m.id));
 function focusStatus(){status.focus()}
 function resetArchive(s){
  if(s?.archive)URL.revokeObjectURL(s.archive);
  if(s)s.archive=null;downloadLink.hidden=true;downloadLink.removeAttribute('href');
 }
 function controls(){
  const s=state;if(!s)return;
  const rows=selected(s),locked=s.running||s.done;
  for(const input of items.querySelectorAll('input'))input.disabled=locked||(!input.checked&&rows.length>=BATCH_LIMIT);
  $('batchCount').textContent=t('已選取 {count} 則訊息，最多 20 則',{count:rows.length});
  clear.disabled=locked||!rows.length;
  download.disabled=locked||!batchDownloadable(rows,s.chat);
  forward.disabled=locked||!s.adapter.forwardBatch||!batchCanForward(rows,s.chat);
  del.disabled=locked||!batchDeleteScopes(rows,m=>s.adapter.deleteOptions?.(s.id,m)||[]).length;
  send.disabled=locked||!dest.value;
  dest.disabled=search.disabled=locked;
  back.disabled=locked;local.disabled=everyone.disabled=locked;
  close.disabled=s.running;cancelTransfer.hidden=!s.controller;cancelTransfer.disabled=!!s.controller?.signal.aborted;
 }
 function showPanel(panel,s){
  s.panel=panel;selectionPanel.hidden=panel!=='selection';forwardPanel.hidden=panel!=='forward';deletePanel.hidden=panel!=='delete';choices.hidden=panel==='selection';
  confirmation.hidden=panel==='selection';controls();
 }
 function renderDestinations(s){
  const previous=dest.value,needle=search.value.trim().toLocaleLowerCase();dest.replaceChildren();
  for(const d of s.destinations.filter(d=>!needle||[dialogName(d),d.username].some(x=>String(x||'').toLocaleLowerCase().includes(needle)))){
   const option=document.createElement('option');option.value=d.id;option.textContent=dialogName(d)+(d.username?' (@'+d.username+')':'');dest.append(option);
  }
  dest.selectedIndex=-1;if([...dest.options].some(o=>o.value===previous))dest.value=previous;
  controls();
 }
 function open(opener){
  const chat=getChat(),adapter=getAdapter();
  if(!chat||!adapter?.batchMessages||isBusy()||document.querySelector('dialog[open]'))return;
  const focused=Number(getSelected()),rows=batchRows(getHistory(),focused);
  if(!rows.length)return;
  const s=state={adapter,id:chat.id,chat,opener,rows,ids:new Set(rows.some(m=>m.id===focused)?[focused]:[]),panel:'selection',running:false,done:false,controller:null,archive:null,destinations:[]};
  items.replaceChildren();dest.replaceChildren();search.value='';resetArchive(s);
  for(const m of rows){
   const li=document.createElement('li'),label=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.value=String(m.id);input.checked=s.ids.has(m.id);
   const content=document.createElement('span');content.textContent=summary(m);
   label.append(input,' ',content);li.append(label);items.append(li);
   input.addEventListener('change',()=>{
    if(!valid(s)||s.running||s.done)return;
    if(input.checked){if(s.ids.size>=BATCH_LIMIT){input.checked=false;return;}s.ids.add(m.id)}else s.ids.delete(m.id);
    resetArchive(s);controls();
   });
  }
  showPanel('selection',s);text('目前列出 {count} 則訊息',{count:rows.length});dialog.showModal();
  (items.querySelector('input:checked')||items.querySelector('input')||close).focus();
 }
 async function verify(s){
  const originals=selected(s);if(!valid(s)||!originals.length)throw Error('BATCH_NOT_AVAILABLE');
  // The modal snapshot is fixed. The live cache must still contain the same
  // selected IDs, and the server must confirm all those messages.
  const live=new Map(getHistory().map(m=>[m.id,m]));
  if(originals.some(m=>!live.has(m.id)))throw Error('BATCH_NOT_AVAILABLE');
  const ids=originals.map(m=>m.id),fresh=validateBatchRows(ids,await boundedBatchRequest(()=>s.adapter.batchMessages(s.id,ids)));
  if(!valid(s))throw Error('BATCH_NOT_AVAILABLE');
  return {originals:validateBatchRows(ids,originals),fresh};
 }
 function start(s){s.running=true;setBusy(true);text('正在確認選取的訊息…');focusStatus();controls();}
 function finish(s){s.running=false;s.controller=null;setBusy(false);if(valid(s))controls();}
 function finishResult(s){s.done=true;choices.hidden=true;selectionPanel.hidden=true;confirmation.hidden=true;focusStatus();}
 clear.addEventListener('click',()=>{const s=state;if(!valid(s)||s.running||s.done)return;s.ids.clear();for(const input of items.querySelectorAll('input'))input.checked=false;resetArchive(s);controls();items.querySelector('input')?.focus()});
 download.addEventListener('click',async()=>{
  const s=state;if(!valid(s)||s.running||s.done||!batchDownloadable(selected(s),s.chat))return;
  resetArchive(s);s.controller=new AbortController();start(s);
  try{
   const {fresh,originals}=await verify(s);
   if(!unchangedBatchMedia(originals,fresh)||!batchDownloadable(fresh,s.chat))throw Error('BATCH_MEDIA_CHANGED');
   const blob=await buildBatchArchive(fresh,s.chat,(m,p,options)=>boundedBatchRequest(()=>s.adapter.download(m,p,options),90000),{signal:s.controller.signal,onProgress:p=>{const percent=Math.min(100,Math.floor(p*10)*10);if(percent!==s.percent){s.percent=percent;text('檔案準備進度 {percent}%',{percent})}}});
   if(!valid(s)||s.controller.signal.aborted)return;
   s.archive=URL.createObjectURL(blob);downloadLink.href=s.archive;downloadLink.download='x32gram-selected-files.zip';downloadLink.hidden=false;
   text('已準備 {count} 個附件，請在瀏覽器中儲存 ZIP 檔。',{count:fresh.length});downloadLink.focus();
  }catch{if(valid(s)){const canceled=s.controller?.signal.aborted;s.controller?.abort();text(canceled?'下載已取消':'無法準備完整的附件。沒有建立部分 ZIP 檔。');focusStatus();}}
  finally{finish(s)}
 });
 cancelTransfer.addEventListener('click',()=>{state?.controller?.abort();cancelTransfer.disabled=true;focusStatus()});
 forward.addEventListener('click',async()=>{
  const s=state;if(!valid(s)||s.running||s.done||!batchCanForward(selected(s),s.chat))return;
  resetArchive(s);showPanel('forward',s);s.running=true;controls();text('載入中…');focusStatus();
  $('batchConfirmDescription').textContent=t('從目前聊天轉傳 {count} 則訊息',{count:s.ids.size});
  try{
   const results=await boundedBatchRequest(()=>Promise.all([s.adapter.dialogs(100,0),s.adapter.dialogs(100,1),s.adapter.savedDialog?.()]));
   if(!valid(s))return;
   s.destinations=uniqueDialogs([...results[0],...results[1],...(results[2]?[results[2]]:[])]).filter(d=>d.canPost!==false);
   text('顯示 {count} 個聊天',{count:s.destinations.length});
  }catch{if(valid(s))text('無法載入轉傳目的地。')}
  finally{s.running=false;if(valid(s)){renderDestinations(s);search.focus();}}
 });
 installSelectNavigation({input:search,select:dest,enabled:()=>valid(state)&&!state.running&&!state.done});
 search.addEventListener('input',()=>{if(valid(state)&&!state.running)renderDestinations(state)});
 dest.addEventListener('change',controls);
 send.addEventListener('click',async()=>{
  const s=state,target=s?.destinations.find(d=>d.id===dest.value);
  if(!valid(s)||s.running||s.done||!target||!batchCanForward(selected(s),s.chat))return;
  start(s);
  try{
   const {fresh}=await verify(s);
   if(!batchCanForward(fresh,s.chat))throw Error('BATCH_FORWARD_NOT_ALLOWED');
   const result=await boundedBatchRequest(()=>s.adapter.forwardBatch(s.id,fresh.map(m=>m.id),target.id),60000);
   if(!valid(s))return;
   const count=result.messages?.length||0;
   onForward(target,result.messages||[]);
   text('確認已轉傳 {confirmed} / {total} 則訊息。',{confirmed:count,total:fresh.length});
   if(count!==fresh.length)status.append(' '+t('無法確認全部轉傳，請先檢查目的地，避免重複傳送。'));
  }catch{if(valid(s))text('無法確認全部轉傳，請先檢查目的地，避免重複傳送。')}
  finally{finish(s);if(valid(s))finishResult(s)}
 });
 del.addEventListener('click',()=>{
  const s=state;if(!valid(s)||s.running||s.done)return;
  const scopes=batchDeleteScopes(selected(s),m=>s.adapter.deleteOptions?.(s.id,m)||[]);
  if(!scopes.length)return;
  resetArchive(s);showPanel('delete',s);local.hidden=!scopes.includes('local');everyone.hidden=!scopes.includes('everyone');
  $('batchConfirmDescription').textContent=t('確認刪除 {count} 則訊息。刪除無法復原。',{count:s.ids.size});
  back.focus();
 });
 async function runDelete(scope){
  const s=state;if(!valid(s)||s.running||s.done||!batchDeleteScopes(selected(s),m=>s.adapter.deleteOptions?.(s.id,m)||[]).includes(scope))return;
  start(s);
  try{
   const {fresh}=await verify(s);
   if(!batchDeleteScopes(fresh,m=>s.adapter.deleteOptions?.(s.id,m)||[]).includes(scope))throw Error('BATCH_DELETE_NOT_ALLOWED');
   const result=await executeBatchDelete(fresh,m=>s.adapter.remove(s.id,m,scope),{stillValid:()=>valid(s),onConfirmed:id=>{if(valid(s))onDelete(s.id,[id])}});
   if(!valid(s))return;
   text('確認已刪除 {confirmed} / {total} 則訊息。',{confirmed:result.confirmed.length,total:result.total});
   if(result.confirmed.length!==result.total)status.append(' '+t('未確認其餘訊息是否刪除，請先重新整理再檢查。'));
  }catch{if(valid(s))text('未確認其餘訊息是否刪除，請先重新整理再檢查。')}
  finally{finish(s);if(valid(s))finishResult(s)}
 }
 local.addEventListener('click',()=>runDelete('local'));everyone.addEventListener('click',()=>runDelete('everyone'));
 back.addEventListener('click',()=>{const s=state;if(!valid(s)||s.running||s.done)return;showPanel('selection',s);items.querySelector('input:checked')?.focus()});
 close.addEventListener('click',()=>{if(!state?.running)dialog.close()});
 dialog.addEventListener('cancel',e=>{if(state?.running)e.preventDefault()});
 dialog.addEventListener('close',()=>{const s=state;resetArchive(s);state=null;items.replaceChildren();dest.replaceChildren();if(s?.opener?.isConnected)s.opener.focus();else focusFallback()});
 return {open};
}
