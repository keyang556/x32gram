import {nextIndex,stableSelection} from './navigation.mjs';
import {demoAdapter} from './demo.js';
const $=id=>document.getElementById(id);
let loadingOlder=false, readTimer=null, lastRead=new Map(), filterTimer=null, incomingTimer=null, incomingCount=0, lastProgressBucket=-1;
let adapter=null, dialogs=[], history=[], current=null, selectedChat=null, selectedMessage=null, replyTo=null, editId=null, unsubscribe=null, generation=0, chatLimit=50, busy=false, actionOpener=null, sponsorObserver=null;
const say=s=>{if($('status').textContent!==s)$('status').textContent=s};
function fieldError(id,message){const f=$(id),p=$(id+'Error');if(message){f.setAttribute('aria-invalid','true');p.textContent=message;}else{f.removeAttribute('aria-invalid');p.textContent='';}}
function clearFieldErrors(...ids){for(const id of ids)fieldError(id,'');}
for(const id of ['apiId','apiHash','phone','messageText','attachment'])$(id).addEventListener(id==='attachment'?'change':'input',()=>clearFieldErrors(id));
const error=s=>{$('error').textContent=s};
const fail=e=>error('操作未完成。請檢查連線、權限或 Telegram 狀態，再重試。'); // do not echo auth/phone/session material
const date=m=>new Date(m.date*1000).toLocaleString('zh-TW',{dateStyle:'short',timeStyle:'short'});
const size=n=>n? n<1024?`${n} B`:n<1024*1024?`${(n/1024).toFixed(1)} KiB`:`${(n/1024/1024).toFixed(1)} MiB`:'';
const button=(text,click)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',click);return b};
const span=(text,cls)=>{const b=document.createElement('span');b.className=cls;b.textContent=text;return b};
const findMsg=()=>history.find(m=>String(m.id)===selectedMessage);
const msgLabel=m=>[m.sender,m.out?'你傳送的訊息':'',m.text||'',m.file?[m.file.kind,m.file.name,size(m.file.size)].filter(Boolean).join('，'):'',m.replyTo?'回覆 '+(history.find(x=>x.id===m.replyTo)?.sender||'先前訊息')+(history.find(x=>x.id===m.replyTo)?.text?'：'+history.find(x=>x.id===m.replyTo).text:'' ):'',m.edited?'已編輯':'',m.restricted?'禁止轉傳或儲存':'',date(m)].filter(Boolean).join('，');
function setRoving(container,id,focus=false){
 const buttons=[...container.querySelectorAll('button[data-id]')];let target;
 for(const b of buttons){const active=b.dataset.id===String(id);b.tabIndex=active?0:-1;b.setAttribute('aria-current',active?'true':'false');if(active) target=b;}
 if(focus&&target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 return target;
}
function chooseMsg(id,focus=false){
 selectedMessage=String(id);setRoving($('history'),selectedMessage,focus);
 const i=history.findIndex(m=>String(m.id)===selectedMessage);
 $('selectionStatus').textContent=i<0?'沒有訊息':`已選取第 ${i+1} 則，共 ${history.length} 則已載入`;
 $('prev').disabled=i<0;$('next').disabled=i<0||i>=history.length-1;$('actions').disabled=i<0;
}
function queueRead(mid){if(!adapter||!current||adapter.demo||!Number.isInteger(mid))return;const id=current,a=adapter;if(mid<=(lastRead.get(id)||0))return;clearTimeout(readTimer);readTimer=setTimeout(async()=>{if(adapter!==a||current!==id)return;try{await a.markRead(id,mid);lastRead.set(id,mid)}catch{}},400);}
function chooseChat(id,focus=false){selectedChat=String(id);setRoving($('chatList'),selectedChat,focus);}
function movement(container,e,onSelect,other){
 const b=e.target.closest('button[data-id]');
 if(!b||e.target!==b||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
 const buttons=[...container.querySelectorAll('button[data-id]')];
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
 const oldFocus=document.activeElement?.closest('#history button')?.dataset.id;
 selectedMessage=stableSelection(history,selectedMessage,true);
 const list=$('history'); const oldRows=new Map([...list.querySelectorAll('button[data-id]')].map(b=>[b.dataset.id,b.parentElement]));
 list.querySelectorAll('li:not(:has(button[data-id]))').forEach(n=>n.remove());
 let cursor=list.firstElementChild;
 for(const m of history){
  const label=msgLabel(m);let li=oldRows.get(String(m.id));let b=li?.querySelector('button');
  if(li){oldRows.delete(String(m.id));if(b.dataset.label!==label){b.dataset.label=label;b.replaceChildren();}else{if(li!==cursor)list.insertBefore(li,cursor);cursor=li.nextElementSibling;continue;}}
  else{li=document.createElement('li');li.setAttribute('role','listitem');b=button('',()=>{chooseMsg(m.id);showActions(b)});b.dataset.id=String(m.id);b.dataset.label=label;b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown Home End PageUp PageDown Shift+F10 Enter Escape ArrowLeft ArrowRight');b.addEventListener('focus',()=>{chooseMsg(m.id);queueRead(m.id)});b.addEventListener('contextmenu',e=>{e.preventDefault();chooseMsg(m.id);showActions(b)});li.append(b)}
  // Visible text is the native button name; no aria-label overrides or hidden label-only text.
  b.append(span(m.sender+(m.out?'，你傳送的訊息':''),'msgMeta'));
  if(m.text)b.append(span(m.text,'msgBody'));
  if(m.file)b.append(span([m.file.kind,m.file.name,size(m.file.size)].filter(Boolean).join('，'),'msgBody'));
  if(m.replyTo){const quoted=history.find(x=>x.id===m.replyTo);b.append(span('回覆 '+(quoted?.sender||'先前訊息')+(quoted?.text?'：'+quoted.text:''),'msgMeta'))}
  if(m.edited)b.append(span('已編輯','msgMeta'));
  if(m.restricted)b.append(span('禁止轉傳或儲存','msgMeta'));
  b.append(span(date(m),'msgMeta'));
  if(li!==cursor)list.insertBefore(li,cursor);cursor=li.nextElementSibling;
 }
 for(const li of oldRows.values())li.remove();
 if(selectedMessage!==null)chooseMsg(selectedMessage,focus||(!!oldFocus&&document.activeElement?.getAttribute('data-id')!==selectedMessage));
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
function focusHistory(){if(selectedMessage)setRoving($('history'),selectedMessage,true);else focusCompose()}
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
$('history').addEventListener('keydown',e=>movement($('history'),e,chooseMsg,(e,b)=>{if((e.shiftKey&&e.key==='F10')||e.key==='ContextMenu'){e.preventDefault();showActions(b)}else if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();focusCompose()}else if(e.key==='ArrowLeft'){e.preventDefault();focusChat()}}));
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
$('login').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const credentials={apiId:Number($('apiId').value),apiHash:$('apiHash').value,phone:$('phone').value.trim()};clearFieldErrors('apiId','apiHash','phone');error('');const invalid=[];if(!Number.isSafeInteger(credentials.apiId)||credentials.apiId<=0){fieldError('apiId','請輸入有效的正整數 API ID。');invalid.push('apiId')}if(!/^[0-9a-fA-F]{32}$/.test(credentials.apiHash)){fieldError('apiHash','請輸入 32 個十六進位字元。');invalid.push('apiHash')}if(!/^\+[1-9][0-9]{5,14}$/.test(credentials.phone)){fieldError('phone','請輸入 + 國碼及純數字電話號碼，不含空格。');invalid.push('phone')}if(invalid.length){say('登入表單有 '+invalid.length+' 個欄位需要修正。');$(invalid[0]).focus();return}busy=true;$('loginBtn').disabled=true;error('');say('開始與 Telegram 連線…');try{const {connectTelegram}=await import('./telegram.js');const a=await connectTelegram(credentials,ask,()=>error('Telegram 拒絕登入或驗證失敗'));$('login').reset();await begin(a)}catch(e){try{if(adapter)await adapter.logout()}catch{}adapter=null;fail(e);$('loginBtn').disabled=false;$('loginBtn').focus()}finally{credentials.apiHash=credentials.phone='';busy=false;$('loginBtn').disabled=false}});
$('logout').addEventListener('click',async()=>{if(busy)return;if(!adapter.demo&&!await confirmAction('登出 Telegram？','撤銷本頁的 Telegram 登入工作階段。','確認登出'))return;busy=true;try{await adapter.logout();unsubscribe?.();sponsorObserver?.disconnect();adapter=null;clearTimeout(readTimer);clearTimeout(incomingTimer);clearTimeout(filterTimer);incomingCount=0;lastRead.clear();dialogs=[];history=[];current=selectedChat=selectedMessage=null;generation++;$('history').replaceChildren();$('chatList').replaceChildren();$('sponsors').replaceChildren();$('conversationControls').hidden=true;$('conversationTitle').textContent='請選擇聊天';$('messageText').value='';$('attachment').value='';$('filter').value='';clearReply();$('login').reset();$('app').hidden=true;$('welcome').hidden=false;say('已離開');$('demoBtn').focus()}catch(e){fail(e);say('遠端登出失敗：請在 Telegram 的裝置設定撤銷該工作階段。')}finally{busy=false}});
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
