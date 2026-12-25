import {exportOptions,exportFilename} from './chat-export.mjs';
import {BUFFER_EXPORT_CHOICES,STREAM_EXPORT_CHOICES,FILE_EXPORT_CHOICES,supportsExportStream} from './export-limits.mjs';
export function createChatExportUI({$,t,getLocale,getDefaults=()=>({buffer:32,stream:512}),getAdapter,getCurrent,isBusy,setBusy,confirm,onError,onSaved=()=>{}}){
 const dialog=$('chatExportDialog'),form=$('chatExportForm'),status=$('chatExportStatus'),error=$('chatExportError'),ready=$('chatExportReady'),progress=$('chatExportProgress'),close=$('chatExportClose');
 let state=null,lastProgressAt=-Infinity;
 const streamSupported=supportsExportStream();
 const note=(key,vars)=>{status.textContent=t(key,vars)};
 const problem=key=>{error.textContent=t(key)};
 function lock(value){
  $('chatExportOptions').disabled=value;$('chatExportStart').disabled=value;
  $('chatExportDownload').disabled=value;$('chatExportSave').disabled=value;
  progress.hidden=!value;
  close.textContent=t(value?'取消匯出':'關閉');
  if(value)close.focus();
 }
 const labels=()=>({title:t('匯出聊天紀錄'),partial:t('部分匯出：請縮小日期範圍後再匯出。'),info:t('匯出只包含符合條件的訊息與可取得的所選附件。'),own:t('僅包含自己的訊息。'),message:t('訊息'),notSaved:t('附件未包含'),reply:t('回覆'),forward:t('轉傳自'),service:t('服務訊息'),skipped:t('已略過受保護訊息 {protected} 則，無法包含的所選附件 {media} 個。')});
 function currentOptions(){return {mediaMiB:Number($('chatExportTotal').value),format:$('chatExportFormat').value,from:$('chatExportFrom').value,to:$('chatExportTo').value,ownOnly:$('chatExportOwn').checked,media:[...form.querySelectorAll('[name="exportMedia"]:checked')].map(el=>el.value),fileMiB:Number($('chatExportSize').value),locale:getLocale()}}
 function showChoices(select,values,selected){
  select.replaceChildren();for(const value of values){const o=document.createElement('option');o.value=String(value);o.textContent=value>=1024?String(value/1024)+' GiB':value+' MiB';select.append(o);}
  select.value=values.includes(Number(selected))?String(selected):String(values.at(-1));
 }
 function updateFileLimit(preferred=8){
  const cap=Number($('chatExportTotal').value);
  const values=FILE_EXPORT_CHOICES.filter(v=>v<=cap);
  showChoices($('chatExportSize'),values,Math.min(preferred,cap));
 }
 function updateMode(){
  const stream=$('chatExportMode').value==='stream',defaults=getDefaults(),values=stream?STREAM_EXPORT_CHOICES:BUFFER_EXPORT_CHOICES;
  showChoices($('chatExportTotal'),values,stream?defaults.stream:defaults.buffer);
  $('chatExportModeHint').textContent=t(stream?'直接寫入所選本機檔案，不會將所有附件放入記憶體。部分匯出會在完成狀態及內容中標示；中途失敗將取消儲存。':streamSupported?'一般下載或我的收藏使用記憶體緩衝。請依裝置記憶體選擇上限。':'此瀏覽器不支援直接串流儲存。一般下載或我的收藏使用記憶體緩衝。');
  updateFileLimit();
 }
 $('chatExportMode').addEventListener('change',updateMode);
 $('chatExportTotal').addEventListener('change',()=>updateFileLimit(Number($('chatExportSize').value)));
 function open(a,id,opener){
  if(isBusy()||state||a!==getAdapter()||id!==getCurrent())return;
  const info=a.exportChatInfo?.(id);
  if(!info||info.restricted){onError('此聊天室不允許匯出。');return;}
  state={a,id,info,opener,controller:null,artifact:null,phase:'options'};
  form.reset();$('chatExportMode').options[0].disabled=!streamSupported;$('chatExportMode').value=streamSupported?'stream':'buffer';updateMode();$('chatExportDownload').hidden=false;$('chatExportSave').hidden=false;for(const id of ['chatExportFrom','chatExportTo'])$(id).removeAttribute('aria-invalid');form.hidden=false;ready.hidden=true;status.textContent='';error.textContent='';lock(false);
  $('chatExportChat').textContent=info.name;$('chatExportOwn').checked=info.public;$('chatExportOwn').disabled=info.public;$('chatExportPublicHint').hidden=!info.public;
  dialog.showModal();$('chatExportMode').focus();
 }
 for(const id of ['chatExportFrom','chatExportTo'])$(id).addEventListener('input',()=>{for(const field of ['chatExportFrom','chatExportTo'])$(field).removeAttribute('aria-invalid');error.textContent=''});
 form.addEventListener('submit',async e=>{
  e.preventDefault();const s=state;
  if(!s||s.phase!=='options'||isBusy()||s.a!==getAdapter()||s.id!==getCurrent())return;
  const options=currentOptions(),streaming=$('chatExportMode').value==='stream'&&streamSupported;
  try{exportOptions(options,s.info)}catch{problem('匯出選項或日期範圍無效。');for(const id of ['chatExportFrom','chatExportTo'])$(id).setAttribute('aria-invalid','true');$('chatExportFrom').focus();return;}
  for(const id of ['chatExportFrom','chatExportTo'])$(id).removeAttribute('aria-invalid');lastProgressAt=-Infinity;
  s.phase='building';s.controller=new AbortController();setBusy(true);lock(true);error.textContent='';note('正在準備匯出…');
  let writer;
  try{
   if(streaming){
    const filename=exportFilename(options);
    const type=filename.endsWith('.zip')?'application/zip':filename.endsWith('.json')?'application/json':'text/html';
    const ext='.'+filename.split('.').at(-1);
    // Called directly from the user's submit, before any async history access.
    const handle=await globalThis.showSaveFilePicker({suggestedName:filename,types:[{description:t('匯出聊天紀錄'),accept:{[type]:[ext]}}]});
    if(s.controller.signal.aborted)throw new DOMException('Aborted','AbortError');
    writer=await handle.createWritable();
    if(s.controller.signal.aborted)throw new DOMException('Aborted','AbortError');
   }
   s.artifact=await s.a.exportChat(s.id,options,s.controller.signal,v=>{const now=Date.now();if(now-lastProgressAt>=500){lastProgressAt=now;note('已檢查 {scanned} 則訊息；已匯出 {messages} 則。',{scanned:v.scanned,messages:v.messages})}},labels(),writer?bytes=>writer.write(bytes):undefined);
   if(s.controller.signal.aborted){s.artifact=null;throw new DOMException('Aborted','AbortError')}
   if(writer){s.phase='committing';close.disabled=true;await writer.close();writer=null;}
   form.hidden=true;ready.hidden=false;s.phase='ready';
   $('chatExportDownload').hidden=streaming;$('chatExportSave').hidden=streaming;
   note(streaming?(s.artifact.partial?'已串流儲存部分匯出：{count} 則訊息。':'已串流儲存匯出檔案：{count} 則訊息。'):s.artifact.partial?'部分匯出：{count} 則訊息。請縮小日期範圍後再匯出。':'已準備匯出：{count} 則訊息。',{count:s.artifact.messages});
   $('chatExportSkipped').textContent=t('已略過受保護訊息 {protected} 則，無法包含的所選附件 {media} 個。',{protected:s.artifact.protectedSkipped,media:s.artifact.mediaSkipped});
   if(s.artifact.takeoutFinishFailed)problem('無法確認 Telegram 已結束匯出工作階段。');
  }catch(e){
   if(writer){try{await writer.abort()}catch{}writer=null;}
   s.artifact=null;s.phase='options';
   if(s.controller.signal.aborted||e?.name==='AbortError')note('匯出已取消。');
   else if(e?.message==='CHAT_EXPORT_TAKEOUT_DELAY')problem('Telegram 要求安全等待或在其他裝置確認匯出。請稍後再試。');
   else if(e?.message==='CHAT_EXPORT_RESTRICTED')problem('此聊天室不允許匯出。');
   else if(e?.message==='CHAT_EXPORT_TOO_LARGE')problem('匯出檔案超過瀏覽器上限。請縮小日期範圍後再試。');
   else problem('無法完成聊天室匯出。請確認 Telegram 狀態後再試。');
  }finally{
   s.controller=null;setBusy(false);close.disabled=false;lock(false);
   if(s.phase==='ready')(streaming?close:$('chatExportDownload')).focus();else $('chatExportStart').focus();
  }
 });
 $('chatExportDownload').addEventListener('click',()=>{
  const s=state;if(!s?.artifact?.blob||s.phase!=='ready'||isBusy())return;
  const url=URL.createObjectURL(s.artifact.blob),a=document.createElement('a');a.href=url;a.download=s.artifact.filename;a.setAttribute('aria-hidden','true');a.tabIndex=-1;dialog.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);note('已啟動匯出檔案下載。');
 });
 $('chatExportSave').addEventListener('click',async()=>{
  const s=state;if(!s?.artifact?.blob||s.phase!=='ready'||isBusy()||s.a!==getAdapter())return;
  if(!await confirm('上傳匯出檔案？','這會將聊天紀錄副本上傳至 Telegram 的我的收藏。檔案可能包含他人的訊息或附件，請務必了解這項操作。','確認上傳至我的收藏'))return;
  if(state!==s||s.a!==getAdapter()||isBusy())return;
  s.phase='uploading';s.controller=new AbortController();setBusy(true);lock(true);error.textContent='';note('正在上傳至我的收藏…');let last=-1,uploaded=false;
  try{
   await s.a.saveChatExport(s.artifact,t(s.artifact.partial?'x32gram 部分聊天紀錄匯出':'x32gram 聊天紀錄匯出'),s.controller.signal,v=>{
    const percent=Math.floor(Math.max(0,Math.min(1,v))*10)*10;if(percent!==last){last=percent;note('正在上傳至我的收藏… {percent}%',{percent});}
   });
   uploaded=true;note('已將匯出檔案傳送至我的收藏。');
  }catch(e){
   if(s.controller.signal.aborted||e?.name==='AbortError')note('已要求取消上傳。請查看我的收藏，確認檔案是否已傳送。');
   else problem('無法確認匯出檔案已傳送。請查看我的收藏後再試。');
  }finally{s.phase='ready';s.controller=null;setBusy(false);lock(false);if(uploaded){try{await onSaved(s.a)}catch{}}if(state===s)$('chatExportSave').focus();}
 });
 function requestClose(){
  if(state?.phase==='committing')return;
  if(state?.controller){state.controller.abort();note('正在取消匯出操作…');return;}
  dialog.close();
 }
 close.addEventListener('click',requestClose);
 dialog.addEventListener('cancel',e=>{e.preventDefault();requestClose()});
 dialog.addEventListener('close',()=>{const s=state;state=null;if(s?.opener?.isConnected)s.opener.focus();});
 return {open};
}
