import {shortcutCommand,adjacentChat} from './shortcuts.mjs';
import {nextIndex,stableSelection} from './navigation.mjs';
import {demoAdapter} from './demo.js';
import {countryOptions,defaultCountry,normalizePhone} from './phone.mjs';
import {messageSummary} from './message-summary.mjs';
import {dialogBadges,noteDialogMessage,noteDialogRead,applyDialogPatch} from './dialog-status.mjs';
import {LANGUAGES,chooseLocale,setLocale,getLocale,t,applyOfficialStrings,OFFICIAL_KEYS} from './i18n.mjs';
import {createSoundPlayer,normalizeSoundSettings} from './sounds.mjs';
import {MOBILE_MEDIA_QUERY,resolveLayout,createLongPress,canDownload,canJumpToOriginal} from './mobile-navigation.mjs';
import {requiresSavePicker,sanitizeFilename} from './file-transfers.mjs';
const $=id=>document.getElementById(id);
const deploymentConfig=window.__X32GRAM_APP_CONFIG__||null;
const readPreference=(key,fallback)=>{try{return localStorage.getItem('x32gram.'+key)??fallback}catch{return fallback}};
const writePreference=(key,value)=>{try{localStorage.setItem('x32gram.'+key,value)}catch{}};
const language=$('language');let languagePreference=readPreference('language','auto');
for(const item of LANGUAGES){const opt=document.createElement('option');opt.value=item.code;opt.textContent=item.label;opt.lang=item.code;language.append(opt)}
if(![...language.options].some(o=>o.value===languagePreference))languagePreference='auto';
language.value=languagePreference;setLocale(languagePreference==='auto'?chooseLocale(navigator.languages||[navigator.language]):languagePreference);
// Capture original static UI text/labels once. User content is never translated.
// Preserve all existing native semantics, nodes, focus and input values.
const staticTexts=[],staticAttrs=[];
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
for(let n=walker.nextNode();n;n=walker.nextNode()){
 const key=n.nodeValue.trim();if(key&&!n.parentElement.closest('script,style,#language option:not([value=auto])'))staticTexts.push([n,key,n.nodeValue]);
}
for(const el of document.querySelectorAll('[aria-label],[title],[placeholder]'))for(const attr of ['aria-label','title','placeholder'])if(el.hasAttribute(attr))staticAttrs.push([el,attr,el.getAttribute(attr)]);
function applyStaticLocale(){
 document.documentElement.lang=getLocale();document.title='x32gram · '+t('實驗版');
 for(const [node,key,original] of staticTexts)if(node.isConnected)node.nodeValue=original.replace(key,()=>t(key));
 for(const [el,attr,key] of staticAttrs)if(el.isConnected)el.setAttribute(attr,t(key));
}
const country=$('country');let options=[];
function renderCountries(preserve=true){
 const selected=preserve?country.value:'';options=countryOptions(getLocale());country.replaceChildren();
 for(const item of options){const opt=document.createElement('option');opt.value=item.code;opt.textContent=item.name+' (+'+item.callingCode+')';country.append(opt)}
 country.value=options.some(x=>x.code===selected)?selected:defaultCountry(navigator.languages||[navigator.language]);updateCountry();
}
function updateCountry(){const info=options.find(x=>x.code===country.value);$('countryPrefix').textContent=info?'+'+info.callingCode:'';}
country.addEventListener('change',()=>{updateCountry();clearFieldErrors('phone')});renderCountries(false);applyStaticLocale();
const sounds=createSoundPlayer();
let soundSettings;try{soundSettings=normalizeSoundSettings(JSON.parse(readPreference('sounds','{}')))}catch{soundSettings=normalizeSoundSettings()}
function updateSounds(){
 $('soundScheme').value=soundSettings.scheme;$('soundVolume').value=String(Math.round(soundSettings.volume*100));
 $('soundVolume').setAttribute('aria-valuetext',$('soundVolume').value+'%');sounds.configure(soundSettings);for(const id of ['previewSent','previewReceived','previewNotification'])$(id).disabled=soundSettings.scheme==='off'||soundSettings.volume===0;
}
updateSounds();
$('soundScheme').addEventListener('change',()=>{soundSettings=normalizeSoundSettings({...soundSettings,scheme:$('soundScheme').value});updateSounds();writePreference('sounds',JSON.stringify(soundSettings));$('soundStatus').textContent=t('設定已儲存')});
$('soundVolume').addEventListener('input',()=>{soundSettings=normalizeSoundSettings({...soundSettings,volume:Number($('soundVolume').value)/100});updateSounds();writePreference('sounds',JSON.stringify(soundSettings));});
for(const [id,event] of [['previewSent','sent'],['previewReceived','received'],['previewNotification','notification']])$(id).addEventListener('click',async()=>{$('soundStatus').textContent='';if(!await sounds.play(event,{preview:true}))$('soundStatus').textContent=t('播放音效失敗。請確認瀏覽器沒有阻擋音訊。')});
function restoreLogin(){
 $('login').reset();country.value=defaultCountry(navigator.languages||[navigator.language]);updateCountry();$('apiSettings').open=!deploymentConfig;
 $('apiId').required=!deploymentConfig;$('apiHash').required=!deploymentConfig;
 updateAppConfigStatus();
}
function updateAppConfigStatus(){ $('appConfigStatus').textContent=t(deploymentConfig?'此站已內建 Telegram 應用程式憑證，可直接輸入電話號碼登入。若要改用自己的 API 憑證，請展開應用程式設定。':'此站沒有內建 API 憑證，請輸入自己的 API ID 和 hash。');
}
restoreLogin();
let loadingOlder=false, readTimer=null, lastRead=new Map(), filterTimer=null, incomingTimer=null, incomingCount=0, lastProgressBucket=-1;
let adapter=null, dialogs=[], history=[], current=null, selectedChat=null, selectedMessage=null, replyTo=null, editId=null, unsubscribe=null, generation=0, chatLimit=50, busy=false, actionOpener=null, sponsorObserver=null;
let localeGeneration=0,chatFolder=0,chatRefreshGeneration=0,currentDetails=null;
const layoutQuery=window.matchMedia(MOBILE_MEDIA_QUERY),layoutControl=$('layoutMode');
let layoutPreference=readPreference('layout','auto');
if(!['auto','desktop','mobile'].includes(layoutPreference))layoutPreference='auto';
layoutControl.value=layoutPreference;
let layoutMode=resolveLayout(layoutPreference,layoutQuery.matches),mobileView='chats';
const mobile=()=>layoutMode==='mobile';
const conversationVisible=()=>!mobile()||mobileView==='conversation';
function updatePane(){
 $('app').dataset.layout=layoutMode;
 $('chatsPane').hidden=mobile()&&mobileView==='conversation';
 $('conversation').hidden=mobile()&&mobileView==='chats';
 $('backChats').hidden=!current;
 $('messageHint').hidden=mobile();$('mobileMessageHint').hidden=!mobile();
 $('history').setAttribute('aria-describedby',mobile()?'mobileMessageHint':'messageHint');
 for(const id of ['prev','next','actions','selectionStatus'])$(id).hidden=mobile();
}
function setPane(view){mobileView=view;updatePane();}
function updateLayout(){
 const next=resolveLayout(layoutPreference,layoutQuery.matches);
 if(next===layoutMode)return;
 const focused=document.activeElement,wasInHistory=!!focused?.closest('#history');
 if(next==='mobile')mobileView=focused?.closest('#chatsPane')||!current?'chats':'conversation';
 layoutMode=next;updatePane();
 if(current)renderHistory({focus:wasInHistory&&conversationVisible()});
 if(!conversationVisible()&&focused?.closest('#conversation'))focusChat();
}
layoutControl.addEventListener('change',()=>{
 layoutPreference=layoutControl.value;writePreference('layout',layoutPreference);updateLayout();say('設定已儲存');
});
layoutQuery.addEventListener('change',updateLayout);
updatePane();

function updateUploadLimit(){
 if(!adapter){$('uploadLimit').textContent='';return;}
 $('uploadLimit').textContent=t('Telegram 帳號上傳上限：{size} MiB',{size:new Intl.NumberFormat(getLocale()).format(adapter.uploadLimit/(1024*1024))});
}
const dialogName=d=>d?.isSelf?t('我的收藏'):adapter?.demo?t(d?.name||'聊天'):(d?.name||t('聊天'));
const chatSeparator=()=>getLocale().startsWith('zh')?'，':', ';
const dialogTitle=d=>[dialogName(d),...dialogBadges(d,t,{includeUnread:false})].filter(Boolean).join(chatSeparator());
function refreshLocaleUI(){
 applyStaticLocale();renderCountries();updateAppConfigStatus();updateUploadLimit();
 $('langPackStatus').textContent=t('本機語言包');$('soundStatus').textContent='';
 $('logout').textContent=t(adapter?.demo?'離開示範':'登出 Telegram');
 $('send').textContent=t(editId?'儲存編輯':'傳送');
 if(adapter?.demo)$('account').textContent=t(adapter.account);
 $('conversationTitle').textContent=current?dialogTitle(currentChat()):t('請選擇聊天');
 if(adapter){renderChats();if(current)renderHistory();}
 if(replyTo){const m=history.find(x=>x.id===replyTo);if(m)$('replyInfo').textContent=t('回覆 {sender}：{text}',{sender:m.out?t('我'):m.sender,text:m.text||m.file?.name||t('訊息')});}
 else if(editId)$('replyInfo').textContent=t('編輯自己的訊息');
 for(const id of ['apiId','apiHash','phone','messageText','attachment'])if($(id).dataset.errorKey)$(id+'Error').textContent=t($(id).dataset.errorKey);
}
async function syncOfficialLanguage(){
 const lang=LANGUAGES.find(x=>x.code===getLocale()),a=adapter,gen=++localeGeneration;
 if(!a?.langpack||!lang)return;
 try{const strings=await a.langpack(lang.telegramCode,OFFICIAL_KEYS);if(gen!==localeGeneration||a!==adapter||getLocale()!==lang.code)return;if(strings?.length&&applyOfficialStrings(strings,lang.code)>0){refreshLocaleUI();$('langPackStatus').textContent=t('Telegram 官方詞彙已同步');}}catch{} // fallback stays entirely local
}
language.addEventListener('change',()=>{
 languagePreference=language.value;writePreference('language',languagePreference);localeGeneration++;
 setLocale(languagePreference==='auto'?chooseLocale(navigator.languages||[navigator.language]):languagePreference);refreshLocaleUI();say('設定已儲存');syncOfficialLanguage();
});
const say=(key,vars)=>{const s=t(key,vars);if($('status').textContent!==s)$('status').textContent=s};
function fieldError(id,message){const f=$(id),p=$(id+'Error');if(message){f.setAttribute('aria-invalid','true');f.dataset.errorKey=message;p.textContent=t(message);}else{f.removeAttribute('aria-invalid');delete f.dataset.errorKey;p.textContent='';}}
function clearFieldErrors(...ids){for(const id of ids)fieldError(id,'');}
for(const id of ['apiId','apiHash','phone','messageText','attachment'])$(id).addEventListener(id==='attachment'?'change':'input',()=>clearFieldErrors(id));
const error=s=>{$('error').textContent=t(s)};
const fail=e=>error('操作未完成。請檢查連線、權限或 Telegram 狀態，再重試。'); // do not echo auth/phone/session material
const button=(text,click)=>{const b=document.createElement('button');b.type='button';b.textContent=t(text);b.addEventListener('click',click);return b};
const findMsg=()=>history.find(m=>String(m.id)===selectedMessage);
const currentChat=()=>dialogs.find(d=>d.id===current)||(currentDetails?.id===current?currentDetails:null);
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
 const headings=[...$('history').querySelectorAll('.message-focus[data-id]')];
 let target;
 for(const heading of headings){const selected=heading.dataset.id===selectedMessage;heading.parentElement.classList.toggle('is-current',selected);if(selected)target=heading;}
 if(focus&&target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 const i=history.findIndex(m=>String(m.id)===selectedMessage);
 $('selectionStatus').textContent=i<0?t('沒有訊息'):t('已選取第 {index} 則，共 {total} 則已載入',{index:i+1,total:history.length});
 $('prev').disabled=i<0;$('next').disabled=i<0||i>=history.length-1;$('actions').disabled=i<0;
}
function queueRead(mid){if(!adapter||!current||adapter.demo||!Number.isInteger(mid))return;const id=current,a=adapter;if(mid<=(lastRead.get(id)||0))return;clearTimeout(readTimer);readTimer=setTimeout(async()=>{if(adapter!==a||current!==id)return;try{if(await a.markRead(id,mid)===false)return;lastRead.set(id,mid);noteDialogRead(currentChat(),mid);renderChats()}catch{}},400);}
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
 if(current){const title=dialogTitle(currentChat());if($('conversationTitle').textContent!==title)$('conversationTitle').textContent=title;}
 const f=$('filter').value.toLowerCase().trim(), list=$('chatList');
 const filtered=dialogs.filter(d=>dialogName(d).toLowerCase().includes(f));
 const oldFocus=document.activeElement?.closest('#chatList button')?.dataset.id;
 selectedChat=stableSelection(filtered,selectedChat,false);
 const oldRows=new Map([...list.querySelectorAll('button[data-id]')].map(b=>[b.dataset.id,b.parentElement]));
 list.querySelectorAll('li:not(:has(button[data-id]))').forEach(n=>n.remove());let cursor=list.firstElementChild;
 for(const d of filtered){let li=oldRows.get(d.id),b=li?.querySelector('button');if(li){oldRows.delete(d.id)}else{li=document.createElement('li');li.setAttribute('role','listitem');b=button('',()=>openChat(d.id));b.dataset.id=d.id;b.addEventListener('focus',()=>chooseChat(d.id));li.append(b)}
 
 const type=t(d.type==='group'?'群組':d.type==='channel'?'頻道':'個人聊天');
 const label=[dialogName(d),type,...dialogBadges(d,t),current===d.id?t('目前開啟的聊天'):''].filter(Boolean).join(chatSeparator());if(b.textContent!==label)b.textContent=label; b.removeAttribute('aria-label');
 b.setAttribute('aria-controls','conversation');b.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown Home End ArrowRight Enter');
 if(li!==cursor)list.insertBefore(li,cursor);cursor=li.nextElementSibling;}
 for(const li of oldRows.values())li.remove();
 setRoving(list,selectedChat,!!oldFocus&&document.activeElement?.dataset.id!==selectedChat);
 const count=filtered.length; $('chatCount').textContent=count?t('顯示 {count} 個聊天',{count}):t('沒有符合的聊天');
 if(!count){const li=document.createElement('li');li.textContent=t('沒有符合的聊天');list.append(li)}
}
function renderHistory({focus=false}={}){
 const focusedRow=document.activeElement?.closest('#history li');
 const oldFocus=focusedRow?.querySelector('.message-focus[data-id]')?.dataset.id;
 const focusedControl=document.activeElement;
 selectedMessage=stableSelection(history,selectedMessage,true);
 const list=$('history'),oldRows=new Map([...list.querySelectorAll('.message-focus[data-id]')].map(h=>[h.dataset.id,h.parentElement]));
 let cursor=list.firstElementChild;
 for(const [index,m] of history.entries()){
  const id=String(m.id),label=msgLabel(m);let row=oldRows.get(id);
  if(row)oldRows.delete(id);else{row=document.createElement('li');row.setAttribute('role','listitem');}
  if(row.dataset.mode!==layoutMode){
   row.dataset.mode=layoutMode;row.replaceChildren();
   const primary=document.createElement(mobile()?'button':'h3');primary.className='message-focus';primary.dataset.id=id;primary.tabIndex=0;
   primary.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown Home End PageUp PageDown Shift+F10 Enter Escape ArrowLeft ArrowRight');
   const open=()=>{if(!primary.isConnected)return;primary.focus({preventScroll:true});chooseMsg(id);showActions(primary);};
   if(mobile()){
    primary.type='button';primary.setAttribute('aria-haspopup','dialog');
    const gesture=createLongPress(open);
    primary.addEventListener('pointerdown',e=>gesture.down(e));
    primary.addEventListener('pointermove',e=>gesture.move(e));
    primary.addEventListener('pointerup',e=>gesture.up(e));
    primary.addEventListener('pointercancel',()=>gesture.cancel());
    primary.addEventListener('pointerleave',()=>gesture.cancel());
    primary.addEventListener('contextmenu',e=>gesture.context(e));
    primary.addEventListener('click',e=>gesture.click(e));
   }else{
    primary.addEventListener('click',()=>chooseMsg(id,true));
    primary.addEventListener('contextmenu',e=>{e.preventDefault();open();});
   }
   primary.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});
   row.append(primary);
   if(!mobile()){
    const options=button('訊息選項',()=>{chooseMsg(id);showActions(options)});options.className='message-options';options.setAttribute('aria-haspopup','dialog');
    options.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});
    options.addEventListener('contextmenu',e=>{e.preventDefault();options.focus();chooseMsg(id);showActions(options)});
    row.append(options);
   }
  }
  const primary=row.querySelector('.message-focus'),options=row.querySelector('.message-options');
  if(primary.textContent!==label)primary.textContent=label;
  if(options){options.textContent=t('訊息選項');options.setAttribute('aria-label',t('訊息選項，第 {index} 則',{index:index+1}));}
  // Media and quote controls are sibling native controls, never nested in
  // the message activation target. Text-only messages take one swipe on mobile.
  let download=row.querySelector('.message-download');
  if(canDownload(m)){
   if(!download){
    download=button('',async()=>{const currentMessage=history.find(x=>String(x.id)===id);try{await downloadMessage(currentMessage)}catch(e){fail(e)}});
    download.className='message-download';download.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.append(download);
   }
   const downloadLabel=t('下載 {filename}',{filename:m.file.name});if(download.textContent!==downloadLabel)download.textContent=downloadLabel;
  }else download?.remove();
  let original=row.querySelector('.message-original');
  if(canJumpToOriginal(m,history)){
   if(!original){
    original=button('前往原始訊息',()=>{const currentMessage=history.find(x=>String(x.id)===id);if(canJumpToOriginal(currentMessage,history))chooseMsg(currentMessage.replyTo,true)});
    original.className='message-original';original.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.append(original);
   }
   original.textContent=t('前往原始訊息');
  }else original?.remove();
  if(download&&original&&download.nextElementSibling!==original)row.insertBefore(download,original);
  // Keep link targets independent of the message activation item, including
  // on touch layouts; show destination host for disguised text URLs.
  const existingLinks=[...row.querySelectorAll('a.message-link')];
  const links=m.links||[];
  for(const [index,link] of links.entries()){
   let a=existingLinks[index];
   if(!a){a=document.createElement('a');a.className='message-link';a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.append(a)}
   a.href=link.url;a.textContent=t('開啟連結 {label}（{host}，新分頁）',{label:link.label,host:link.host});
  }
  existingLinks.slice(links.length).forEach(a=>a.remove());
  if(row!==cursor)list.insertBefore(row,cursor);cursor=row.nextElementSibling;
 }
 for(const row of oldRows.values())row.remove();
 if(selectedMessage!==null)chooseMsg(selectedMessage,conversationVisible()&&(focus||(!!oldFocus&&(!focusedControl?.isConnected||oldFocus!==selectedMessage))));
 else {$('selectionStatus').textContent=t('沒有訊息');$('prev').disabled=$('next').disabled=$('actions').disabled=true;}
}
async function refreshChats(){
 const a=adapter;if(!a)return;
 const folder=chatFolder,request=++chatRefreshGeneration;const result=await a.dialogs(chatLimit,folder);if(a!==adapter||request!==chatRefreshGeneration)return;
 // Keep Saved Messages reachable even if not among loaded dialogs.
 if(folder===0&&!result.some(d=>d.isSelf)&&a.savedDialog){try{const saved=await a.savedDialog();if(saved)result.push(saved)}catch{}}
 if(a!==adapter||request!==chatRefreshGeneration)return;dialogs=result;if(current){currentDetails=dialogs.find(d=>d.id===current)||currentDetails;}renderChats();
}
async function switchChatFolder(folder){
 if(busy||!adapter||folder===chatFolder)return;
 const prior=chatFolder;chatFolder=folder;chatLimit=50;selectedChat=null;
 $('archiveChats').setAttribute('aria-pressed',String(folder===1));$('filter').value='';setPane('chats');
 try{await refreshChats();if(chatFolder===folder){focusChat();say(folder===1?'已開啟封存的聊天室':'已載入聊天列表')}}
 catch(e){chatFolder=prior;$('archiveChats').setAttribute('aria-pressed',String(prior===1));fail(e)}
}
async function openSaved(){
 if(busy||!adapter)return;
 try{
  const a=adapter;if(chatFolder===1){await switchChatFolder(0);if(a!==adapter||chatFolder!==0)return;}
  let saved=dialogs.find(d=>d.isSelf);if(!saved&&a.savedDialog){saved=await a.savedDialog();if(a!==adapter)return;if(saved){dialogs.push(saved);renderChats()}}
  if(saved){$('filter').value='';renderChats();await openChat(saved.id)}else say('找不到聊天');
 }catch(e){fail(e)}
}
const drafts=new Map();
function saveDraft(){if(current)drafts.set(current,{text:$('messageText').value,replyTo,editId});}
function restoreDraft(){
 const d=drafts.get(current);if(!d)return;$('messageText').value=d.text;
 if(d.editId&&history.some(m=>m.id===d.editId&&m.out)){editId=d.editId;$('send').textContent=t('儲存編輯');$('replyInfo').hidden=false;$('replyInfo').textContent=t('編輯自己的訊息');$('cancelReply').hidden=false}
 else if(d.replyTo){const m=history.find(m=>m.id===d.replyTo);if(m){replyTo=m.id;$('replyInfo').hidden=false;$('replyInfo').textContent=t('回覆 {sender}：{text}',{sender:m.out?t('我'):m.sender,text:m.text||m.file?.name||t('訊息')});$('cancelReply').hidden=false}}
}
function clearReply(){replyTo=null;editId=null;$('replyInfo').hidden=true;$('replyInfo').textContent='';$('cancelReply').hidden=true;$('send').textContent=t('傳送')}
function merge(list){const map=new Map(history.map(m=>[m.id,m]));for(const m of list)map.set(m.id,m);history=[...map.values()].sort((a,b)=>a.id-b.id)}
async function loadSponsors(id,gen){
 sponsorObserver?.disconnect();$('sponsors').replaceChildren();$('sponsors').hidden=true;
 if(!adapter.sponsors||dialogs.find(x=>x.id===id)?.type!=='channel')return;
 const ads=await adapter.sponsors(id);
 if(gen!==generation)return;
 sponsorObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&entry.intersectionRatio>.5){const ad=ads[Number(entry.target.dataset.ad)];sponsorObserver.unobserve(entry.target);adapter.viewSponsor(ad).catch(()=>say('贊助訊息顯示回報失敗'));}},{threshold:.5});
 $('sponsors').hidden=!ads.length;ads.forEach((ad,i)=>{const card=document.createElement('section');card.dataset.ad=i;const h=document.createElement('h3');h.textContent=t('贊助訊息：{name}',{name:ad.title});const p=document.createElement('p');p.textContent=ad.message;card.append(h,p);let safe;try{const u=new URL(ad.url);if(u.protocol==='https:'||u.protocol==='http:')safe=u.href;}catch{}if(safe){const a=document.createElement('a');a.href=safe;a.target='_blank';a.rel='noopener noreferrer';a.textContent=(ad.buttonText||t('開啟'))+t('（新分頁）');a.addEventListener('click',()=>adapter.clickSponsor(ad).catch(()=>{}));card.append(a)}$('sponsors').append(card);sponsorObserver.observe(card)});
}
async function openChat(id){
 if(busy)return;
 if(current===id&&!$('conversationControls').hidden){setPane('conversation');focusHistory();return;}
 if(current&&current!==id&&$('attachment').files.length){say('請先傳送或移除目前選取的附件，再切換聊天室。');$('attachment').focus();return;}
 if(current&&current!==id&&!$('conversationControls').hidden)saveDraft();
 current=id;currentDetails=dialogs.find(d=>d.id===id)||currentDetails;setPane('conversation');chooseChat(id);const gen=++generation;clearReply();$('messageText').value='';$('attachment').value='';history=[];selectedMessage=null;clearFieldErrors('messageText','attachment');$('conversationTitle').textContent=dialogTitle(currentChat());$('conversationControls').hidden=true;$('conversation').setAttribute('aria-busy','true');say('正在載入聊天…');error('');
 try{
  // Do not open a broadcast channel unless its sponsored messages can also be retrieved.
  await loadSponsors(id,gen);if(gen!==generation)return;
  const result=await adapter.messages(id);if(gen!==generation)return;
  history=result;const openedDialog=currentChat();if(openedDialog&&history.length&&history.at(-1).id>=(openedDialog.latest?.id||0)){openedDialog.latest={id:history.at(-1).id,out:!!history.at(-1).out};}restoreDraft(); $('conversation').removeAttribute('aria-busy');$('conversationControls').hidden=false;renderHistory({focus:conversationVisible()});
  if(!history.length&&conversationVisible())$('messageText').focus();
  say('已開啟 {name}，{count} 則訊息',{name:$('conversationTitle').textContent,count:history.length});
  if(history.length&&conversationVisible()){const mark=await adapter.markRead(id,history.at(-1).id);if(mark!==false)lastRead.set(id,history.at(-1).id);if(mark!==false&&gen===generation){noteDialogRead(currentChat(),history.at(-1).id);renderChats();}}
 }catch(e){if(gen===generation){$('conversation').removeAttribute('aria-busy');fail(e);if(conversationVisible())$('conversationTitle').focus();}}
}
async function refreshHistory(){if(!current||busy)return;const gen=generation,id=current;try{const result=await adapter.messages(id);if(gen!==generation)return;merge(result);renderHistory();say('已重新整理訊息');}catch(e){fail(e)}}
async function older(step=false){if(!current||busy||!history.length||loadingOlder)return;loadingOlder=true;const gen=generation,id=current,before=history[0].id;try{const result=await adapter.messages(id,before);if(gen!==generation)return;merge(result);renderHistory();if(step===true&&selectedMessage===String(before)&&document.activeElement?.closest('#history')){const pos=history.findIndex(x=>x.id===before);if(pos>0)chooseMsg(history[pos-1].id,true);}say(result.length?'已載入 {count} 則較舊訊息':'無更多較舊訊息',{count:result.length});}catch(e){fail(e)}finally{loadingOlder=false}}
function moveMessage(delta){const i=history.findIndex(m=>String(m.id)===selectedMessage);const m=history[i+delta];if(m)chooseMsg(m.id,true);else if(delta<0&&i===0){focusHistory();older(true)}}
function focusCompose(){if(current)setPane('conversation');$('messageText').focus()}
function focusChat(){setPane('chats');if(selectedChat)setRoving($('chatList'),selectedChat,true);else $('filter').focus()}
function focusHistory(){if(current)setPane('conversation');if(selectedMessage)chooseMsg(selectedMessage,true);else focusCompose()}
function progress(v){$('transferWrap').hidden=false;let n=Math.max(0,Math.min(100,Math.round(v*100)));if(!Number.isFinite(n))return;$('transfer').value=n;$('transferText').textContent=n+'%';const bucket=Math.floor(n/10);if(bucket>lastProgressBucket){lastProgressBucket=bucket;say('傳輸進度 {percent}%',{percent:bucket*10})}}
let transferController=null,completeUpload=false;
function startTransfer(){transferController=new AbortController();completeUpload=false;$('cancelTransfer').disabled=false;progress(0);return transferController.signal;}
$('cancelTransfer').addEventListener('click',()=>{transferController?.abort();$('cancelTransfer').disabled=true;say('正在取消傳輸…')});
function finishTransfer(){const focused=document.activeElement===$('cancelTransfer');$('transferWrap').hidden=true;lastProgressBucket=-1;transferController=null;completeUpload=false;if(focused){if(current&&selectedMessage)focusHistory();else focusCompose();}}
function confirmAction(title,description,acceptLabel){return new Promise(resolve=>{const d=$('confirmDialog'),opener=document.activeElement;let confirmed=false;$('confirmTitle').textContent=t(title);$('confirmDescription').textContent=t(description);$('acceptConfirm').textContent=t(acceptLabel);const cancel=()=>d.close(),accept=()=>{confirmed=true;d.close()};$('cancelConfirm').addEventListener('click',cancel,{once:true});$('acceptConfirm').addEventListener('click',accept,{once:true});d.addEventListener('close',()=>{$('cancelConfirm').removeEventListener('click',cancel);$('acceptConfirm').removeEventListener('click',accept);if(opener?.isConnected)opener.focus();resolve(confirmed)},{once:true});d.showModal();$('cancelConfirm').focus()})}
async function downloadMessage(m){
 if(busy||!adapter||!canDownload(m))return;
 const filename=sanitizeFilename(m.file.name),large=requiresSavePicker(m.file.size);
 if(large&&typeof window.showSaveFilePicker!=='function'){error('此瀏覽器不支援大型檔案直接儲存。請使用支援檔案儲存選擇器的瀏覽器再試。');return;}
 busy=true;let writer;
 try{
  // Invoke native picker within the initiating click/keyboard activation.
  if(large){const handle=await window.showSaveFilePicker({suggestedName:filename});writer=await handle.createWritable();}
  const signal=startTransfer();
  if(writer){
   await adapter.download(m,progress,{write:bytes=>writer.write(bytes),signal});await writer.close();writer=null;
  }else{
   const blob=await adapter.download(m,progress,{signal});if(signal.aborted)throw new DOMException('Aborted','AbortError');
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  say('已完成下載');
 }catch(e){
  if(writer)await writer.abort().catch(()=>{});
  if(transferController?.signal.aborted||e?.name==='AbortError'){say('傳輸已取消');return;}
  throw e;
 }finally{busy=false;finishTransfer()}
}
function closeActions(){if($('actionsDialog').open)$('actionsDialog').close()}
function showActions(opener){
 const m=findMsg();if(!m||$('actionsDialog').open)return;
 const id=current;actionOpener=opener;$('actionSummary').textContent=msgLabel(m);const buttons=$('actionButtons');buttons.replaceChildren();
 const action=(label,fn)=>buttons.append(button(label,async()=>{closeActions();try{await fn()}catch(e){fail(e)}}));
 action('回覆',()=>{editId=null;replyTo=m.id;$('replyInfo').hidden=false;$('replyInfo').textContent=t('回覆 {sender}：{text}',{sender:m.out?t('我'):m.sender,text:m.text||m.file?.name||t('訊息')});$('cancelReply').hidden=false;focusCompose()});
 if(m.out&&m.text)action('編輯',()=>{replyTo=null;editId=m.id;$('messageText').value=m.text;$('replyInfo').hidden=false;$('replyInfo').textContent=t('編輯自己的訊息');$('cancelReply').hidden=false;$('send').textContent=t('儲存編輯');focusCompose()});
 if(!m.restricted&&adapter.forwardToSaved&&!currentChat()?.isSelf)action('轉傳至我的收藏',async()=>{await adapter.forwardToSaved(id,m.id);say('已轉傳至我的收藏')});
 if(!m.restricted&&m.text)action('複製文字',async()=>{await navigator.clipboard.writeText(m.text);say('已複製')});
 if(canDownload(m))action(t('下載 {filename}',{filename:m.file.name}),()=>downloadMessage(m));
 if(m.out)action('刪除自己的訊息',async()=>{if(!await confirmAction('刪除訊息？','不同聊天類型的刪除可能同時影響其他成員。','確認刪除'))return;await adapter.remove(id,m.id);if(current===id){history=history.filter(x=>x.id!==m.id);const d=currentChat();if(d?.latest?.id===m.id){const last=history.at(-1);d.latest=last?{id:last.id,out:!!last.out}:null;renderChats();}renderHistory({focus:true});say('已刪除訊息')}});
 $('actionsDialog').showModal();buttons.querySelector('button')?.focus();
}
$('actionsDialog').addEventListener('close',()=>{if(document.activeElement===document.body){if(actionOpener?.isConnected)actionOpener.focus();else if(conversationVisible()&&selectedMessage)chooseMsg(selectedMessage,true);}});
$('closeActions').addEventListener('click',closeActions);
$('chatList').addEventListener('keydown',e=>movement($('chatList'),e,chooseChat,(e,b)=>{if(e.key==='ArrowRight'){e.preventDefault();openChat(b.dataset.id)}}));
$('history').addEventListener('keydown',e=>{
 const heading=e.target.closest('#history li')?.querySelector('.message-focus[data-id]');
 if(!heading||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
 if(e.target===heading){
  movement($('history'),e,chooseMsg,(e,b)=>{if(e.key==='Enter'||(mobile()&&e.key===' ')||(e.shiftKey&&e.key==='F10')||e.key==='ContextMenu'){e.preventDefault();showActions(b)}else if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();focusCompose()}else if(e.key==='ArrowLeft'){e.preventDefault();focusChat()}});
 }else if(e.target.matches('button')){
  if(e.target.classList.contains('message-options')&&((e.shiftKey&&e.key==='F10')||e.key==='ContextMenu')){e.preventDefault();showActions(e.target)}
  else if(e.key==='Escape'){e.preventDefault();chooseMsg(heading.dataset.id,true)}
 }
});
let chatMenuOpener=null;
function showChatMenu(){
 const d=currentChat(),modal=$('chatMenuDialog');if(!d||!adapter||busy||modal.open||$('conversationControls').hidden)return;
 const id=d.id,a=adapter,menu=$('chatMenuButtons');menu.replaceChildren();chatMenuOpener=document.activeElement;
 const action=(label,fn)=>menu.append(button(label,async()=>{modal.close();try{await fn()}catch(e){fail(e)}}));
 if(a.setPinned)action(d.pinned?'取消置頂聊天室':'置頂聊天室',async()=>{
  const next=!d.pinned;await a.setPinned(id,next);d.pinned=next;try{await refreshChats()}catch{}say(d.pinned?'聊天室已置頂':'聊天室已取消置頂');
 });
 if(a.setArchived&&!d.isSelf)action(d.archived?'取消封存聊天室':'封存聊天室',async()=>{
  const next=!d.archived;await a.setArchived(id,next);d.archived=next;try{await refreshChats()}catch{}say(d.archived?'聊天室已封存':'聊天室已取消封存');
 });
 action('前往最新訊息',()=>history.length?chooseMsg(history.at(-1).id,true):focusCompose());
 action('前往輸入框',focusCompose);
 action('重新整理',refreshHistory);
 modal.showModal();menu.querySelector('button')?.focus();
}
$('chatMenuBtn').addEventListener('click',showChatMenu);
$('closeChatMenu').addEventListener('click',()=>$('chatMenuDialog').close());
$('chatMenuDialog').addEventListener('close',()=>{if(document.activeElement===document.body&&chatMenuOpener?.isConnected)chatMenuOpener.focus()});
$('savedMessages').addEventListener('click',openSaved);
$('archiveChats').addEventListener('click',()=>switchChatFolder(chatFolder===1?0:1));
$('refreshChats').addEventListener('click',async()=>{try{await refreshChats();say($('chatCount').textContent)}catch(e){fail(e)}});
document.addEventListener('keydown',e=>{
 if(!adapter||busy)return;
 const command=shortcutCommand(e,{inModal:!!document.querySelector('dialog[open]'),inInput:!!e.target.closest?.('input,textarea,select,[contenteditable=true]')});
 if(!command)return;
 e.preventDefault();
 if(command==='saved'){openSaved();return}
 if(command==='archive'){switchChatFolder(chatFolder===1?0:1);return}
 if(command==='chatMenu'){showChatMenu();return}
 if(command==='filter'){setPane('chats');$('filter').focus();$('filter').select();return}
 const list=dialogs.filter(d=>dialogName(d).toLowerCase().includes($('filter').value.toLowerCase().trim()));
 const id=command==='firstChat'?list[0]?.id:command==='lastChat'?list.at(-1)?.id:adjacentChat(list,current||selectedChat,command==='previousChat'?-1:1);
 if(id)openChat(id);
});
$('filter').addEventListener('input',()=>{renderChats();clearTimeout(filterTimer);filterTimer=setTimeout(()=>say($('chatCount').textContent),250)});
$('moreChats').addEventListener('click',async()=>{chatLimit+=50;try{await refreshChats();say('已載入 {count} 個聊天',{count:dialogs.length})}catch(e){fail(e)}});
$('prev').addEventListener('click',()=>moveMessage(-1));$('next').addEventListener('click',()=>moveMessage(1));$('actions').addEventListener('click',()=>showActions($('actions')));$('older').addEventListener('click',older);$('refresh').addEventListener('click',refreshHistory);
$('backChats').addEventListener('click',focusChat);$('toLast').addEventListener('click',()=>history.length?chooseMsg(history.at(-1).id,true):focusCompose());$('toCompose').addEventListener('click',focusCompose);
$('cancelReply').addEventListener('click',()=>{clearReply();focusCompose()});
$('messageText').addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();focusHistory()}else if(e.key==='Enter'&&e.ctrlKey){e.preventDefault();$('composer').requestSubmit()}});
$('composer').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!adapter||!current)return;const text=$('messageText').value,file=$('attachment').files[0],id=current,gen=generation;
 clearFieldErrors('messageText','attachment');error('');if(!text.trim()&&!file){fieldError('messageText','請輸入訊息或選擇附件。');say('訊息未傳送：請輸入文字或選擇附件。');focusCompose();return;}
 if(file?.size>adapter.uploadLimit){fieldError('attachment','附件不可超過 Telegram 帳號的上傳上限。');$('attachment').focus();return}
 if(file&&file.size===0){fieldError('attachment','無法傳送空白檔案。');$('attachment').focus();return}
 if(editId&&file){fieldError('attachment','此版不支援編輯時附加檔案。請移除附件。');$('attachment').focus();return}
 busy=true;$('send').disabled=true;error('');
 try{const signal=file?startTransfer():undefined;const wasEditing=!!editId;const m=editId?await adapter.edit(id,editId,text):await adapter.send(id,text,file,replyTo,value=>{progress(value);if(value>=1){completeUpload=true;$('cancelTransfer').disabled=true;}},signal);if(!wasEditing&&gen===generation){noteDialogMessage(currentChat(),m,{visible:true});renderChats();}if(gen===generation){merge([m]);renderHistory();$('messageText').value='';$('attachment').value='';clearReply();drafts.delete(id);say('訊息已傳送或更新');if(!wasEditing)sounds.play('sent');focusCompose();}}catch(e){if(transferController?.signal.aborted&&!completeUpload)say('傳輸已取消');else fail(e)}finally{busy=false;$('send').disabled=false;finishTransfer();}
});
function announceIncoming(){incomingCount++;clearTimeout(incomingTimer);incomingTimer=setTimeout(()=>{say('收到 {count} 則新訊息，焦點未移動',{count:incomingCount});incomingCount=0},500)}
async function begin(a){adapter=a;updateUploadLimit();setPane('chats');$('welcome').hidden=true;$('app').hidden=false;$('account').textContent=a.demo?t(a.account):a.account;$('logout').textContent=t(a.demo?'離開示範':'登出 Telegram');unsubscribe=a.subscribe((id,m)=>{const d=dialogs.find(d=>d.id===id)||(current===id?currentChat():null);const visible=id===current&&conversationVisible();
 const isNew=noteDialogMessage(d,m,{visible});if(isNew)renderChats();
 if(id===current){merge([m]);renderHistory();if(isNew&&!m.out){announceIncoming();if(!m.silent&&!d?.muted)sounds.play(visible?'received':'notification');}}
 else if(d&&isNew&&!m.out){announceIncoming();if(!m.silent&&!d.muted)sounds.play('notification');}
 },(id,patch)=>{const d=dialogs.find(x=>x.id===id)||(current===id?currentChat():null);if(applyDialogPatch(d,patch)){renderChats();if(current===id&&d.type==='user'&&!d.isSelf&&!d.bot&&Number.isInteger(patch.readOutboxMaxId)){for(const m of history)if(m.out&&m.id<=patch.readOutboxMaxId)m.read=true;renderHistory();}}});await refreshChats();say('已載入聊天列表');if(selectedChat)focusChat();else $('filter').focus();syncOfficialLanguage();}
$('demoBtn').addEventListener('click',async()=>{try{await begin(demoAdapter())}catch(e){fail(e)}});
function ask(label,type='password'){return new Promise((resolve,reject)=>{const d=$('authDialog'),form=$('authStep'),input=$('authValue');$('authLabel').textContent=t(label);input.type=type;input.value='';let finished=false;function cleanup(){form.removeEventListener('submit',submit);d.removeEventListener('cancel',cancel);$('cancelAuth').removeEventListener('click',cancel);input.value='';if(d.open)d.close()}function submit(e){e.preventDefault();if(finished)return;finished=true;const val=input.value;cleanup();resolve(val)}function cancel(e){e.preventDefault();if(finished)return;finished=true;cleanup();reject(Error('AUTH_USER_CANCEL'))}form.addEventListener('submit',submit);d.addEventListener('cancel',cancel);$('cancelAuth').addEventListener('click',cancel);d.showModal();input.focus()})}
$('login').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const manual=!!($('apiId').value.trim()||$('apiHash').value.trim())||!deploymentConfig;const credentials={apiId:manual?Number($('apiId').value):deploymentConfig.apiId,apiHash:manual?$('apiHash').value.trim():deploymentConfig.apiHash,phone:normalizePhone($('phone').value,country.value)};clearFieldErrors('apiId','apiHash','phone');error('');const invalid=[];if(!Number.isSafeInteger(credentials.apiId)||credentials.apiId<=0||credentials.apiId>2147483647){$('apiSettings').open=true;fieldError('apiId','請輸入有效的正整數 API ID。');invalid.push('apiId')}if(!/^[0-9a-fA-F]{32}$/.test(credentials.apiHash)){$('apiSettings').open=true;fieldError('apiHash','請輸入 32 個十六進位字元。');invalid.push('apiHash')}if(!credentials.phone){fieldError('phone','請確認所選國家及電話號碼，或輸入完整國際號碼。');invalid.push('phone')}if(invalid.length){say('登入表單有 {count} 個欄位需要修正。',{count:invalid.length});$(invalid[0]).focus();return}busy=true;$('loginBtn').disabled=true;error('');say('開始與 Telegram 連線…');try{const {connectTelegram}=await import('./telegram.js');const a=await connectTelegram({...credentials,langCode:LANGUAGES.find(x=>x.code===getLocale())?.telegramCode||'en'},ask,()=>error('Telegram 拒絕登入或驗證失敗'));restoreLogin();await begin(a)}catch(e){try{if(adapter)await adapter.logout()}catch{}adapter=null;fail(e);$('loginBtn').disabled=false;$('loginBtn').focus()}finally{credentials.apiHash=credentials.phone='';busy=false;$('loginBtn').disabled=false}});
$('logout').addEventListener('click',async()=>{if(busy)return;if(!adapter.demo&&!await confirmAction('登出 Telegram？','撤銷本頁的 Telegram 登入工作階段。','確認登出'))return;busy=true;try{await adapter.logout();unsubscribe?.();sponsorObserver?.disconnect();sounds.stop();localeGeneration++;adapter=null;setLocale(getLocale());applyStaticLocale();$('langPackStatus').textContent=t('本機語言包');clearTimeout(readTimer);clearTimeout(incomingTimer);clearTimeout(filterTimer);incomingCount=0;lastRead.clear();drafts.clear();chatFolder=0;chatRefreshGeneration++;$('archiveChats').setAttribute('aria-pressed','false');dialogs=[];history=[];current=selectedChat=selectedMessage=null;currentDetails=null;setPane('chats');generation++;$('history').replaceChildren();$('chatList').replaceChildren();$('sponsors').replaceChildren();$('conversationControls').hidden=true;$('conversationTitle').textContent=t('請選擇聊天');$('messageText').value='';$('attachment').value='';$('filter').value='';clearReply();restoreLogin();$('app').hidden=true;$('welcome').hidden=false;say('已離開');$('demoBtn').focus()}catch(e){fail(e);say('遠端登出失敗：請在 Telegram 的裝置設定撤銷該工作階段。')}finally{busy=false}});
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
