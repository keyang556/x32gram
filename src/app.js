import {nextIndex,stableSelection} from './navigation.mjs';
import {demoAdapter} from './demo.js';
import {countryOptions,defaultCountry,normalizePhone} from './phone.mjs';
import {messageSummary} from './message-summary.mjs';
const $=id=>document.getElementById(id);
const deploymentConfig=window.__X32GRAM_APP_CONFIG__||null;
const country=$('country'),options=countryOptions('zh-TW');
for(const item of options){const opt=document.createElement('option');opt.value=item.code;opt.textContent=item.name+' (+'+item.callingCode+')';country.append(opt)}
country.value=defaultCountry(navigator.languages||[navigator.language]);
function updateCountry(){const info=options.find(x=>x.code===country.value);$('countryPrefix').textContent=info?'+'+info.callingCode:'';}
country.addEventListener('change',()=>{updateCountry();clearFieldErrors('phone')});updateCountry();
function restoreLogin(){
 $('login').reset();country.value=defaultCountry(navigator.languages||[navigator.language]);updateCountry();$('apiSettings').open=!deploymentConfig;
 $('apiId').required=!deploymentConfig;$('apiHash').required=!deploymentConfig;
 $('appConfigStatus').textContent=deploymentConfig?'此站已內建 Telegram 應用程式憑證，可直接輸入電話號碼登入。若要改用自己的 API 憑證，請展開應用程式設定。':'此站沒有內建 API 憑證，請輸入自己的 API ID 和 hash。';
}
restoreLogin();
let loadingOlder=false, readTimer=null, lastRead=new Map(), filterTimer=null, incomingTimer=null, incomingCount=0, lastProgressBucket=-1;
let adapter=null, dialogs=[], history=[], current=null, selectedChat=null, selectedMessage=null, replyTo=null, editId=null, unsubscribe=null, generation=0, chatLimit=50, busy=false, actionOpener=null, sponsorObserver=null;
const say=s=>{if($('status').textContent!==s)$('status').textContent=s};
function fieldError(id,message){const f=$(id),p=$(id+'Error');if(message){f.setAttribute('aria-invalid','true');p.textContent=message;}else{f.removeAttribute('aria-invalid');p.textContent='';}}
function clearFieldErrors(...ids){for(const id of ids)fieldError(id,'');}
for(const id of ['apiId','apiHash','phone','messageText','attachment'])$(id).addEventListener(id==='attachment'?'change':'input',()=>clearFieldErrors(id));
const error=s=>{$('error').textContent=s};
const fail=e=>error('操作未完成。請檢查連線、權限或 Telegram 狀態，再重試。'); // do not echo auth/phone/session material
const button=(text,click)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',click);return b};
const findMsg=()=>history.find(m=>String(m.id)===selectedMessage);
const currentChat=()=>dialogs.find(d=>d.id===current);
const msgLabel=m=>messageSummary(m,currentChat(),history);
const rowSelector='[data-id]';
function setRoving(container,id,focus=false){
 const rows=[...container.querySelectorAll(rowSelector)];let target;
 for(const row of rows){const active=row.dataset.id===String(id);row.tabIndex=active?0:-1;row.setAttribute('aria-current',String(active));if(active)target=row;}
 if(focus&&target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 return target;
}
function chooseMsg(id,focus=false){
 selectedMessage=String(id);
 const headings=[...$('history').querySelectorAll('h3[data-id]')];
 let target;
 for(const heading of headings){const selected=heading.dataset.id===selectedMessage;heading.parentElement.classList.toggle('is-current',selected);if(selected)target=heading;}
 if(focus&&target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 const i=history.findIndex(m=>String(m.id)===selectedMessage);
 $('selectionStatus').textContent=i<0?'沒有訊息':`已選取第 ${i+1} 則，共 ${history.length} 則已載入`;
 $('prev').disabled=i<0;$('next').disabled=i<0||i>=history.length-1;$('actions').disabled=i<0;
}
function queueRead(mid){if(!adapter||!current||adapter.demo||!Number.isInteger(mid))return;const id=current,a=adapter;if(mid<=(lastRead.get(id)||0))return;clearTimeout(readTimer);readTimer=setTimeout(async()=>{if(adapter!==a||current!==id)return;try{await a.markRead(id,mid);lastRead.set(id,mid)}catch{}},400);}
function chooseChat(id,focus=false){selectedChat=String(id);setRoving($('chatList'),selectedChat,focus);}
function movement(container,e,onSelect,other){
 const b=e.target.closest(rowSelector);
 if(!b||e.target!==b||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
 const buttons=[...container.querySelectorAll(rowSelector)];
 const idx=buttons.indexOf(b);const newIdx=nextIndex(e.key,idx,buttons.length);
 if(newIdx!==null&&newIdx>=0){e.preventDefault();if(container.id==='history'&&idx===0&&e.key==='ArrowUp'){older(true);return;}onSelect(buttons[newIdx].dataset.id,true);return;}
 other?.(e,b);
}
function renderChats(){
 const f=$('filter').value.toLowerCase().trim(), list=$('chatList');
 const filtered=dialogs.filter(d=>d.name.toLowerCase().includes(f));
 const oldFocus=document.activeElement?.closest('#chatList button')?.dataset.id;
 selectedChat=stableSelection(filtered,selectedChat,false);
 const oldRows=new Map([...list.querySelectorAll('button[data-id]')].map(b=>[b.dataset.id,b.parentElement]));
 list.querySelectorAll('li:not(:has(button[data-id]))').forEach(n=>n.remove());let cursor=list.firstElementChild;
 for(const d of filtered){let li=oldRows.get(d.id),b=li?.querySelector('button');if(li){oldRows.delete(d.id)}else{li=document.createElement('li');li.setAttribute('role','listitem');b=button('',()=>openChat(d.id));b.dataset.id=d.id;b.addEventListener('focus',()=>chooseChat(d.id));li.append(b)}
 
 const type=d.type==='group'?'群組':d.type==='channel'?'頻道':'個人聊天';
 const label=[d.name,type,(d.unread||0)+' 則未讀',current===d.id?'目前開啟的聊天':''].filter(Boolean).join('，');if(b.textContent!==label)b.textContent=label; b.removeAttribute('aria-label');
 b.setAttribute('aria-controls','conversation');b.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown Home End ArrowRight Enter');
 if(li!==cursor)list.insertBefore(li,cursor);cursor=li.nextElementSibling;}
 for(const li of oldRows.values())li.remove();
 setRoving(list,selectedChat,!!oldFocus&&document.activeElement?.dataset.id!==selectedChat);
 const count=filtered.length; $('chatCount').textContent=count?'顯示 '+count+' 個聊天':'沒有符合的聊天';
 if(!count){const li=document.createElement('li');li.textContent='沒有符合的聊天';list.append(li)}
}
function renderHistory({focus=false}={}){
 const focusedRow=document.activeElement?.closest('#history li');
 const oldFocus=focusedRow?.querySelector('h3[data-id]')?.dataset.id;
 selectedMessage=stableSelection(history,selectedMessage,true);
 const list=$('history'),oldRows=new Map([...list.querySelectorAll('h3[data-id]')].map(h=>[h.dataset.id,h.parentElement]));
 let cursor=list.firstElementChild;
 for(const [index,m] of history.entries()){
  const id=String(m.id),label=msgLabel(m);let row=oldRows.get(id);
  let heading,options;
  if(row){oldRows.delete(id);heading=row.querySelector('h3');options=row.querySelector('button');}else{
   row=document.createElement('li');row.setAttribute('role','listitem');
   heading=document.createElement('h3');heading.dataset.id=id;
   heading.tabIndex=0;heading.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown Home End PageUp PageDown Shift+F10 Enter Escape ArrowLeft ArrowRight');
   options=button('訊息選項',()=>{chooseMsg(id);showActions(options)});options.setAttribute('aria-haspopup','dialog');
   heading.addEventListener('click',()=>chooseMsg(id,true));
   for(const control of [heading,options])control.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});
   row.addEventListener('contextmenu',e=>{e.preventDefault();const trigger=e.target===options?options:heading;trigger.focus();chooseMsg(id);showActions(trigger)});
   row.append(heading,options);
  }
  if(heading.textContent!==label)heading.textContent=label;
  options.setAttribute('aria-label','訊息選項，第 '+(index+1)+' 則');
  if(row!==cursor)list.insertBefore(row,cursor);cursor=row.nextElementSibling;
 }
 for(const row of oldRows.values())row.remove();
 if(selectedMessage!==null)chooseMsg(selectedMessage,focus||(!!oldFocus&&(!document.activeElement?.closest('#history li')||oldFocus!==selectedMessage)));
 else {$('selectionStatus').textContent='沒有訊息';$('prev').disabled=$('next').disabled=$('actions').disabled=true;}
}
async function refreshChats(){dialogs=await adapter.dialogs(chatLimit);renderChats()}
function clearReply(){replyTo=null;editId=null;$('replyInfo').hidden=true;$('replyInfo').textContent='';$('cancelReply').hidden=true;$('send').textContent='傳送'}
function merge(list){const map=new Map(history.map(m=>[m.id,m]));for(const m of list)map.set(m.id,m);history=[...map.values()].sort((a,b)=>a.id-b.id)}
async function loadSponsors(id,gen){
 sponsorObserver?.disconnect();$('sponsors').replaceChildren();$('sponsors').hidden=true;
 if(!adapter.sponsors||dialogs.find(x=>x.id===id)?.type!=='channel')return;
 const ads=await adapter.sponsors(id);
 if(gen!==generation)return;
 sponsorObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&entry.intersectionRatio>.5){const ad=ads[Number(entry.target.dataset.ad)];sponsorObserver.unobserve(entry.target);adapter.viewSponsor(ad).catch(()=>say('贊助訊息顯示回報失敗'));}},{threshold:.5});
 $('sponsors').hidden=!ads.length;ads.forEach((ad,i)=>{const card=document.createElement('section');card.dataset.ad=i;const h=document.createElement('h3');h.textContent='贊助訊息：'+ad.title;const p=document.createElement('p');p.textContent=ad.message;card.append(h,p);let safe;try{const u=new URL(ad.url);if(u.protocol==='https:'||u.protocol==='http:')safe=u.href;}catch{}if(safe){const a=document.createElement('a');a.href=safe;a.target='_blank';a.rel='noopener noreferrer';a.textContent=(ad.buttonText||'開啟')+'（新分頁）';a.addEventListener('click',()=>adapter.clickSponsor(ad).catch(()=>{}));card.append(a)}$('sponsors').append(card);sponsorObserver.observe(card)});
}
async function openChat(id){
 if(busy)return;
 current=id;chooseChat(id);const gen=++generation;clearReply();$('messageText').value='';$('attachment').value='';history=[];selectedMessage=null;clearFieldErrors('messageText','attachment');$('conversationTitle').textContent=dialogs.find(d=>d.id===id)?.name||'聊天';$('conversationControls').hidden=true;$('conversation').setAttribute('aria-busy','true');say('正在載入聊天…');error('');
 try{
  // Do not open a broadcast channel unless its sponsored messages can also be retrieved.
  await loadSponsors(id,gen);if(gen!==generation)return;
  const result=await adapter.messages(id);if(gen!==generation)return;
  history=result; $('conversation').removeAttribute('aria-busy');$('conversationControls').hidden=false;renderHistory({focus:true});
  if(!history.length)$('messageText').focus();
  say(`已開啟 ${$('conversationTitle').textContent}，${history.length} 則訊息`);
  if(history.length){await adapter.markRead(id,history.at(-1).id);lastRead.set(id,history.at(-1).id);if(gen===generation){const d=dialogs.find(x=>x.id===id);if(d)d.unread=0;renderChats();}}
 }catch(e){if(gen===generation){$('conversation').removeAttribute('aria-busy');fail(e);$('conversationTitle').focus();}}
}
async function refreshHistory(){if(!current||busy)return;const gen=generation,id=current;try{const result=await adapter.messages(id);if(gen!==generation)return;merge(result);renderHistory();say('已重新整理訊息');}catch(e){fail(e)}}
async function older(step=false){if(!current||busy||!history.length||loadingOlder)return;loadingOlder=true;const gen=generation,id=current,before=history[0].id;try{const result=await adapter.messages(id,before);if(gen!==generation)return;merge(result);renderHistory();if(step===true&&selectedMessage===String(before)&&document.activeElement?.closest('#history')){const pos=history.findIndex(x=>x.id===before);if(pos>0)chooseMsg(history[pos-1].id,true);}say(result.length?'已載入 '+result.length+' 則較舊訊息':'無更多較舊訊息');}catch(e){fail(e)}finally{loadingOlder=false}}
function moveMessage(delta){const i=history.findIndex(m=>String(m.id)===selectedMessage);const m=history[i+delta];if(m)chooseMsg(m.id,true);else if(delta<0&&i===0){focusHistory();older(true)}}
function focusCompose(){$('messageText').focus()}
function focusChat(){if(selectedChat)setRoving($('chatList'),selectedChat,true);else $('filter').focus()}
function focusHistory(){if(selectedMessage)chooseMsg(selectedMessage,true);else focusCompose()}
function progress(v){$('transferWrap').hidden=false;let n=Math.max(0,Math.min(100,Math.round(v*100)));if(!Number.isFinite(n))return;$('transfer').value=n;$('transferText').textContent=n+'%';const bucket=Math.floor(n/10);if(bucket>lastProgressBucket){lastProgressBucket=bucket;say('傳輸進度 '+(bucket*10)+'%')}}
function finishTransfer(){$('transferWrap').hidden=true;lastProgressBucket=-1;}
function confirmAction(title,description,acceptLabel){return new Promise(resolve=>{const d=$('confirmDialog'),opener=document.activeElement;let confirmed=false;$('confirmTitle').textContent=title;$('confirmDescription').textContent=description;$('acceptConfirm').textContent=acceptLabel;const cancel=()=>d.close(),accept=()=>{confirmed=true;d.close()};$('cancelConfirm').addEventListener('click',cancel,{once:true});$('acceptConfirm').addEventListener('click',accept,{once:true});d.addEventListener('close',()=>{$('cancelConfirm').removeEventListener('click',cancel);$('acceptConfirm').removeEventListener('click',accept);if(opener?.isConnected)opener.focus();resolve(confirmed)},{once:true});d.showModal();$('cancelConfirm').focus()})}
function closeActions(){if($('actionsDialog').open)$('actionsDialog').close()}
function showActions(opener){
 const m=findMsg();if(!m||$('actionsDialog').open)return;
 const id=current;actionOpener=opener;$('actionSummary').textContent=msgLabel(m);const buttons=$('actionButtons');buttons.replaceChildren();
 const action=(label,fn)=>buttons.append(button(label,async()=>{closeActions();try{await fn()}catch(e){fail(e)}}));
 action('回覆',()=>{editId=null;replyTo=m.id;$('replyInfo').hidden=false;$('replyInfo').textContent='回覆 '+m.sender+'：'+(m.text||m.file?.name||'訊息');$('cancelReply').hidden=false;focusCompose()});
 if(m.out&&m.text)action('編輯',()=>{replyTo=null;editId=m.id;$('messageText').value=m.text;$('replyInfo').hidden=false;$('replyInfo').textContent='編輯自己的訊息';$('cancelReply').hidden=false;$('send').textContent='儲存編輯';focusCompose()});
 if(!m.restricted&&m.text)action('複製文字',async()=>{await navigator.clipboard.writeText(m.text);say('已複製')});
 if(m.file&&!m.restricted&&(!m.file.size||m.file.size<=25*1024*1024))action('下載 '+m.file.name,async()=>{if(busy)return;busy=true;try{const blob=await adapter.download(m,progress);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=m.file.name.replace(/[\\/]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);say('已完成下載')}finally{busy=false;finishTransfer()}});
 if(m.out)action('刪除自己的訊息',async()=>{if(!await confirmAction('刪除訊息？','不同聊天類型的刪除可能同時影響其他成員。','確認刪除'))return;await adapter.remove(id,m.id);if(current===id){history=history.filter(x=>x.id!==m.id);renderHistory({focus:true});say('已刪除訊息')}});
 $('actionsDialog').showModal();buttons.querySelector('button')?.focus();
}
$('actionsDialog').addEventListener('close',()=>{if(actionOpener?.isConnected&&document.activeElement===document.body)actionOpener.focus();});
$('closeActions').addEventListener('click',closeActions);
$('chatList').addEventListener('keydown',e=>movement($('chatList'),e,chooseChat,(e,b)=>{if(e.key==='ArrowRight'){e.preventDefault();openChat(b.dataset.id)}}));
$('history').addEventListener('keydown',e=>{
 const heading=e.target.closest('#history li')?.querySelector('h3[data-id]');
 if(!heading||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
 if(e.target===heading){
  movement($('history'),e,chooseMsg,(e,b)=>{if(e.key==='Enter'||(e.shiftKey&&e.key==='F10')||e.key==='ContextMenu'){e.preventDefault();showActions(b)}else if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();focusCompose()}else if(e.key==='ArrowLeft'){e.preventDefault();focusChat()}});
 }else if(e.target.matches('button')){
  if((e.shiftKey&&e.key==='F10')||e.key==='ContextMenu'){e.preventDefault();showActions(e.target)}
  else if(e.key==='Escape'){e.preventDefault();chooseMsg(heading.dataset.id,true)}
 }
});
$('filter').addEventListener('input',()=>{renderChats();clearTimeout(filterTimer);filterTimer=setTimeout(()=>say($('chatCount').textContent),250)});
$('moreChats').addEventListener('click',async()=>{chatLimit+=50;try{await refreshChats();say('已載入 '+dialogs.length+' 個聊天')}catch(e){fail(e)}});
$('prev').addEventListener('click',()=>moveMessage(-1));$('next').addEventListener('click',()=>moveMessage(1));$('actions').addEventListener('click',()=>showActions($('actions')));$('older').addEventListener('click',older);$('refresh').addEventListener('click',refreshHistory);
$('backChats').addEventListener('click',focusChat);$('toLast').addEventListener('click',()=>history.length?chooseMsg(history.at(-1).id,true):focusCompose());$('toCompose').addEventListener('click',focusCompose);
$('cancelReply').addEventListener('click',()=>{clearReply();focusCompose()});
$('messageText').addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();focusHistory()}else if(e.key==='Enter'&&e.ctrlKey){e.preventDefault();$('composer').requestSubmit()}});
$('composer').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!adapter||!current)return;const text=$('messageText').value,file=$('attachment').files[0],id=current,gen=generation;
 clearFieldErrors('messageText','attachment');error('');if(!text.trim()&&!file){fieldError('messageText','請輸入訊息或選擇附件。');say('訊息未傳送：請輸入文字或選擇附件。');focusCompose();return;}
 if(file?.size>25*1024*1024){fieldError('attachment','附件不可超過 25 MiB。');$('attachment').focus();return}
 if(editId&&file){fieldError('attachment','此版不支援編輯時附加檔案。請移除附件。');$('attachment').focus();return}
 busy=true;$('send').disabled=true;error('');
 try{const m=editId?await adapter.edit(id,editId,text):await adapter.send(id,text,file,replyTo,progress);if(gen===generation){merge([m]);renderHistory();$('messageText').value='';$('attachment').value='';clearReply();say('訊息已傳送或更新');focusCompose();}}catch(e){fail(e)}finally{busy=false;$('send').disabled=false;finishTransfer();}
});
function announceIncoming(){incomingCount++;clearTimeout(incomingTimer);incomingTimer=setTimeout(()=>{say('收到 '+incomingCount+' 則新訊息，焦點未移動');incomingCount=0},500)}
async function begin(a){adapter=a;$('welcome').hidden=true;$('app').hidden=false;$('account').textContent=a.account;$('logout').textContent=a.demo?'離開示範':'登出 Telegram';unsubscribe=a.subscribe((id,m)=>{const d=dialogs.find(d=>d.id===id);if(id===current){merge([m]);renderHistory();if(!m.out)announceIncoming();}else if(d){d.unread++;renderChats();if(!m.out)announceIncoming();}});await refreshChats();say('已載入聊天列表');if(selectedChat)focusChat();else $('filter').focus();}
$('demoBtn').addEventListener('click',async()=>{try{await begin(demoAdapter())}catch(e){fail(e)}});
function ask(label,type='password'){return new Promise((resolve,reject)=>{const d=$('authDialog'),form=$('authStep'),input=$('authValue');$('authLabel').textContent=label;input.type=type;input.value='';let finished=false;function cleanup(){form.removeEventListener('submit',submit);d.removeEventListener('cancel',cancel);$('cancelAuth').removeEventListener('click',cancel);input.value='';if(d.open)d.close()}function submit(e){e.preventDefault();if(finished)return;finished=true;const val=input.value;cleanup();resolve(val)}function cancel(e){e.preventDefault();if(finished)return;finished=true;cleanup();reject(Error('AUTH_USER_CANCEL'))}form.addEventListener('submit',submit);d.addEventListener('cancel',cancel);$('cancelAuth').addEventListener('click',cancel);d.showModal();input.focus()})}
$('login').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const manual=!!($('apiId').value.trim()||$('apiHash').value.trim())||!deploymentConfig;const credentials={apiId:manual?Number($('apiId').value):deploymentConfig.apiId,apiHash:manual?$('apiHash').value.trim():deploymentConfig.apiHash,phone:normalizePhone($('phone').value,country.value)};clearFieldErrors('apiId','apiHash','phone');error('');const invalid=[];if(!Number.isSafeInteger(credentials.apiId)||credentials.apiId<=0||credentials.apiId>2147483647){$('apiSettings').open=true;fieldError('apiId','請輸入有效的正整數 API ID。');invalid.push('apiId')}if(!/^[0-9a-fA-F]{32}$/.test(credentials.apiHash)){$('apiSettings').open=true;fieldError('apiHash','請輸入 32 個十六進位字元。');invalid.push('apiHash')}if(!credentials.phone){fieldError('phone','請確認所選國家及電話號碼，或輸入完整國際號碼。');invalid.push('phone')}if(invalid.length){say('登入表單有 '+invalid.length+' 個欄位需要修正。');$(invalid[0]).focus();return}busy=true;$('loginBtn').disabled=true;error('');say('開始與 Telegram 連線…');try{const {connectTelegram}=await import('./telegram.js');const a=await connectTelegram(credentials,ask,()=>error('Telegram 拒絕登入或驗證失敗'));restoreLogin();await begin(a)}catch(e){try{if(adapter)await adapter.logout()}catch{}adapter=null;fail(e);$('loginBtn').disabled=false;$('loginBtn').focus()}finally{credentials.apiHash=credentials.phone='';busy=false;$('loginBtn').disabled=false}});
$('logout').addEventListener('click',async()=>{if(busy)return;if(!adapter.demo&&!await confirmAction('登出 Telegram？','撤銷本頁的 Telegram 登入工作階段。','確認登出'))return;busy=true;try{await adapter.logout();unsubscribe?.();sponsorObserver?.disconnect();adapter=null;clearTimeout(readTimer);clearTimeout(incomingTimer);clearTimeout(filterTimer);incomingCount=0;lastRead.clear();dialogs=[];history=[];current=selectedChat=selectedMessage=null;generation++;$('history').replaceChildren();$('chatList').replaceChildren();$('sponsors').replaceChildren();$('conversationControls').hidden=true;$('conversationTitle').textContent='請選擇聊天';$('messageText').value='';$('attachment').value='';$('filter').value='';clearReply();restoreLogin();$('app').hidden=true;$('welcome').hidden=false;say('已離開');$('demoBtn').focus()}catch(e){fail(e);say('遠端登出失敗：請在 Telegram 的裝置設定撤銷該工作階段。')}finally{busy=false}});
$('helpBtn').addEventListener('click',()=>{$('helpDialog').showModal();$('helpTitle').focus()});$('closeHelp').addEventListener('click',()=>$('helpDialog').close());

// Native modal dialogs isolate background controls. Explicitly wrap Tab before
// browser chrome receives it, while preserving Escape and all text editing.
for(const dialog of document.querySelectorAll('dialog')){
 dialog.addEventListener('keydown',e=>{
  if(e.key!=='Tab'||e.ctrlKey||e.altKey||e.metaKey||!dialog.open||e.isComposing)return;
  const stops=[...dialog.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
  if(!stops.length)return;
  const first=stops[0],last=stops.at(-1),active=document.activeElement;
  if(e.shiftKey&&(active===first||!stops.includes(active))){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
 });
}
