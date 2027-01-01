import {createSecretUI} from './secret-chat/ui.mjs';
import {eligibleSecretTarget} from './secret-chat/engine.mjs';
import {DEFAULT_SPONSOR_DISPLAY,normalizeSponsorDisplay,shouldLoadSponsors,sponsorsInMessageNavigation} from './sponsor-display.mjs';
import {createSponsoredSettingsUI} from './sponsored-settings.mjs';
import {sponsorLink} from './sponsor-link.mjs';
import {sponsorViewWatch} from './sponsor-view.mjs';
import {sponsorVideo} from './sponsored-messages.mjs';
import {createVideoPlayer} from './video-player.mjs';
import {createVideoStreams} from './video-stream.mjs';
import {createAudioPlayer,isAudioMessage} from './audio-player.mjs';
import {createSponsorReportUI,sponsorInfo,sponsorText,sponsorTitle} from './sponsor-ui.mjs';
import {createDraftSync} from './draft-sync.mjs';
import {createTabOwnership} from './tab-ownership.mjs';
import {createForumUI} from './forum-ui.mjs';
import {createComposerDrafts,ordinaryDraft} from './composer-draft.mjs';
import {snapshotEntities,getEditEntities,remapComposeEntities,applyComposeFormat,clearComposeStyles} from './composer-entities.mjs';
import {createReactionUI} from './reaction-ui.mjs';
import {reactionCanOpen} from './message-reactions.mjs';
import {createPollUI} from './poll-ui.mjs';
import {createSendAttempt,runSendAttempt,canRetrySend,reviewSend} from './reliable-send.mjs';
import {createShortcutSettings} from './shortcut-settings.mjs';
import {createLocalLock} from './local-lock.mjs';
import {installSelectNavigation,chatLetterKey,nextChatByLetter,installActionNavigation} from './list-keyboard.mjs';
import {createDiscoveryUI} from './discovery-ui.mjs';
import {createBatchUI} from './batch-ui.mjs';
import {sortedRecentDialogs,focusReadTarget,MAX_RECONCILE_MESSAGES} from './live-sync.mjs';
import {MAX_ATTACHMENTS,attachmentError,sendAttachmentBatch} from './attachment-batch.mjs';
import {contextMenuShortcut,keyboardContextMenuEvent} from './context-menu.mjs';
import {publicMessageText,ownEditText} from './message-spoilers.mjs';
import {renderMessageSpoiler} from './message-spoiler-ui.mjs';
import {renderRichMessage} from './rich-message.mjs';
import {normalizeChatEntry,unreadSnapshot,unreadBoundary} from './chat-entry.mjs';
import {composerFieldName} from './composer-name.mjs';
import {createPinUI} from './message-pin-ui.mjs';
import {pinScopes} from './message-pin.mjs';
import {createChatSearchUI} from './chat-search-ui.mjs';
import {afterDeletion,deleteShortcut,isDeletionForChat} from './message-delete.mjs';
import {createChatExportUI} from './chat-export-ui.mjs';
import {hasUnread,boundedReplyContext,mergeMessageWindow} from './chat-actions.mjs';
import {eligibleTypingSound} from './typing-sound.mjs';
import {reviewMessageLink} from './message-links.mjs';
import {encodeSettings,decodeSettings,SETTINGS_FILENAME,SETTINGS_MAX_BYTES} from './settings-sync.mjs';
import {createPortableSettingsController} from './portable-settings.mjs';
import {startupUpdateURL} from './startup-update.mjs';
import {createSettingsUI} from './settings.mjs';
import {normalizeBufferExportMiB,normalizeStreamExportMiB,supportsExportStream} from './export-limits.mjs';
import {canSubmitMessage} from './composer.mjs';
import {createCallUI} from './calls/ui.mjs';
import {scopeFor,indexedSessionBackend,createRememberStore,restoreCredentials,appDescriptor,setPasswordVisibility} from './remember-session.mjs';
import {applyMessageTabStops,orderMessageControls} from './message-focus.mjs';
import {adjacentChat} from './shortcuts.mjs';
import {nextIndex,stableSelection} from './navigation.mjs';
import {demoAdapter} from './demo.js';
import {countryOptions,defaultCountry,normalizePhone,matchCountries} from './phone.mjs';
import {uniqueDialogs,sortedFolderDialogs,canForwardMessage,folderNeedsScan,FOLDER_SYNC_BATCH_LIMIT} from './chat-folders.mjs';
import {messageSummary} from './message-summary.mjs';
import {dialogBadges,noteDialogMessage,noteDialogRead,applyDialogPatch} from './dialog-status.mjs';
import {LANGUAGES,chooseLocale,setLocale,getLocale,t,applyOfficialStrings,OFFICIAL_KEYS} from './i18n.mjs';
import {createSoundPlayer,normalizeSoundSettings,soundPreset,soundChoiceIds,soundPath,soundOptionLabel,incomingSoundEvent,outgoingSoundEvent} from './sounds.mjs';
import {createBrowserNotifications,isPageBackground,eligibleIncomingNotification} from './browser-notifications.mjs';
import {MOBILE_MEDIA_QUERY,resolveLayout,createLongPress,canDownload,canJumpToOriginal} from './mobile-navigation.mjs';
import {requiresSavePicker,sanitizeFilename} from './file-transfers.mjs';
import {createVoiceRecorder,isRecordingCapturePhase} from './voice-recorder.mjs';
import {voiceShortcut,stopAndSendVoice} from './voice-shortcuts.mjs';
const $=id=>document.getElementById(id);
const deploymentConfig=window.__X32GRAM_APP_CONFIG__||null;
const sessionScope=scopeFor(location.pathname);
let browserLocks;try{browserLocks=navigator.locks}catch{}
const tabOwnership=createTabOwnership(browserLocks,sessionScope);
const TAB_BLOCKED='此瀏覽器的另一個分頁正在使用 x32gram 的 Telegram 連線。請先在其他分頁完成操作並關閉分頁，再重試。';
const TAB_UNAVAILABLE='瀏覽器無法提供安全的分頁協調。為避免同時操作同一個登入工作階段，已停止 Telegram 連線。您仍可使用離線示範，或改用支援 Web Locks 的瀏覽器。';
const TAB_DISCONNECT_FAILED='無法確認連線已中斷。請先關閉此分頁，再開啟 x32gram。';
let tabNotice='',tabMustClose=false,pageFrozen=false;
function renderTabNotice(){
 const status=t(tabNotice);if($('tabOwnershipStatus').textContent!==status)$('tabOwnershipStatus').textContent=status;
 $('retryRemembered').hidden=tabNotice!==TAB_BLOCKED;
}
async function ownLiveTab(){
 if(tabMustClose||pageFrozen)return false;
 const result=await tabOwnership.acquire();
 tabNotice=result==='owned'?'':result==='blocked'?TAB_BLOCKED:TAB_UNAVAILABLE;
 renderTabNotice();
 if(pageFrozen)return false;
 return result==='owned';
}
function requireTabClosure(){
 tabMustClose=true;tabNotice=TAB_DISCONNECT_FAILED;renderTabNotice();
}
async function disconnectOwnedTab(a){
 if(!a||a.demo)return true;
 try{await a.disconnect();return true;}
 catch{requireTabClosure();return false;}
}

let browserDB,browserCrypto;try{browserDB=window.indexedDB;browserCrypto=window.crypto}catch{}
const rememberStore=createRememberStore(indexedSessionBackend(browserDB,sessionScope),browserCrypto,sessionScope);
let activeRememberApp=null,rememberEpoch=0,restoring=false,hadRememberedSession=false;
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
 renderTabNotice();
 if(!$('typingStatus').hidden)$('typingStatus').textContent=t('有人正在輸入…');
 for(const [node,key,original] of staticTexts)if(node.isConnected)node.nodeValue=original.replace(key,()=>t(key));
 for(const [el,attr,key] of staticAttrs)if(el.isConnected)el.setAttribute(attr,t(key));
}
const keyboardSettings=createShortcutSettings({$,t,read:readPreference,write:writePreference});
const country=$('country');let options=[];
function renderCountries(preserve=true){
 const selected=preserve?country.value:'';options=countryOptions(getLocale());country.replaceChildren();
 const active=options.some(x=>x.code===selected)?selected:defaultCountry(navigator.languages||[navigator.language]);
 const matched=matchCountries(options,$('countrySearch').value);
 const displayed=matched.some(x=>x.code===active)?matched:[options.find(x=>x.code===active),...matched].filter(Boolean);
 for(const item of displayed){const opt=document.createElement('option');opt.value=item.code;opt.textContent=item.name+' (+'+item.callingCode+')';country.append(opt)}
 country.value=active;updateCountry();$('countrySearchStatus').textContent=$('countrySearch').value.trim()?t('找到 {count} 個國家；請選擇國家。',{count:matched.length}):'';
}
function updateCountry(){const info=options.find(x=>x.code===country.value);$('countryPrefix').textContent=info?'+'+info.callingCode:'';}
$('countrySearch').addEventListener('input',()=>renderCountries());
$('countrySearch').addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!['ArrowDown','ArrowUp'].includes(e.key))return;
 const matches=matchCountries(options,$('countrySearch').value);if(!matches.length)return;
 e.preventDefault();country.value=(e.key==='ArrowDown'?matches[0]:matches.at(-1)).code;country.dispatchEvent(new Event('change',{bubbles:true}));country.focus();
});
country.addEventListener('change',()=>{updateCountry();clearFieldErrors('phone')});renderCountries(false);applyStaticLocale();
const sounds=createSoundPlayer();
const savedSounds=readPreference('sounds',null);let soundSettings;try{soundSettings=normalizeSoundSettings(savedSounds===null?{}:JSON.parse(savedSounds))}catch{soundSettings=normalizeSoundSettings()}
// Canonicalize existing preferences once, without creating a new preference for guests.
if(savedSounds!==null&&savedSounds!==JSON.stringify(soundSettings))writePreference('sounds',JSON.stringify(soundSettings));
function updateSounds(){
 $('soundScheme').value=soundSettings.scheme;$('soundVolume').value=String(Math.round(soundSettings.volume*100));
 $('soundVolume').setAttribute('aria-valuetext',$('soundVolume').value+'%');
 for(const select of document.querySelectorAll('[data-sound-event]')){
  const event=select.dataset.soundEvent,ids=soundChoiceIds(event);
  if([...select.options].map(o=>o.value).join()!==ids.join()){select.replaceChildren();for(const id of ids){const option=document.createElement('option');option.value=id;select.append(option)}}
  for(const option of select.options){const label=t(soundOptionLabel(event,option.value));if(option.textContent!==label)option.textContent=label;}
  select.value=soundSettings.choices[event];
 }
 for(const button of document.querySelectorAll('[data-preview-event]'))button.disabled=!soundPath(soundSettings,button.dataset.previewEvent)||soundSettings.volume===0;
 sounds.configure(soundSettings);
}
updateSounds();
function saveSoundSettings(){updateSounds();writePreference('sounds',JSON.stringify(soundSettings));$('soundStatus').textContent=t('設定已儲存')}
$('soundScheme').addEventListener('change',()=>{const scheme=$('soundScheme').value;if(scheme==='custom')return;soundSettings=normalizeSoundSettings({scheme,volume:soundSettings.volume,choices:soundPreset(scheme)});saveSoundSettings()});
for(const select of document.querySelectorAll('[data-sound-event]'))select.addEventListener('change',()=>{
 soundSettings=normalizeSoundSettings({...soundSettings,choices:{...soundSettings.choices,[select.dataset.soundEvent]:select.value}});saveSoundSettings();
});
$('soundVolume').addEventListener('input',()=>{soundSettings=normalizeSoundSettings({...soundSettings,volume:Number($('soundVolume').value)/100});updateSounds();writePreference('sounds',JSON.stringify(soundSettings));});
for(const button of document.querySelectorAll('[data-preview-event]'))button.addEventListener('click',async()=>{$('soundStatus').textContent='';if(!await sounds.play(button.dataset.previewEvent,{preview:true}))$('soundStatus').textContent=t('播放音效失敗。請確認瀏覽器沒有阻擋音訊。')});
// Browser permission is requested only when the user explicitly checks this control.
const browserNotifications=createBrowserNotifications();
let localLock={isLocked:()=>false};
const enableNotificationControl=$('browserNotificationEnabled'),testNotificationControl=$('testBrowserNotification');
browserNotifications.configure(readPreference('browserNotifications','false')==='true');
let notificationStatusKey='',notificationPermissionPending=false,notificationTestPending=false;
function renderNotificationSettings(key=''){
 const permission=browserNotifications.permission(),enabled=browserNotifications.enabled();
 if(!notificationPermissionPending)enableNotificationControl.checked=enabled;
 enableNotificationControl.disabled=permission==='unsupported'||notificationPermissionPending;
 testNotificationControl.disabled=!enabled||notificationTestPending;
 notificationStatusKey=key||(permission==='unsupported'?'此瀏覽器或目前的網站連線不支援瀏覽器通知。':permission==='denied'?'通知權限已被封鎖；請在瀏覽器的網站設定中更改。':enabled?'瀏覽器通知已開啟。':'瀏覽器通知已關閉。');
 const status=t(notificationStatusKey);if($('browserNotificationStatus').textContent!==status)$('browserNotificationStatus').textContent=status;
}
renderNotificationSettings();
enableNotificationControl.addEventListener('change',async()=>{
 if(!enableNotificationControl.checked){browserNotifications.configure(false);writePreference('browserNotifications','false');renderNotificationSettings();return;}
 notificationPermissionPending=true;enableNotificationControl.disabled=true;
 const ok=await browserNotifications.enableFromGesture();notificationPermissionPending=false;
 writePreference('browserNotifications',String(ok));
 renderNotificationSettings(!ok&&browserNotifications.permission()==='default'?'瀏覽器未授予通知權限。':'');
});
testNotificationControl.addEventListener('click',async()=>{
 notificationTestPending=true;testNotificationControl.disabled=true;
 const ok=await browserNotifications.show({test:true,body:t('這是一則 x32gram 測試通知。'),lang:getLocale()});
 notificationTestPending=false;renderNotificationSettings(ok?'已送出測試通知；是否顯示由瀏覽器和系統決定。':'無法顯示通知。請檢查瀏覽器與系統的通知設定。');
});
window.addEventListener('focus',()=>renderNotificationSettings());
document.addEventListener('visibilitychange',()=>renderNotificationSettings());
function toggleSecret(id,button){
 const b=$(button),field=$(id);
 setPasswordVisibility(field,b,b.getAttribute('aria-pressed')!=='true');
}
$('showApiHash').addEventListener('click',()=>toggleSecret('apiHash','showApiHash'));
$('showAuthPassword').addEventListener('click',()=>{if(!$('showAuthPassword').hidden)toggleSecret('authValue','showAuthPassword')});
function restoreLogin(){
 $('login').reset();renderCountries(false);setPasswordVisibility($('apiHash'),$('showApiHash'),false);country.value=defaultCountry(navigator.languages||[navigator.language]);updateCountry();$('apiSettings').open=!deploymentConfig;
 $('apiId').required=!deploymentConfig;$('apiHash').required=!deploymentConfig;
 updateAppConfigStatus();
}
function updateAppConfigStatus(){ $('appConfigStatus').textContent=t(deploymentConfig?'此站已內建 Telegram 應用程式憑證，可直接輸入電話號碼登入。若要改用自己的 API 憑證，請展開應用程式設定。':'此站沒有內建 API 憑證，請輸入自己的 API ID 和 hash。');
}
restoreLogin();
let loadingOlder=false, readTimer=null, lastRead=new Map(), filterTimer=null, incomingTimer=null, incomingCount=0, lastProgressBucket=-1;
let composerEntities=[],formatText='',editBaseText=null,editBaseEntities=[],composerComposing=false;
let adapter=null, dialogs=[], history=[], current=null, selectedChat=null, selectedMessage=null, selectedSponsor=null, replyTo=null, replyTarget=null, editId=null, unsubscribe=null, generation=0, chatLimit=50, busy=false, actionOpener=null, sponsorObserver=null, sponsorPictures=[], currentSponsors=[], currentSponsorsBot=false, currentSponsorsLoadedFor=null;
let editKeepsSpoiler=false;
let localeGeneration=0,chatFolder=0,chatRefreshGeneration=0,currentDetails=null,customFolders=[],folderScan=null,historyWindowEnd=null;
let typingTimer=null,typingChat=null;
let entryUnreadSnapshot=null,selectedAttachments=[],selectionRejected=false;
let liveRevision=0,reconcileTimer=null,reconcileKind=null,reconcileRunning=false;
let queuedRead=null;
// Send attempts are peer-bound and kept in RAM, never localStorage or a
// third-party service. A pending voice attempt holds the original Blob.
const pendingSends=new Map();let pendingVoiceBlob=null,pendingVoiceUrl=null,activeReliableSends=0;
const pendingSendLimit=()=>pendingSends.size>=4;
const warnPendingDeparture=e=>{e.preventDefault();e.returnValue='';};
function syncPendingDepartureGuard(){
 const shouldWarn=!!(pendingSends.size||activeReliableSends);
 if(shouldWarn)window.addEventListener('beforeunload',warnPendingDeparture);
 else window.removeEventListener('beforeunload',warnPendingDeparture);
}
function currentPendingSend(){const attempt=pendingSends.get(String(current));return attempt?.adapter===adapter?attempt:null;}
function pendingSendNotice(attempt){return attempt.acknowledgedId?'Telegram 已回覆訊息識別碼，但尚未取得訊息。請重新整理以確認，不要重送。':attempt.reviewed?'聊天已重新整理。若確認未收到，可使用相同識別碼重試原本的傳送。':'Telegram 可能已收到這則訊息。內容保留，請先重新整理並檢查聊天，不會自動重送。';}
function renderPendingSend(){
 syncPendingDepartureGuard();
 const attempt=currentPendingSend(),panel=$('pendingSendPanel'),player=$('pendingSendAudio'),preview=$('pendingSendText');
 panel.hidden=!attempt&&!pendingSendLimit();
 const text=attempt?.kind==='text'?attempt.payload.text:'';preview.hidden=!text;if(preview.textContent!==text)preview.textContent=text;
 const blob=attempt?.kind==='voice'&&!busy?attempt.payload.prepared.blob:null;
 if(blob!==pendingVoiceBlob){player.pause();player.removeAttribute('src');if(pendingVoiceUrl)URL.revokeObjectURL(pendingVoiceUrl);pendingVoiceBlob=blob;pendingVoiceUrl=blob?URL.createObjectURL(blob):null;if(pendingVoiceUrl)player.src=pendingVoiceUrl;player.load();}
 player.hidden=!blob;
 const status=attempt?t(pendingSendNotice(attempt)):pendingSendLimit()?t('已有四個待確認的傳送，請前往原本的聊天處理後再傳送。'):'';if($('pendingSendStatus').textContent!==status)$('pendingSendStatus').textContent=status;
 for(const key of ['reviewPendingSend','retryPendingSend','discardPendingSend'])$(key).hidden=!attempt;
 $('reviewPendingSend').disabled=busy||!attempt;$('retryPendingSend').disabled=busy||!canRetrySend(attempt);$('discardPendingSend').disabled=busy||!attempt;
}
function focusPendingReview(){if(currentPendingSend()&&conversationVisible()&&(document.activeElement===document.body||['send','sendVoice','messageText','cancelTransfer','retryPendingSend'].includes(document.activeElement?.id)))$('reviewPendingSend').focus();}
function rememberUncertainSend(a,id,attempt){if(a!==adapter)return;attempt.adapter=a;attempt.peer=id;pendingSends.set(String(id),attempt);renderPendingSend();say(pendingSendNotice(attempt));}

function rememberDialogSnapshot(snapshot){
 if(!snapshot?.id)return null;
 const id=snapshot.id;
 const visible=dialogs.find(d=>d.id===id),cached=folderScan?.rows.get(id),detail=currentDetails?.id===id?currentDetails:null;
 const existing=visible||cached||detail;
 // Avoid an older lookup response overwriting a newer live message or receipt.
 let next={...snapshot};
 if(existing){
  for(const field of ['readInboxMaxId','readOutboxMaxId'])if((existing[field]||0)>(next[field]||0))next[field]=existing[field];
  if((existing.latest?.id||0)>(next.latest?.id||0)){next.latest=existing.latest;next.lastDate=existing.lastDate;next.unread=existing.unread;if(next.forum)next.forumUnreadUnknown=true;}
  if((existing.readInboxMaxId||0)>(snapshot.readInboxMaxId||0))next.unread=existing.unread;
 }
 if(current===id)currentDetails=next;
 if(folderScan?.adapter===adapter)folderScan.rows.set(id,next);
 if(!currentFolder()){
  const belongs=!!next.archived===(chatFolder===1);
  if(belongs)dialogs=sortedRecentDialogs([...dialogs.filter(d=>d.id!==id),next],chatLimit);
  else if(visible)dialogs=dialogs.filter(d=>d.id!==id);
 }
 if(currentFolder()&&folderScan)renderCustomFolder(folderScan);else renderChats();
 return next;
}

const deletedCurrentIds=new Set();
function withoutDeleted(rows){return rows.filter(m=>!deletedCurrentIds.has(m.id));}

function clearTyping(){clearTimeout(typingTimer);typingTimer=null;typingChat=null;$('typingStatus').hidden=true;$('typingStatus').textContent='';}
function showTyping(id){
 if(current!==id)return;
 typingChat=id;
 $('typingStatus').textContent=t('有人正在輸入…');$('typingStatus').hidden=false;
 clearTimeout(typingTimer);typingTimer=setTimeout(clearTyping,6000);
}

const layoutQuery=window.matchMedia(MOBILE_MEDIA_QUERY),layoutControl=$('layoutMode');
let layoutPreference=readPreference('layout','auto');
if(!['auto','desktop','mobile'].includes(layoutPreference))layoutPreference='auto';
layoutControl.value=layoutPreference;
const entryFocusControl=$('chatEntryFocus');
let entryFocusPreference=normalizeChatEntry(readPreference('chatEntryFocus','unread'));
entryFocusControl.value=entryFocusPreference;
entryFocusControl.addEventListener('change',()=>{entryFocusPreference=normalizeChatEntry(entryFocusControl.value);writePreference('chatEntryFocus',entryFocusPreference);say('設定已儲存')});
const sponsorDisplayControl=$('sponsorDisplayMode');
let sponsorDisplayPreference=normalizeSponsorDisplay(readPreference('sponsorDisplayMode',DEFAULT_SPONSOR_DISPLAY));
sponsorDisplayControl.value=sponsorDisplayPreference;
sponsorDisplayControl.addEventListener('change',()=>{
 sponsorDisplayPreference=normalizeSponsorDisplay(sponsorDisplayControl.value);
 sponsorDisplayControl.value=sponsorDisplayPreference;
 writePreference('sponsorDisplayMode',sponsorDisplayPreference);
 if(!shouldLoadSponsors(sponsorDisplayPreference)){
  sponsorVersion++;clearSponsors();videoPlayer.stopAds();discoveryUI.removeSponsored();
 }else if(current&&!$('conversationControls').hidden){
  if(currentSponsorsLoadedFor===current)renderSponsors(adapter,currentSponsors,currentSponsorsBot,{preserveFocus:true});
  else void refreshSponsors();
 }
 say('設定已儲存');
});
let layoutMode=resolveLayout(layoutPreference,layoutQuery.matches),mobileView='chats';
const mobile=()=>layoutMode==='mobile';
const conversationVisible=()=>!mobile()||mobileView==='conversation';
function updatePane(){
 $('app').dataset.layout=layoutMode;
 $('chatsPane').hidden=mobile()&&mobileView==='conversation';
 $('conversation').hidden=mobile()&&mobileView==='chats';
 $('backChats').hidden=!current;
 for(const id of ['prev','next','actions','selectionStatus'])$(id).hidden=mobile();
}
function setPane(view){if(view==='chats'&&mobile()){if(voiceCaptureActive()&&!voiceSending)cancelVoiceCapture();stopVoicePlayback({restoreFocus:false});}mobileView=view;updatePane();}
function updateLayout(){
 const next=resolveLayout(layoutPreference,layoutQuery.matches);
 if(next===layoutMode)return;
 const focused=document.activeElement,wasInHistory=!!focused?.closest('#history');
 if(next==='mobile')mobileView=focused?.closest('#chatsPane')||!current?'chats':'conversation';
 layoutMode=next;updatePane();if(!conversationVisible()){if(voiceCaptureActive()&&!voiceSending)cancelVoiceCapture();stopVoicePlayback({restoreFocus:false});}
 if(current)renderHistory({focus:wasInHistory&&conversationVisible()});
 if(!conversationVisible()&&focused?.closest('#conversation'))focusChat();
}
layoutControl.addEventListener('change',()=>{
 layoutPreference=layoutControl.value;writePreference('layout',layoutPreference);updateLayout();say('設定已儲存');
});
layoutQuery.addEventListener('change',updateLayout);
updatePane();

function updateUploadLimit(){
 if(!adapter){$('uploadLimit').textContent='';$('settingsUploadLimit').textContent=t('登入後可查看帳號上傳上限。');return;}
 $('uploadLimit').textContent=t('Telegram 帳號上傳上限：{size} MiB',{size:new Intl.NumberFormat(getLocale()).format(adapter.uploadLimit/(1024*1024))});$('settingsUploadLimit').textContent=$('uploadLimit').textContent;
}
const dialogName=d=>d?.isSelf?t('我的收藏'):adapter?.demo?t(d?.name||'聊天'):(d?.name||t('聊天'));
const chatSeparator=()=>getLocale().startsWith('zh')?'，':', ';
const dialogTitle=d=>[dialogName(d),...dialogBadges(d,t,{includeUnread:false})].filter(Boolean).join(chatSeparator());
function refreshLocaleUI(){
 applyStaticLocale();renderDraftSync();keyboardSettings.render();renderFolderOptions();renderCountries();updateAppConfigStatus();updateUploadLimit();refreshVoiceControls();audioPlayer.refreshLocale();
 $('langPackStatus').textContent=t('本機語言包');$('soundStatus').textContent='';renderNotificationSettings(notificationStatusKey);updateSounds();
 $('logout').textContent=t(adapter?.demo?'離開示範':'登出 Telegram');
 $('send').textContent=t(editId?'儲存編輯':'傳送');
 if(adapter?.demo)$('account').textContent=t(adapter.account);renderSettingsAccount();renderSettingsFolders();
 $('conversationTitle').textContent=current?dialogTitle(currentChat()):t('請選擇聊天');
 if(adapter){renderChats();if(current){renderHistory();if(currentSponsors.length)renderSponsors(adapter,currentSponsors,currentSponsorsBot,{preserveFocus:true});}}callUi.render();updateSendAvailability();
 refreshComposerName();refreshReplyPreview();renderAttachments();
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
const exportPrefs={
 buffer:normalizeBufferExportMiB(readPreference('bufferExportLimit',32)),
 stream:normalizeStreamExportMiB(readPreference('streamExportLimit',512))
};
for(const [mode,id,normalize] of [['buffer','bufferExportLimit',normalizeBufferExportMiB],['stream','streamExportLimit',normalizeStreamExportMiB]]){
 const control=$(id);control.value=String(exportPrefs[mode]);
 control.addEventListener('change',()=>{exportPrefs[mode]=normalize(control.value);writePreference(id,exportPrefs[mode]);say('設定已儲存');});
}
$('streamExportLimit').disabled=!supportsExportStream();
let sponsorVersion=0;
async function refreshSponsors(a=adapter){
 sponsorVersion++;
 if(a!==adapter||!current||$('conversationControls').hidden)return;
 try{await loadSponsors(current,generation,{preserve:true});}
 catch{say('目前頻道贊助訊息無法重新整理，請重新開啟頻道。');}
}
const sponsoredSettings=createSponsoredSettingsUI({$,t,onChanged:refreshSponsors});
const sponsorReport=createSponsorReportUI({$,t,getAdapter:()=>adapter,onHidden:()=>{videoPlayer.stopAds();discoveryUI.removeSponsored();void refreshSponsors()},focusFallback:()=>{if($('videoDialog').open)$('videoTitle').focus();else if($('discoveryDialog').open)$('discoveryResultsTitle').focus();else if(current)focusHistory()}});
const settingsUi=createSettingsUI({$,onNavigate:page=>{clearBackupList();backupStatus('');renderSettingsAccount();renderSettingsFolders();updateUploadLimit();if(page==='account')sponsoredSettings.refresh();}});
for(const id of ['privacyLogin','privacyFooter'])$(id).addEventListener('click',()=>settingsUi.open('privacy'));
let settingsTransferBusy=false,backupPage=null,backupOwner=null,backupOffsets=[],backupEpoch=0;
function clearBackupList(){
 backupEpoch++;backupPage=null;backupOwner=null;backupOffsets=[];
 $('settingsBackupList').hidden=true;$('settingsBackupItems').replaceChildren();
}
$('settingsDialog').addEventListener('close',clearBackupList);
function renderBackupButtons(){
 if(backupOwner&&backupOwner!==adapter)clearBackupList();
 for(const id of ['exportSettings','importSettings'])$(id).disabled=settingsTransferBusy;
 $('backupSettings').disabled=settingsTransferBusy||!adapter?.backupSettings;
 $('restoreSettings').disabled=settingsTransferBusy||!adapter?.listSettingsBackups;
 $('backupPrevious').disabled=settingsTransferBusy||backupOffsets.length<2;
 $('backupNext').disabled=settingsTransferBusy||!backupPage?.nextOffset;
 for(const b of $('settingsBackupItems').querySelectorAll('button'))b.disabled=settingsTransferBusy;
}
const backupStatus=(key,vars)=>{$('settingsBackupStatus').textContent=t(key,vars)};
const changeSelect=(control,value)=>{control.value=String(value);control.dispatchEvent(new Event('change'))};
const portableSettings=createPortableSettingsController({
 language:{read:()=>languagePreference,write:value=>changeSelect(language,value)},
 layout:{read:()=>layoutPreference,write:value=>changeSelect(layoutControl,value)},
 entryFocus:{read:()=>entryFocusPreference,write:value=>changeSelect(entryFocusControl,value)},
 sounds:{read:()=>({volume:soundSettings.volume,choices:{...soundSettings.choices}}),write:value=>{soundSettings=normalizeSoundSettings(value);saveSoundSettings()}},
 shortcuts:{read:keyboardSettings.getBindings,write:keyboardSettings.setBindings},
 sponsorDisplayMode:{read:()=>sponsorDisplayPreference,write:value=>changeSelect(sponsorDisplayControl,value)},
 bufferExportLimit:{read:()=>exportPrefs.buffer,write:value=>changeSelect($('bufferExportLimit'),value)},
 streamExportLimit:{read:()=>exportPrefs.stream,write:value=>changeSelect($('streamExportLimit'),value)}
});
async function confirmRestore(settings,stillCurrent=()=>$('settingsDialog').open){
 if(!await confirmAction('還原設定？','只覆寫備份中包含的設定，保留其他設定、登入資料及裝置權限。','還原設定')||!stillCurrent())return false;
 portableSettings.apply(settings);return true;
}
async function settingsTransfer(action){
 if(settingsTransferBusy)return;
 const opener=document.activeElement;let focusTarget;settingsTransferBusy=true;renderBackupButtons();backupStatus('');
 try{focusTarget=await action()}catch{backupStatus('設定備份操作失敗。請確認檔案格式或連線後再試。')}
 finally{settingsTransferBusy=false;renderBackupButtons();const target=focusTarget||opener;if($('settingsDialog').open&&settingsUi.getPage()==='data'&&target?.isConnected&&target.getClientRects().length)target.focus()}
}
$('exportSettings').addEventListener('click',()=>settingsTransfer(async()=>{
 const blob=new Blob([encodeSettings(portableSettings.snapshot())],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=SETTINGS_FILENAME;a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);backupStatus('已匯出設定檔。');
}));
$('importSettings').addEventListener('click',()=>$('importSettingsFile').click());
$('importSettingsFile').addEventListener('change',()=>{const field=$('importSettingsFile'),file=field.files?.[0];field.value='';if(!file)return;
 settingsTransfer(async()=>{const epoch=backupEpoch;if(file.size>SETTINGS_MAX_BYTES)throw Error('SETTINGS_BACKUP_INVALID');const settings=decodeSettings(await file.arrayBuffer());const valid=()=>$('settingsDialog').open&&settingsUi.getPage()==='data'&&epoch===backupEpoch;if(valid()&&await confirmRestore(settings,valid))backupStatus('已還原設定。')});
});
$('backupSettings').addEventListener('click',()=>settingsTransfer(async()=>{
 const a=adapter,epoch=backupEpoch;if(!a?.backupSettings)return;
 if(!await confirmAction('備份設定？','會將一般設定檔傳送到您自己的我的收藏，不包含登入資料。','備份設定'))return;
 if(a!==adapter||epoch!==backupEpoch||!$('settingsDialog').open||settingsUi.getPage()!=='data')return;
 await a.backupSettings(encodeSettings(portableSettings.snapshot()),t('這是 x32gram 的設定備份，只包含一般設定，不包含登入資料。'));
 if(a===adapter&&epoch===backupEpoch)backupStatus(a.demo?'已建立示範備份（僅本頁）。':'已備份設定到我的收藏。');
}));
async function showBackupPage(offset,offsets){
 const a=adapter,epoch=backupEpoch;if(!a?.listSettingsBackups)return;
 const valid=()=>a===adapter&&epoch===backupEpoch&&$('settingsDialog').open&&settingsUi.getPage()==='data';
 backupStatus('正在尋找設定備份…');
 const result=await a.listSettingsBackups({offsetId:offset});if(!valid())return;
 backupOwner=a;backupPage=result;backupOffsets=offsets;
 const list=$('settingsBackupItems');list.replaceChildren();$('settingsBackupList').hidden=false;
 for(const result of backupPage.entries){
  const row=document.createElement('li');
  const date=result.date?new Intl.DateTimeFormat(getLocale(),{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}).format(new Date(result.date*1000)):t('日期不明');
  const item=button('還原設定',()=>settingsTransfer(async()=>{
   if(!valid()||backupPage!==page)return;
   if(await confirmRestore(result.settings,()=>valid()&&backupPage===page)){backupStatus('已還原設定。');clearBackupList();return $('restoreSettings')}
  }));
  const page=backupPage;
  item.textContent=t('還原備份：{date}（訊息 {id}）',{date,id:result.id});
  row.append(item);list.append(row);
 }
 $('settingsBackupPage').textContent=t('第 {page} 頁，共找到 {count} 份可匯入的備份。',{page:offsets.length,count:result.entries.length});
 if(result.skipped)backupStatus('已略過 {count} 份無效或不支援的備份。',{count:result.skipped});
 else backupStatus(result.entries.length?'請選擇要還原的備份。':'此頁找不到 x32gram 設定備份。');
 return $('settingsBackupListTitle');
}
$('restoreSettings').addEventListener('click',()=>settingsTransfer(async()=>{clearBackupList();return showBackupPage(0,[0])}));
$('backupPrevious').addEventListener('click',()=>settingsTransfer(()=>showBackupPage(backupOffsets.at(-2),backupOffsets.slice(0,-1))));
$('backupNext').addEventListener('click',()=>settingsTransfer(()=>showBackupPage(backupPage.nextOffset,[...backupOffsets,backupPage.nextOffset])));
function renderSettingsAccount(){
 sponsoredSettings.bind(adapter);
 $('settingsAccountName').textContent=adapter?$('account').textContent:t('尚未登入');
 $('logout').hidden=!adapter;renderBackupButtons();
 $('settingsPrivacyGuest').hidden=!!adapter&&!adapter.demo;
 $('cloudDraftSetting').hidden=!adapter?.getDraft;
}
function renderSettingsFolders(){
 const list=$('settingsFoldersList');list.replaceChildren();$('settingsSyncFolders').disabled=!adapter;
 if(!adapter){const li=document.createElement('li');li.textContent=t('登入後可查看資料夾。');list.append(li);return;}
 for(const f of [{id:0,title:t('全部聊天室')},...customFolders.map(f=>({id:'custom:'+f.id,title:f.title})),{id:1,title:t('封存的聊天室')}]){
  const li=document.createElement('li'),b=button(f.title,async()=>{settingsUi.close({returnFocus:false});if(chatFolder!==f.id)await switchChatFolder(f.id);else focusChat()});
  b.textContent=f.title;if(chatFolder===f.id)b.setAttribute('aria-current','true');li.append(b);list.append(li);
 }
}
$('settingsSyncFolders').addEventListener('click',async()=>{if(!adapter)return;try{await refreshFolders();await refreshChats();renderSettingsFolders();say('設定已儲存')}catch(e){fail(e)}});
$('settingsOpenCall').addEventListener('click',()=>{settingsUi.close({returnFocus:false});$('callStatus').focus()});
for(const id of ['demoIncomingCall','demoIncomingVideoCall'])$(id).addEventListener('click',()=>{settingsUi.close({returnFocus:false});queueMicrotask(()=>{if(!$('callPanel').hidden)$('callStatus').focus()})},{capture:true});

// Only change the native label when its semantic name actually changes.
// Keep a reply's author snapshot if a historical search replaces the window;
// the label must not inadvertently change to the current chat's name.
function refreshComposerName(){
 const chat=currentChat(),target=replyTo?(history.find(m=>m.id===replyTo)||replyTarget):null;
 const sender=target?.out?t('我'):target?.sender&&target.sender!=='未知傳送者'?target.sender:'';
 const value=composerFieldName({chatName:current&&chat?dialogName(chat):'',replying:!!replyTo,replySender:sender,editing:!!editId},t);
 const label=$('messageTextLabel');if(label.textContent!==value)label.textContent=value;
}
function refreshReplyPreview(){
 const target=replyTo?(history.find(m=>m.id===replyTo)||replyTarget):null;
 const value=replyTo?t('原始訊息：{text}',{text:publicMessageText(target,t)||target?.poll?.question||target?.file?.name||t('訊息')}):editId?t(editKeepsSpoiler?'編輯含有劇透文字的訊息；儲存變更後會隱藏整則文字。':'編輯自己的訊息'):'';
 $('replyInfo').hidden=!value;if($('replyInfo').textContent!==value)$('replyInfo').textContent=value;
}
const attachmentErrors={ATTACHMENT_COUNT:'一次最多選取 10 個附件。',ATTACHMENT_EDIT:'此版不支援編輯時附加檔案。請移除附件。',ATTACHMENT_EMPTY:'無法傳送空白檔案。',ATTACHMENT_SIZE:'附件不可超過 Telegram 帳號的上傳上限。'};
function validateAttachments(){
 const issue=selectionRejected?'ATTACHMENT_COUNT':attachmentError(selectedAttachments,adapter?.uploadLimit??Infinity,!!editId);
 if(issue)fieldError('attachment',attachmentErrors[issue]);
 else clearFieldErrors('attachment');
 return !issue;
}
function renderAttachments(){
 const list=$('attachmentList'),count=selectedAttachments.length;
 list.hidden=count===0;list.replaceChildren();
 const field=$('attachmentCount'),value=count?t('已選取 {count} 個附件',{count}):'';
 if(field.textContent!==value)field.textContent=value;
 for(const [index,file] of selectedAttachments.entries()){
  const row=document.createElement('li'),description=document.createElement('span');
  const amount=file.size<1024?file.size+' B':new Intl.NumberFormat(getLocale(),{maximumFractionDigits:1}).format(file.size/(file.size<1024*1024?1024:1024*1024))+(file.size<1024*1024?' KiB':' MiB');
  description.textContent=file.name+' ('+amount+')';
  const remove=button('刪除',()=>{if(busy)return;selectedAttachments.splice(index,1);$('attachmentStatus').textContent='';renderAttachments();validateAttachments();refreshVoiceControls();list.querySelectorAll('button')[Math.min(index,selectedAttachments.length-1)]?.focus();if(!selectedAttachments.length)$('attachment').focus();});
  remove.textContent=t('移除附件 {index}：{name}',{index:index+1,name:file.name});
  remove.disabled=busy;row.append(description,' ',remove);list.append(row);
 }
 $('removeAttachment').hidden=count===0&&!selectionRejected;
 $('groupAttachmentWrap').hidden=count<2||!adapter?.sendAttachmentGroup;
 if($('groupAttachmentWrap').hidden)$('groupAttachments').checked=false;
}
function clearAttachments(){selectedAttachments=[];selectionRejected=false;$('attachment').value='';$('attachmentStatus').textContent='';$('groupAttachments').checked=false;renderAttachments();}
function updateSendAvailability(){
 refreshComposerName();
 const inactive=busy||voiceCaptureActive();
 $('cancelReply').disabled=inactive;$('discardSavedEdit').disabled=inactive;
 $('send').disabled=!canSubmitMessage({text:$('messageText').value,files:selectedAttachments,maxBytes:adapter?.uploadLimit??Infinity,editing:!!editId,busy:inactive||!!currentPendingSend()||pendingSendLimit(),ready:!selectionRejected&&!!adapter&&!!current&&!$('conversationControls').hidden});
 renderPendingSend();
 $('attachment').disabled=inactive||!!editId||!!currentPendingSend()||pendingSendLimit();
 $('applyComposerFormat').disabled=inactive;$('clearComposerStyles').disabled=inactive;
 $('composerFormatKind').disabled=inactive;
 $('createPoll').hidden=!adapter?.canCreatePoll?.(current);$('createPoll').disabled=inactive||!!currentPendingSend()||pendingSendLimit()||!!editId||!current||$('conversationControls').hidden;
 $('removeAttachment').disabled=inactive;$('groupAttachments').disabled=inactive;
 for(const remove of $('attachmentList').querySelectorAll('button'))remove.disabled=inactive;
}
function replaceComposerText(text,entities=[]){
 const value=String(text??'');composerEntities=snapshotEntities(value,entities);formatText=value;$('messageText').value=value;
}
function composerDraftChanged(){if(current)document.dispatchEvent(new Event('x32gram-ordinary-draft-change'));}
function syncComposerFormatting(){
 const text=$('messageText').value;if(text===formatText)return;
 try{composerEntities=remapComposeEntities(formatText,text,composerEntities);formatText=text;}
 catch{ // The textarea always remains usable; malformed formatting is never sent.
  // Keep its old state and block submission until the user cancels/restores.
  replaceComposerText(formatText,composerEntities);say('無法保留此格式，已復原原始文字。');
 }
}
$('messageText').addEventListener('input',e=>{if(!e.isComposing)syncComposerFormatting();updateSendAvailability();if(!editId&&!e.isComposing)composerDraftChanged();});
$('messageText').addEventListener('compositionstart',()=>{composerComposing=true;});
$('messageText').addEventListener('compositionend',()=>{composerComposing=false;syncComposerFormatting();updateSendAvailability();if(!editId)composerDraftChanged();});
$('applyComposerFormat').addEventListener('click',()=>{
 if(busy||voiceCaptureActive())return;
 syncComposerFormatting();const input=$('messageText'),start=input.selectionStart,end=input.selectionEnd;
 try{const result=applyComposeFormat(input.value,composerEntities,$('composerFormatKind').value,start,end);
  if(!result){say('請先選取要套用格式的文字。');input.focus();return;}
  composerEntities=result;say('已將格式套用至選取的文字。');input.focus();input.setSelectionRange(start,end);if(!editId)composerDraftChanged();
 }catch{say('無法套用此格式。');input.focus();}
});
$('clearComposerStyles').addEventListener('click',()=>{
 if(busy||voiceCaptureActive())return;syncComposerFormatting();const input=$('messageText'),start=input.selectionStart,end=input.selectionEnd;
 try{const result=clearComposeStyles(input.value,composerEntities,start,end);if(!result){say('請先選取要套用格式的文字。');input.focus();return;}
  composerEntities=result;say('已清除選取文字的一般格式；劇透及連結不變。');input.focus();input.setSelectionRange(start,end);if(!editId)composerDraftChanged();
 }catch{say('無法套用此格式。');input.focus();}
});
$('attachment').addEventListener('change',()=>{
 if(busy||voiceCaptureActive()||editId)return;
 const files=Array.from($('attachment').files);
 $('attachment').value='';if(!files.length)return;
 if(files.length>MAX_ATTACHMENTS){selectedAttachments=[];selectionRejected=true;$('groupAttachments').checked=false;renderAttachments();validateAttachments();refreshVoiceControls();return;}
 selectionRejected=false;selectedAttachments=files;$('attachmentStatus').textContent='';$('groupAttachments').checked=false;
 renderAttachments();validateAttachments();refreshVoiceControls();
});
$('removeAttachment').addEventListener('click',()=>{if(busy)return;clearAttachments();clearFieldErrors('attachment');refreshVoiceControls();$('attachment').focus()});

const callUi=createCallUI({$,t,getLocale,getChat:currentChat,dialogName,sounds,readPreference,writePreference,
 onPhase:phase=>{if(!['idle','ended','error'].includes(phase)){videoPlayer.close();stopVoicePlayback();}setVoiceCallActive(['dialing','ringing','connecting','active','reconnecting'].includes(phase));refreshVoiceControls();},
 shouldRing:()=>!['recording','paused','requesting'].includes(voiceRecorder.getPhase()),
 notifyIncoming:(stillIncoming,video)=>{
  if(!localLock.isLocked()&&isPageBackground())browserNotifications.show({body:t(video?'收到 Telegram 視訊來電。':'收到 Telegram 語音來電。'),lang:getLocale(),stillEligible:()=>!localLock.isLocked()&&isPageBackground()&&stillIncoming()});
 },onError:()=>say('通話失敗。請檢查麥克風、網路或對方的 Telegram 版本。')
});

const msgLabel=m=>messageSummary(m,currentChat(),history);
const rowSelector='[data-id]';
function setRoving(container,id,focus=false){
 const rows=[...container.querySelectorAll(rowSelector)];let target;
 for(const row of rows){const active=row.dataset.id===String(id);row.tabIndex=active?0:-1;row.setAttribute('aria-current',String(active));if(active)target=row;}
 if(focus&&target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 return target;
}
function historyNavTargets(){
 return [...$('history').querySelectorAll('.message-focus[data-id],.sponsor-focus[data-sponsor-id]')];
}
function applySponsorTabStops(row,{mobile:isMobile=false,selected=false}={}){
 const tabIndex=isMobile||selected?0:-1;
 for(const el of row.querySelectorAll('.sponsor-focus,button,a[href],summary'))el.tabIndex=tabIndex;
}
function clearSponsorSelection(){
 for(const row of $('history').querySelectorAll('.sponsor-item')){
  row.classList.remove('is-current');applySponsorTabStops(row,{mobile:mobile(),selected:false});
 }
}
function focusHistoryTarget(el){
 if(!el)return;
 if(el.dataset.sponsorId)chooseSponsor(el.dataset.sponsorId,true);
 else if(el.dataset.id)chooseMsg(el.dataset.id,true);
}
function chooseSponsor(sponsorId,focus=false){
 selectedSponsor=String(sponsorId);
 for(const heading of $('history').querySelectorAll('.message-focus[data-id]')){
  heading.parentElement.classList.remove('is-current');applyMessageTabStops(heading.parentElement,{mobile:mobile(),selected:false});
 }
 let target=null;
 for(const row of $('history').querySelectorAll('.sponsor-item')){
  const selected=row.dataset.sponsorId===selectedSponsor;
  row.classList.toggle('is-current',selected);applySponsorTabStops(row,{mobile:mobile(),selected});
  if(selected)target=row.querySelector('.sponsor-focus[data-sponsor-id]');
 }
 if(focus&&target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 const targets=historyNavTargets(),idx=target?targets.indexOf(target):-1;
 $('selectionStatus').textContent=t('已選取贊助訊息');
 $('prev').disabled=idx<=0;$('next').disabled=idx<0||idx>=targets.length-1;$('actions').disabled=true;
}
function chooseMsg(id,focus=false){
 selectedMessage=String(id);selectedSponsor=null;clearSponsorSelection();
 const headings=[...$('history').querySelectorAll('.message-focus[data-id]')];
 let target;
 for(const heading of headings){const selected=heading.dataset.id===selectedMessage;heading.parentElement.classList.toggle('is-current',selected);applyMessageTabStops(heading.parentElement,{mobile:mobile(),selected});if(selected)target=heading;}
 if(focus&&target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 const i=history.findIndex(m=>String(m.id)===selectedMessage);
 const targets=historyNavTargets(),navIdx=target?targets.indexOf(target):-1;
 $('selectionStatus').textContent=i<0?t('沒有訊息'):t('已選取第 {index} 則，共 {total} 則已載入',{index:i+1,total:history.length});
 $('prev').disabled=i<0;$('next').disabled=navIdx<0||navIdx>=targets.length-1;$('actions').disabled=i<0;
}
const pendingReads=new Map();
let forumFocusTimer=null;
function queueForumRead(mid){
 const a=adapter,id=current,gen=generation,m=history.find(row=>row.id===mid);
 if(!m||m.out||!m.forumTopic||!a?.markForumRead||historyWindowEnd!==null||isPageBackground()||!conversationVisible())return;
 const topic=m.forumTopic,key='forum:'+id+':'+topic;
 if(mid<=(lastRead.get(key)||0))return;
 clearTimeout(forumFocusTimer);forumFocusTimer=setTimeout(async()=>{
  if(adapter!==a||current!==id||generation!==gen||historyWindowEnd!==null||isPageBackground()||document.querySelector('dialog[open]'))return;
  try{
   const prior=pendingReads.get(key);if(prior)await prior;
   if(adapter!==a||current!==id||generation!==gen||mid<=(lastRead.get(key)||0))return;
   const task=(async()=>{const result=await a.markForumRead(id,topic,mid);if(adapter!==a)return;
    lastRead.set(key,Math.max(mid,lastRead.get(key)||0));
    if(result?.dialog)rememberDialogSnapshot(result.dialog);
   })();
   pendingReads.set(key,task);try{await task}finally{if(pendingReads.get(key)===task)pendingReads.delete(key);}
  }catch{}
 },400);
}
function queueRead(mid){
 if(!adapter||!current||chatActionBusy)return;
 if(currentChat()?.forum){queueForumRead(mid);return;}
 const id=current,a=adapter,gen=generation;
 const target=focusReadTarget({mid,lastRead:lastRead.get(id),dialog:currentChat(),history,
  visible:conversationVisible()&&!$('conversationControls').hidden,active:!isPageBackground(),historical:historyWindowEnd!==null});
 if(target===null)return;
 const next=queuedRead?.id===id&&queuedRead.adapter===a&&queuedRead.gen===gen?Math.max(target,queuedRead.mid):target;
 clearTimeout(readTimer);queuedRead={id,adapter:a,gen,mid:next};
 readTimer=setTimeout(async()=>{
  const pending=queuedRead;queuedRead=null;
  if(!pending||pending.adapter!==a||pending.id!==id||adapter!==a||current!==id||generation!==gen||historyWindowEnd!==null||isPageBackground())return;
  const target=pending.mid,prior=pendingReads.get(id);
  const task=(async()=>{try{
   if(prior)await prior;
   if(adapter!==a||current!==id||generation!==gen||historyWindowEnd!==null||isPageBackground()||target<=(lastRead.get(id)||0))return;
   const result=await a.markRead(id,target);
   if(result===false||adapter!==a)return;
   lastRead.set(id,Math.max(target,lastRead.get(id)||0));updateFolderRead(id,target);
   if(result?.dialog)rememberDialogSnapshot(result.dialog);
  }catch{}})();
  pendingReads.set(id,task);await task;if(pendingReads.get(id)===task)pendingReads.delete(id);
 },400);
}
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
 refreshComposerName();callUi.render();
 if(current){const title=dialogTitle(currentChat());if($('conversationTitle').textContent!==title)$('conversationTitle').textContent=title;}
 const f=$('filter').value.toLowerCase().trim(), list=$('chatList');
 const filtered=dialogs.filter(d=>dialogName(d).toLowerCase().includes(f));
 const oldFocus=document.activeElement?.closest('#chatList button')?.dataset.id;
 selectedChat=stableSelection(filtered,selectedChat,false);
 const oldRows=new Map([...list.querySelectorAll('button[data-id]')].map(b=>[b.dataset.id,b.parentElement]));
 list.querySelectorAll('li:not(:has(button[data-id]))').forEach(n=>n.remove());let cursor=list.firstElementChild;
 for(const d of filtered){let li=oldRows.get(d.id),b=li?.querySelector('button');if(li){oldRows.delete(d.id)}else{li=document.createElement('li');li.setAttribute('role','listitem');b=button('',()=>openChat(d.id));b.dataset.id=d.id;b.addEventListener('focus',()=>chooseChat(d.id));li.append(b)}
 
 b.dataset.chatName=dialogName(d);
 const type=t(d.type==='group'?'群組':d.type==='channel'?'頻道':'個人聊天');
 const label=[dialogName(d),type,...dialogBadges(d,t),current===d.id?t('目前開啟的聊天'):''].filter(Boolean).join(chatSeparator());if(b.textContent!==label)b.textContent=label; b.removeAttribute('aria-label');
 b.setAttribute('aria-controls','conversation');
 if(li!==cursor)list.insertBefore(li,cursor);cursor=li.nextElementSibling;}
 for(const li of oldRows.values())li.remove();
 setRoving(list,selectedChat,!!oldFocus&&document.activeElement?.dataset.id!==selectedChat);
 const count=filtered.length; $('chatCount').textContent=count?t('顯示 {count} 個聊天',{count}):t('沒有符合的聊天');
 if(!count){const li=document.createElement('li');li.textContent=t('沒有符合的聊天');list.append(li)}
}
let unreadDivider=null,earlierDivider=null;
function sectionHeading(id,label){
 const li=document.createElement('li');li.className='message-section-divider';li.setAttribute('role','listitem');
 const h=document.createElement('h3');h.id=id;h.textContent=t(label);li.append(h);return li;
}
function renderMessageSections(){
 const list=$('history');
 const boundary=historyWindowEnd===null?unreadBoundary(history,entryUnreadSnapshot):null;
 const wasUnreadFocused=!!unreadDivider?.contains(document.activeElement);
 const target=boundary&&[...list.querySelectorAll('.message-focus[data-id]')].find(e=>e.dataset.id===String(boundary.id))?.parentElement;
 const first=list.querySelector('.message-focus[data-id]')?.parentElement;
 if(first&&first!==target){
  earlierDivider??=sectionHeading('earlierMessagesHeading','較早的訊息');
  const h=earlierDivider.firstElementChild,label=t(boundary?'較早的訊息':'訊息');if(h.textContent!==label)h.textContent=label;
  if(earlierDivider.nextElementSibling!==first||!earlierDivider.isConnected)list.insertBefore(earlierDivider,first);
 }else{earlierDivider?.remove();earlierDivider=null;}
 if(!target){
  unreadDivider?.remove();unreadDivider=null;
  if(wasUnreadFocused&&conversationVisible()&&!document.querySelector('dialog[open]'))focusHistory();
  return null;
 }
 if(!unreadDivider){unreadDivider=sectionHeading('unreadMessagesHeading','未讀訊息');unreadDivider.firstElementChild.tabIndex=-1;}
 const h=unreadDivider.firstElementChild,label=t(boundary.partial?'未讀訊息（還有較早的未讀訊息尚未載入）':'未讀訊息');
 if(h.textContent!==label)h.textContent=label;
 if(unreadDivider.nextElementSibling!==target||!unreadDivider.isConnected)list.insertBefore(unreadDivider,target);
 if(wasUnreadFocused&&document.activeElement===document.body)h.focus({preventScroll:true});
 return boundary;
}
function focusChatEntry(){
 if(!conversationVisible())return;
 if(entryFocusPreference==='composer'||!history.length){focusCompose();return;}
 if(entryFocusPreference==='unread'&&historyWindowEnd===null){
  const boundary=unreadBoundary(history,entryUnreadSnapshot),h=unreadDivider?.firstElementChild;
  if(boundary&&h?.isConnected){chooseMsg(boundary.id);h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});return;}
 }
 chooseMsg(history.at(-1).id,true);
}
function renderHistory({focus=false}={}){
 reactionUI.invalidate();
 $('forumNotice').hidden=!currentChat()?.forum;
 const focusedRow=document.activeElement?.closest('#history li');
 const oldFocus=focusedRow?.querySelector('.message-focus[data-id]')?.dataset.id;
 const focusedControl=document.activeElement;
 selectedMessage=stableSelection(history,selectedMessage,true);
 const list=$('history'),oldRows=new Map([...list.querySelectorAll('.message-focus[data-id]')].map(h=>[h.dataset.id,h.parentElement]));
 let cursor=list.firstElementChild;
 for(const [index,m] of history.entries()){
  while(cursor?.classList.contains('message-section-divider')||cursor?.classList.contains('sponsor-item'))cursor=cursor.nextElementSibling;
  const id=String(m.id),label=msgLabel(m);let row=oldRows.get(id);
  if(row)oldRows.delete(id);else{row=document.createElement('li');row.setAttribute('role','listitem');}
  if(row.dataset.mode!==layoutMode){
   row.dataset.mode=layoutMode;row.replaceChildren();
   const primary=document.createElement(mobile()?'button':'h4');primary.className='message-focus';primary.dataset.id=id;primary.tabIndex=0;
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
  let rich=row.querySelector(':scope > .message-rich');
  if(m.rich){
   if(!rich){
    rich=document.createElement('details');rich.className='message-rich';rich.open=!mobile();
    const toggle=document.createElement('summary');toggle.className='message-rich-toggle';
    toggle.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});
    const article=document.createElement('article');article.className='rich-article';
    rich.append(toggle,article);row.insertBefore(rich,primary.nextElementSibling);
   }
   const toggle=rich.firstElementChild,article=rich.lastElementChild;
   const detailsLabel=t('豐富訊息內容');if(toggle.textContent!==detailsLabel)toggle.textContent=detailsLabel;
   // Do not replace an unchanged tree on incoming messages, preserving
   // disclosure state and screen-reader reading position.
   if(rich.model!==m.rich||rich.locale!==getLocale()){
    rich.model=m.rich;rich.locale=getLocale();article.replaceChildren(renderRichMessage(m.rich,document,t));
   }
  }else rich?.remove();
  renderMessageSpoiler(row,m,{primary,t,say,onFocus:()=>{chooseMsg(id);queueRead(m.id)}});
  // Media and quote controls are sibling native controls, never nested in
  // the message activation target. Text-only messages take one swipe on mobile.
  let reactionButton=row.querySelector('.message-reactions');
  if(adapter?.getReactionDetails&&reactionCanOpen(m,currentChat())&&m.reactions?.results.some(r=>r.count>0)){
   if(!reactionButton){reactionButton=button('表情回應',()=>openReactions(history.find(x=>String(x.id)===id),reactionButton));
    reactionButton.className='message-reactions';reactionButton.setAttribute('aria-haspopup','dialog');
    reactionButton.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.append(reactionButton);}
   if(reactionButton.textContent!==t('表情回應'))reactionButton.textContent=t('表情回應');
  }else reactionButton?.remove();
  let pollButton=row.querySelector('.message-poll');
  if(m.poll&&adapter?.getPoll){
   if(!pollButton){pollButton=button('查看投票',()=>{const message=history.find(x=>String(x.id)===id);pollUI.openVote(message,pollButton)});
    pollButton.className='message-poll';pollButton.setAttribute('aria-haspopup','dialog');
    pollButton.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.append(pollButton);}
   pollButton.textContent=t('查看投票');
  }else pollButton?.remove();
  let voicePlay=row.querySelector('.message-voice');
  if(canPlayVoiceMessage(m)){
   if(!voicePlay){voicePlay=button('播放語音訊息',()=>{const message=history.find(x=>String(x.id)===id);void playVoiceMessage(message,voicePlay)});voicePlay.className='message-voice';voicePlay.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.insertBefore(voicePlay,primary.nextElementSibling)}
   const playLabel=t(m.file.kind==='語音訊息'?'播放語音訊息':'播放音訊');if(voicePlay.textContent!==playLabel)voicePlay.textContent=playLabel;
  }else voicePlay?.remove();
  let videoPlay=row.querySelector('.message-video');
  if(canPlayVideo(m)){
   if(!videoPlay){videoPlay=button('播放影片',()=>playVideoMessage(history.find(x=>String(x.id)===id),videoPlay));videoPlay.className='message-video';videoPlay.setAttribute('aria-haspopup','dialog');videoPlay.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.insertBefore(videoPlay,primary.nextElementSibling)}
   videoPlay.textContent=t('播放影片');
  }else videoPlay?.remove();
  let download=row.querySelector('.message-download');
  if(canDownload(m)){
   if(!download){
    download=button('',async()=>{const currentMessage=history.find(x=>String(x.id)===id);try{await downloadMessage(currentMessage)}catch(e){fail(e)}});
    download.className='message-download';download.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.append(download);
   }
   const downloadLabel=t('下載 {filename}',{filename:m.file.name});if(download.textContent!==downloadLabel)download.textContent=downloadLabel;
  }else download?.remove();
  let original=row.querySelector('.message-original');
  if(canJumpToOriginal(m,history,{allowFetch:!!adapter?.replyContext})){
   if(!original){
    original=button('前往原始訊息',()=>{const currentMessage=history.find(x=>String(x.id)===id);if(canJumpToOriginal(currentMessage,history,{allowFetch:!!adapter?.replyContext})){chooseMsg(currentMessage.id);jumpToOriginal(currentMessage)}});
    original.className='message-original';original.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});row.append(original);
   }
   original.textContent=t('前往原始訊息');
  }else original?.remove();
  if(download&&original&&download.nextElementSibling!==original)row.insertBefore(download,original);
  // Keep link targets independent of the message activation item, including
  // on touch layouts; show destination host for disguised text URLs.
  const existingLinks=[...row.querySelectorAll('a.message-link')];
  const links=m.links||[];
  // If a remote edit moves a previously visible URL under a spoiler, dismiss
  // the stale confirmation rather than leaving the URL visible in a modal.
  if(linkReviewOpener?.closest('#history > li')===row&&$('linkReviewDialog').open&&!links.some(l=>l.url===linkReviewOpener.messageLink?.url))$('linkReviewDialog').close();
  for(const [index,link] of links.entries()){
   let a=existingLinks[index];
   if(!a){
    a=document.createElement('a');a.className='message-link';a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-haspopup','dialog');
    a.addEventListener('focus',()=>{chooseMsg(id);queueRead(m.id)});
    const review=e=>{if(e.type==='auxclick'&&e.button!==1)return;e.preventDefault();showLinkReview(a.messageLink,a)};
    a.addEventListener('click',review);a.addEventListener('auxclick',review);row.append(a)
   }
   a.messageLink=link;a.href=link.url;a.textContent=t('開啟連結 {label}（{host}，新分頁）',{label:link.label,host:link.host});
  }
  existingLinks.slice(links.length).forEach(a=>a.remove());
  orderMessageControls(row);
  if(row!==cursor)list.insertBefore(row,cursor);cursor=row.nextElementSibling;
 }
 for(const row of oldRows.values())row.remove();
 audioPlayer.check();
 renderMessageSections();
 placeSponsorItems();
 if(selectedSponsor&&$('history').querySelector('.sponsor-focus[data-sponsor-id="'+selectedSponsor+'"]'))chooseSponsor(selectedSponsor,conversationVisible()&&focus);
 else if(selectedMessage!==null)chooseMsg(selectedMessage,conversationVisible()&&(focus||(!!oldFocus&&(!focusedControl?.isConnected||oldFocus!==selectedMessage))));
 else {$('selectionStatus').textContent=t('沒有訊息');$('prev').disabled=$('next').disabled=$('actions').disabled=true;}
}
function renderFolderOptions(){
 const el=$('chatFolders'),active=String(chatFolder);
 el.replaceChildren();
 for(const f of [{id:'0',title:t('全部聊天室')},...customFolders.map(f=>({id:'custom:'+f.id,title:f.title})),{id:'1',title:t('封存的聊天室')}]){
  const opt=document.createElement('option');opt.value=f.id;opt.textContent=f.title;el.append(opt);
 }
 el.value=active;renderFolderSyncStatus();if($('settingsDialog').open)renderSettingsFolders();
 $('archiveChats').setAttribute('aria-pressed',String(chatFolder===1));
}
async function refreshFolders({preserve=false}={}){
 const a=adapter;if(!a?.folders)return;
 const seed=preserve?new Map(folderScan?.rows||dialogs.map(d=>[d.id,d])):null;resetFolderScan();
 if(seed&&currentFolder())folderScan={adapter:a,rows:seed,explicitDone:new Set(),explicitFailed:new Set(),iterator:null,complete:false,loading:false,error:false,saved:false};
 try{const list=await a.folders();if(a!==adapter)return;customFolders=list;
  if(typeof chatFolder==='string'&&!customFolders.some(f=>'custom:'+f.id===chatFolder))chatFolder=0;
  renderFolderOptions();
 }catch{if(a===adapter)say('無法載入 Telegram 資料夾。')}
}
function currentFolder(){return customFolders.find(f=>'custom:'+f.id===chatFolder);}
function updateFolderRead(id,mid){
 const selected=id===current?currentChat():dialogs.find(d=>d.id===id),cached=folderScan?.rows.get(id);
 noteDialogRead(selected,mid);if(cached&&cached!==selected)noteDialogRead(cached,mid);
 if(currentFolder()&&folderScan)renderCustomFolder(folderScan);else renderChats();
}
function updateFolderMessage(id,message){
 const selected=id===current?currentChat():dialogs.find(d=>d.id===id),cached=folderScan?.rows.get(id);
 noteDialogMessage(selected,message,{visible:true});if(cached&&cached!==selected)noteDialogMessage(cached,message,{visible:true});
 if(currentFolder()&&folderScan)renderCustomFolder(folderScan);else renderChats();
}
function resetFolderScan(){
 const prior=folderScan;folderScan=null;
 // At most one request can still be in flight. A retired scan must never
 // replace another session's UI or start more requests.
 if(prior?.iterator)prior.iterator.return?.().catch(()=>{});
}
function renderFolderSyncStatus(){
 const f=currentFolder(),state=folderScan,hint=$('folderHint'),more=$('moreChats');
 hint.hidden=!f;
 if(!f){more.hidden=false;more.disabled=false;return;}
 const complete=state?.explicitDone.has(f.id)&&!state?.explicitFailed.has(f.id)&&(!folderNeedsScan(f)||state.complete);
 const count=state?.rows.size||0;
 let label;
 if(adapter?.demo)label=t('離線示範僅包含測試聊天室，並非您的 Telegram 資料。');
 else if(complete)label=t('資料夾同步完成，共 {count} 個符合的聊天室。',{count:dialogs.length});
 else if(state?.error||state?.explicitFailed.has(f.id))label=t('資料夾同步中斷，清單可能不完整。請重新整理或載入更多聊天。');
 else if(state?.loading)label=t('正在同步完整資料夾，目前已檢查 {count} 個聊天室。',{count});
 else label=t('資料夾尚未同步完成，已檢查 {count} 個聊天室。請按載入更多聊天繼續。',{count});
 if(hint.textContent!==label)hint.textContent=label;
 more.hidden=!!complete;more.disabled=!!state?.loading;
}
function renderCustomFolder(state){
 if(state!==folderScan||state.adapter!==adapter)return;
 const f=currentFolder();if(!f)return;
 dialogs=sortedFolderDialogs(f,[...state.rows.values()]);
 if(current)currentDetails=dialogs.find(d=>d.id===current)||currentDetails;
 renderChats();renderFolderSyncStatus();
}
async function syncCustomFolder(state){
 if(state.loading)return;
 state.loading=true;state.error=false;renderFolderSyncStatus();
 const valid=()=>state===folderScan&&state.adapter===adapter;
 try{
  if(!state.saved&&state.adapter.savedDialog){const saved=await state.adapter.savedDialog();if(!valid())return;if(saved)state.rows.set(saved.id,saved);state.saved=true;}
  for(let batches=0;batches<FOLDER_SYNC_BATCH_LIMIT;){
   const f=currentFolder();if(!valid()||!f)break;
   if(!state.explicitDone.has(f.id)){
    // Fetch explicit pins/includes even if the server cursor hasn't reached them.
    const extra=state.adapter.folderPeers?await state.adapter.folderPeers(f,[...state.rows.values()]):[];
    if(!valid())return;
    for(const d of extra)state.rows.set(d.id,d);
    state.explicitDone.add(f.id);if(extra.incomplete)state.explicitFailed.add(f.id);
    renderCustomFolder(state);
    continue;
   }
   if(!folderNeedsScan(f)||state.complete)break;
   state.iterator??=state.adapter.scanDialogs();
   const next=await state.iterator.next();if(!valid())return;
   if(next.done){state.complete=true;renderCustomFolder(state);continue;}
   for(const d of next.value)state.rows.set(d.id,d);
   ++batches;
   // Stable keyed chat rows retain focus. The status is polite and only
   // changes per chunk; no message history or composer draft is replaced.
   renderCustomFolder(state);
  }
 }catch{if(valid()){state.error=true;state.iterator=null;}}finally{
  if(valid()){state.loading=false;renderFolderSyncStatus();}
 }
}
function resumeCustomFolder(){
 const f=currentFolder();if(!f)return;
 if(!folderScan||folderScan.adapter!==adapter)folderScan={adapter,rows:new Map(),explicitDone:new Set(),explicitFailed:new Set(),iterator:null,complete:false,loading:false,error:false,saved:false};
 const state=folderScan;
 if(!state.loading&&state.explicitFailed.delete(f.id))state.explicitDone.delete(f.id);
 renderCustomFolder(state);syncCustomFolder(state);
}
async function refreshChats(){
 const a=adapter;if(!a)return;
 const folder=chatFolder,request=++chatRefreshGeneration,revision=liveRevision;
 if(currentFolder()){resumeCustomFolder();return;}
 let result=await a.dialogs(chatLimit,folder);if(a!==adapter||request!==chatRefreshGeneration)return;
 // Keep Saved Messages reachable even if not among loaded dialogs.
 if(folder===0&&!result.some(d=>d.isSelf)&&a.savedDialog){try{const saved=await a.savedDialog();if(saved)result.push(saved)}catch{}}
 if(a!==adapter||request!==chatRefreshGeneration)return;
 if(revision!==liveRevision){scheduleReconcile('dialogs');return;}
 dialogs=result;
 if(folderScan?.adapter===a)for(const d of result)folderScan.rows.set(d.id,d);
 if(current)currentDetails=dialogs.find(d=>d.id===current)||currentDetails;renderChats();
}
async function switchChatFolder(folder,{keepFocus=false}={}){
 if(busy||!adapter||folder===chatFolder)return;
 const prior=chatFolder;chatFolder=folder;chatLimit=50;selectedChat=null;
 renderFolderOptions();$('filter').value='';setPane('chats');
 try{await refreshChats();if(chatFolder===folder){if(!keepFocus)focusChat();say(folder===1?'已開啟封存的聊天室':typeof folder==='string'?'已開啟資料夾 {name}':'已載入聊天列表',{name:customFolders.find(f=>'custom:'+f.id===folder)?.title})}}
 catch(e){if(chatFolder===folder){chatFolder=prior;renderFolderOptions();fail(e)}}
}
async function openSaved(){
 if(busy||!adapter)return;
 try{
  const a=adapter;if(chatFolder!==0){await switchChatFolder(0);if(a!==adapter||chatFolder!==0)return;}
  let saved=dialogs.find(d=>d.isSelf);if(!saved&&a.savedDialog){saved=await a.savedDialog();if(a!==adapter)return;if(saved){dialogs.push(saved);renderChats()}}
  if(saved){$('filter').value='';renderChats();await openChat(saved.id)}else say('找不到聊天');
 }catch(e){fail(e)}
}
const drafts=createComposerDrafts();
let parkedAttachments=null;
function readOrdinaryDraft(){
 if(editId)return drafts.read(current);
 syncComposerFormatting();return ordinaryDraft({text:$('messageText').value,replyTo,replyTarget,entities:composerEntities});
}
function captureEdit(){syncComposerFormatting();return {text:$('messageText').value,id:editId,keepSpoiler:editKeepsSpoiler,entities:composerEntities,baseText:editBaseText,baseEntities:editBaseEntities};}
function saveDraft(){if(!current)return;if(editId)drafts.saveEdit(current,captureEdit());else drafts.save(current,readOrdinaryDraft());}
function showComposerState(){
 refreshReplyPreview();refreshComposerName();$('cancelReply').hidden=!replyTo&&!editId;$('discardSavedEdit').hidden=!!editId||!current||!drafts.readEdit(current);$('send').textContent=t(editId?'儲存編輯':'傳送');refreshVoiceControls();
}
function showOrdinaryDraft(d){
 const value=ordinaryDraft(d);replaceComposerText(value.text,value.entities);replyTo=null;replyTarget=null;
 if(value.replyTo){const m=history.find(m=>m.id===value.replyTo)||value.replyTarget;if(m?.id===value.replyTo&&!deletedCurrentIds.has(m.id)){replyTo=m.id;replyTarget=m;}}
 showComposerState();
}
// Cloud sync may update the parked ordinary draft while editing. It must not
// replace the edit or trigger another outbound draft update.
function applyOrdinaryDraft(draft){
 if(!current)return false;
 const d=ordinaryDraft(draft);try{d.entities=snapshotEntities(d.text,d.entities);}catch{return false;}
 if(d.replyTo&&(history.find(m=>m.id===d.replyTo)||d.replyTarget)?.id!==d.replyTo)return false;
 drafts.save(current,d);if(!editId)showOrdinaryDraft(d);return true;
}

let draftSyncKind='off';
function renderDraftSync(kind=draftSyncKind){
 draftSyncKind=kind;
 const message={loading:'正在讀取雲端草稿…',saved:'已同步雲端草稿。',conflict:'本機草稿與雲端草稿不同；請選擇保留哪一份。',error:'無法確認草稿同步結果。本機草稿仍保留。',unsupported:'雲端草稿含有此版不支援的內容或回覆。未覆寫雲端草稿。'}[kind]||'';
 $('cloudDraftStatus').textContent=message?t(message):'';
 const conflict=kind==='conflict',retry=['error','unsupported'].includes(kind);
 $('cloudDraftActions').hidden=!conflict&&!retry;
 $('cloudDraftUseRemote').hidden=$('cloudDraftUseLocal').hidden=!conflict;$('cloudDraftRetry').hidden=!retry;
}
const draftSync=createDraftSync({
 read:()=>readOrdinaryDraft(),apply:d=>{const accepted=applyOrdinaryDraft(d);refreshVoiceControls();return accepted;},
 status:renderDraftSync,canRead:()=>!busy&&!voiceCaptureActive()&&!composerComposing&&!currentPendingSend(),canSync:id=>!pendingSends.has(String(id))
});
function activateCloudDraft(){
 if(!current||$('conversationControls').hidden||currentChat()?.forum||currentChat()?.canPost===false)return;
 draftSync.activate(current);
}
$('cloudDraftEnabled').addEventListener('change',()=>{
 draftSync.configure(adapter,$('cloudDraftEnabled').checked);
 if($('cloudDraftEnabled').checked)activateCloudDraft();
});
for(const [id,choose] of [['cloudDraftUseRemote',()=>draftSync.chooseCloud()],['cloudDraftUseLocal',()=>draftSync.chooseLocal()],['cloudDraftRetry',()=>draftSync.retry()]]){
 $(id).addEventListener('click',()=>{choose();$('messageText').focus();});
}
document.addEventListener('x32gram-ordinary-draft-change',()=>draftSync.changed());

function restoreDraft(){
 showOrdinaryDraft(drafts.read(current));const d=drafts.readEdit(current);
 if(!d)return;
 const target=history.find(m=>m.id===d.id&&m.out&&!m.rich);
 if(!target||deletedCurrentIds.has(d.id)){showComposerState();say('原訊息尚未載入，編輯暫存已保留。');return;} // never promote a parked edit to a new message
 editId=d.id;editKeepsSpoiler=d.keepSpoiler;editBaseText=d.baseText;editBaseEntities=d.baseEntities;replyTo=null;replyTarget=null;replaceComposerText(d.text,d.entities);showComposerState();
}
function resetComposerState(){
 composerComposing=false;replyTo=null;replyTarget=null;editId=null;editKeepsSpoiler=false;editBaseText=null;editBaseEntities=[];parkedAttachments=null;replaceComposerText('');showComposerState();
}
function finishEdit(){
 if(!editId)return;drafts.removeEdit(current);editId=null;editKeepsSpoiler=false;editBaseText=null;editBaseEntities=[];
 if(parkedAttachments){selectedAttachments=parkedAttachments.files;selectionRejected=parkedAttachments.rejected;const grouped=parkedAttachments.grouped;parkedAttachments=null;renderAttachments();$('groupAttachments').checked=grouped&&!$('groupAttachmentWrap').hidden;}
 showOrdinaryDraft(drafts.read(current));validateAttachments();
}
function clearReply(){
 if(editId){finishEdit();return;}
 const changed=!!replyTo;replyTo=null;replyTarget=null;showComposerState();if(changed)composerDraftChanged();
}
function beginEdit(m){
 if(editId===m.id){focusCompose();return;}
 if(editId){say('請先儲存或取消目前的編輯。');focusCompose();return;}
 const parked=drafts.readEdit(current);
 if(parked&&parked.id!==m.id){say('另有尚未完成的編輯，請先找回原訊息並完成編輯。');focusCompose();return;}
 const original=ownEditText(m);if(original===null)return;
 let entities;try{entities=getEditEntities(m,original);}catch{say('此訊息含有尚未支援的格式，無法安全編輯。');return;}
 drafts.save(current,readOrdinaryDraft());
 parkedAttachments={files:selectedAttachments.slice(),rejected:selectionRejected,grouped:$('groupAttachments').checked};clearAttachments();
 replyTo=null;replyTarget=null;editId=m.id;editKeepsSpoiler=parked?.keepSpoiler||!!m.spoiler;editBaseText=parked?.baseText??original;editBaseEntities=parked?.baseEntities??entities;
 replaceComposerText(parked?.text??original,parked?.entities??entities);showComposerState();focusCompose();
}
function beginReply(m){
 if(editId){say('請先儲存或取消目前的編輯。');focusCompose();return;}
 replyTo=m.id;replyTarget=m;showComposerState();composerDraftChanged();focusCompose();
}
function merge(list){history=mergeMessageWindow(history,withoutDeleted(list),historyWindowEnd)}
function setHistoryWindow(end=null){historyWindowEnd=end;$('historyWindowNotice').hidden=end===null;}
async function jumpToOriginal(message){
 const mid=message?.replyTo;if(!canJumpToOriginal(message,history,{allowFetch:!!adapter?.replyContext}))return;
 if(history.some(m=>m.id===mid)){chooseMsg(mid,true);return;}
 if(busy||loadingOlder){say('正在載入較舊訊息，請稍候。');return;}
 const a=adapter,id=current,gen=generation,source=String(message.id),opener=document.activeElement;clearTimeout(readTimer);busy=true;say('正在載入原始訊息…');
 try{
  const window=boundedReplyContext(await a.replyContext(id,mid),mid);
  if(a!==adapter||gen!==generation||selectedMessage!==source||document.activeElement!==opener)return;
  if(!window||deletedCurrentIds.has(mid)){say('無法讀取原始訊息，可能已被刪除或沒有存取權限。');return;}
  // Replace rather than merge discontinuous pages. Older pagination remains
  // anchored to the first visible row; latest/refresh explicitly returns.
  stopVoicePlayback();setHistoryWindow(mid);history=withoutDeleted(window);selectedMessage=String(mid);renderHistory({focus:conversationVisible()});say('已前往原始訊息');
 }catch{if(a===adapter&&gen===generation)say('無法讀取原始訊息，可能已被刪除或沒有存取權限。');}
 finally{busy=false;refreshVoiceControls();}
}
const chatSearchUI=createChatSearchUI({$,t,getAdapter:()=>adapter,getCurrent:()=>current,isBusy:()=>busy||loadingOlder,
 describe:m=>messageSummary(m,currentChat(),[]),canJump:mid=>!deletedCurrentIds.has(mid),
 onJump:(window,mid)=>{clearTimeout(readTimer);stopVoicePlayback();setHistoryWindow(mid);history=withoutDeleted(window);selectedMessage=String(mid);setPane('conversation');renderHistory({focus:true});say('已前往搜尋結果');}
});
function openChatSearch(opener=$('chatSearchBtn')){
 if(!current||$('conversationControls').hidden||!conversationVisible())return;
 chatSearchUI.open(adapter,current,opener,dialogName(currentChat()));
}
$('chatSearchBtn').addEventListener('click',()=>openChatSearch());
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.repeat||e.altKey||!e.shiftKey||!(e.ctrlKey!==e.metaKey)||e.key.toLowerCase()!=='f'||!e.target.closest?.('#conversation')||document.querySelector('dialog[open]')||!current||$('conversationControls').hidden||!conversationVisible()||!adapter?.searchMessages||busy||loadingOlder)return;
 e.preventDefault();openChatSearch(document.activeElement);
});
// Opening a found entity is explicit. Do not add contacts, join chats, or
// pretend a search result was a known dialog before the user opens it.
const discoveryUI=createDiscoveryUI({$,t,getAdapter:()=>adapter,getCurrent:()=>current,isBusy:()=>busy||loadingOlder,
 sponsorReport,describePeer:forwardLabel,describeMessage:(m,d)=>messageSummary(m,d||currentChat(),[]),canDownload,
 canOpen:id=>id===current||!selectedAttachments.length,canJump:(id,mid)=>id!==current||!deletedCurrentIds.has(mid),
 onOpen:(id,d,window,mid)=>void openDiscovered(id,d,window,mid),onDownload:m=>void downloadMessage(m).catch(fail)
});
async function openDiscovered(id,details,window,mid){
 const a=adapter;if(!a||busy||loadingOlder)return;
 if(id===current&&window&&mid){
  clearTimeout(readTimer);stopVoicePlayback();setHistoryWindow(mid);history=withoutDeleted(window);
  if(!history.some(m=>m.id===mid)){say('無法讀取搜尋結果，可能已刪除或無存取權限。');return;}
  selectedMessage=String(mid);setPane('conversation');renderHistory({focus:true});say('已前往搜尋結果');return;
 }
 if(id!==current&&selectedAttachments.length){say('請先傳送或移除目前選取的附件，再切換聊天室。');$('attachment').focus();return;}
 try{
  if(!dialogs.some(d=>d.id===id)){
   if(!details||details.id!==id)throw Error('找不到聊天');
   // A found peer may not have a real dialog yet. Show it only after the
   // explicit open, transiently in All Chats; a refresh re-reads the server.
   if(chatFolder!==0){await switchChatFolder(0,{keepFocus:true});if(a!==adapter||chatFolder!==0)return;}
   if(!dialogs.some(d=>d.id===id))dialogs.push(details);
  }
  $('filter').value='';renderChats();
  await openChat(id,{historicalWindow:window,historicalMid:mid});
 }catch(e){if(a===adapter)fail(e);}
}
$('globalSearchBtn').addEventListener('click',()=>discoveryUI.open('global',$('globalSearchBtn')));
$('newChatBtn').addEventListener('click',()=>discoveryUI.open('peers',$('newChatBtn')));
$('sharedMediaBtn').addEventListener('click',()=>{if(current&&!$('conversationControls').hidden)discoveryUI.open('shared',$('sharedMediaBtn'),dialogName(currentChat()));});
async function goToLatest(){
 if(historyWindowEnd!==null){await refreshHistory();if(historyWindowEnd!==null)return;}
 if(history.length)chooseMsg(history.at(-1).id,true);else focusCompose();
}
const mediaStreams=createVideoStreams();
const videoPlayer=createVideoPlayer({$,t,streams:mediaStreams});
const audioPlayer=createAudioPlayer({$,t,streams:mediaStreams});
async function addSponsorPicture(a,img,media,width){
 const pictures=sponsorPictures;
 try{
  const blob=await a.sponsorPicture(media,width);if(!blob||pictures!==sponsorPictures)return;
  pictures.push(img.src=URL.createObjectURL(blob));img.hidden=false;
 }catch{} // The text is complete without it.
}
function adLink(a,ad,clicked){
 return sponsorLink(t,ad,{review:showLinkReview,onClick:()=>{videoPlayer.pause();if(a===adapter)a.clickSponsor(ad,clicked).catch(()=>{});}});
}
function sponsorVideoButton(a,ad){
 const video=a.sponsorVideoPart&&sponsorVideo(ad);if(!video)return [];
 const b=button('播放贊助影片',()=>{
  if(a!==adapter||voiceCaptureActive()||voiceCallActive)return;
  // Telegram counts opening a video with sound as a click on the media.
  if(video.sound)a.clickSponsor(ad,{media:true}).catch(()=>{});
  stopVoicePlayback();void videoPlayer.open({name:sponsorTitle(t,ad,ad.title),opener:b,nodes:adLink(a,ad,{fullscreen:true}),
   source:{size:video.size,type:video.type,part:(...range)=>a.sponsorVideoPart(ad,...range)}});
 });
 b.setAttribute('aria-haspopup','dialog');return [b];
}
function canPlayVideo(m){return !!(m?.file?.kind==='影片'&&!m.restricted&&m.file.size>0);}
function playVideoMessage(m,opener){
 const a=adapter,id=current;if(!a||!canPlayVideo(m)||voiceCaptureActive()||voiceCallActive)return;
 stopVoicePlayback();const type=m.raw?.media?.document?.mimeType||'video/mp4';
 void videoPlayer.open({name:t('影片：{name}',{name:m.file.name}),opener,
  source:{size:m.file.size,type,part:(...range)=>a.videoPart(id,m,...range)},
  // Like opening a channel, playing its video needs its sponsored messages.
  ads:shouldLoadSponsors(sponsorDisplayPreference)&&a.videoSponsors&&currentChat()?.type==='channel'?()=>a.videoSponsors(id,m.id):null,
  watch:()=>sponsorViewWatch(ad=>a.viewSponsor(ad).catch(()=>{})),
  adText:(ad,watch)=>sponsorText(t,ad,watch),
  adControls:ad=>[...adLink(a,ad),...sponsorInfo(t,ad),...(ad.canReport?[sponsorReport.button(ad)]:[])]});
}
function placeSponsorItems(){
 const list=$('history'),items=[...list.querySelectorAll(':scope > .sponsor-item')];
 if(!items.length)return;
 if(currentSponsorsBot){
  const anchor=list.querySelector(':scope > :not(.sponsor-item)');
  for(const item of items)if(anchor)list.insertBefore(item,anchor);
 }else{
  for(const item of items)list.append(item);
 }
}
function clearSponsorDom(){
 sponsorObserver?.disconnect();sponsorObserver=null;for(const url of sponsorPictures)URL.revokeObjectURL(url);sponsorPictures=[];
 $('sponsors').replaceChildren();$('sponsors').hidden=true;
 for(const item of $('history').querySelectorAll(':scope > .sponsor-item'))item.remove();
}
function clearSponsors({resetLoaded=true}={}){
 const focused=$('sponsors').contains(document.activeElement)||!!document.activeElement?.closest('#history > .sponsor-item');
 clearSponsorDom();
 selectedSponsor=null;currentSponsors=[];
 if(resetLoaded)currentSponsorsLoadedFor=null;
 if(focused&&current&&conversationVisible())focusHistory();
}
function renderSponsors(a,ads,bot,{preserveFocus=false}={}){
 const focused=preserveFocus&&($('sponsors').contains(document.activeElement)||!!document.activeElement?.closest('#history > .sponsor-item'));
 const prevSponsor=selectedSponsor;
 clearSponsorDom();
 currentSponsors=ads;currentSponsorsBot=bot;
 if(!ads.length||!shouldLoadSponsors(sponsorDisplayPreference)){
  selectedSponsor=null;
  if(focused&&current&&conversationVisible())focusHistory();
  return;
 }
 sponsorObserver=sponsorViewWatch(ad=>a.viewSponsor(ad).catch(()=>{if(a===adapter)say('贊助訊息顯示回報失敗')}));
 if(sponsorsInMessageNavigation(sponsorDisplayPreference)){
  for(const [index,ad] of ads.entries()){
   const key='sponsor:'+index,li=document.createElement('li');
   li.setAttribute('role','listitem');li.className='sponsor-item';li.dataset.sponsorId=key;
   const [start,end]=sponsorObserver.marks(ad),h=document.createElement('h4');
   h.className='message-focus sponsor-focus';h.dataset.sponsorId=key;h.tabIndex=-1;
   h.textContent=[sponsorTitle(t,ad,ad.title),ad.message].filter(Boolean).join('\n');
   h.addEventListener('focus',()=>chooseSponsor(key));
   h.addEventListener('click',()=>chooseSponsor(key,true));
   li.append(start,h,end);
   for(const [media,width,alt] of [[ad.photo,160,''],[ad.media,800,ad.media?.document?'贊助影片的靜態畫面':'贊助訊息的圖片']])if(media&&a.sponsorPicture){
    const img=document.createElement('img');img.alt=alt&&t(alt);img.className=alt?'sponsorMedia':'sponsorPhoto';img.hidden=true;li.append(img);void addSponsorPicture(a,img,media,width);
   }
   li.append(...sponsorVideoButton(a,ad),...adLink(a,ad),...sponsorInfo(t,ad));if(ad.canReport)li.append(sponsorReport.button(ad));
   for(const control of li.querySelectorAll('button,a[href],summary'))control.addEventListener('focus',()=>chooseSponsor(key));
   applySponsorTabStops(li,{mobile:mobile(),selected:selectedSponsor===key});
   $('history').append(li);
  }
  placeSponsorItems();
  if(focused&&prevSponsor&&$('history').querySelector('.sponsor-focus[data-sponsor-id="'+prevSponsor+'"]'))chooseSponsor(prevSponsor,true);
  else if(selectedSponsor&&$('history').querySelector('.sponsor-focus[data-sponsor-id="'+selectedSponsor+'"]'))chooseSponsor(selectedSponsor,false);
  else if(selectedMessage!==null)chooseMsg(selectedMessage,focused&&conversationVisible());
  return;
 }
 selectedSponsor=null;
 // Telegram places them above the messages of a bot, and below those of a channel.
 $(bot?'history':'composer').before($('sponsors'));
 $('sponsors').hidden=false;ads.forEach(ad=>{const card=document.createElement('section');card.append(...sponsorText(t,ad,sponsorObserver));
  for(const [media,width,alt] of [[ad.photo,160,''],[ad.media,800,ad.media?.document?'贊助影片的靜態畫面':'贊助訊息的圖片']])if(media&&a.sponsorPicture){
   const img=document.createElement('img');img.alt=alt&&t(alt);img.className=alt?'sponsorMedia':'sponsorPhoto';img.hidden=true;card.append(img);void addSponsorPicture(a,img,media,width);
  }
  card.append(...sponsorVideoButton(a,ad),...adLink(a,ad),...sponsorInfo(t,ad));if(ad.canReport)card.append(sponsorReport.button(ad));
  $('sponsors').append(card)});
 if(focused&&current&&conversationVisible())focusHistory();
}
async function loadSponsors(id,gen,{preserve=false}={}){
 const a=adapter;
 if(!preserve)clearSponsors();
 if(!shouldLoadSponsors(sponsorDisplayPreference)){if(preserve)clearSponsors();return;}
 const bot=!!currentChat()?.bot;
 if(!a?.sponsors||!bot&&currentChat()?.type!=='channel')return;
 // Only channels must stay closed when their sponsored messages cannot be loaded.
 // The setting can change meanwhile, which makes the answer out of date.
 let ads,version;
 do{version=sponsorVersion;ads=await(bot?a.sponsors(id).catch(()=>[]):a.sponsors(id));}while(version!==sponsorVersion&&a===adapter&&shouldLoadSponsors(sponsorDisplayPreference));
 if(gen!==generation||a!==adapter||id!==current||!shouldLoadSponsors(sponsorDisplayPreference))return;
 currentSponsorsLoadedFor=id;
 renderSponsors(a,ads,bot,{preserveFocus:preserve});
}
async function openChat(id,{historicalWindow=null,historicalMid=null}={}){
 if(String(id)!==current)clearTyping();
 if(busy)return;
 if(current===id&&!$('conversationControls').hidden){
  setPane('conversation');focusChatEntry();
  return;
 }
 if(current&&current!==id&&(selectedAttachments.length||parkedAttachments?.files.length)){if(editId){say('請先儲存或取消目前的編輯。');focusCompose();}else{say('請先傳送或移除目前選取的附件，再切換聊天室。');$('attachment').focus();}return;}
 if(current&&current!==id){clearTimeout(readTimer);queuedRead=null;stopVoicePlayback();if(voiceCaptureActive())cancelVoiceCapture();}
 if(current&&current!==id&&!$('conversationControls').hidden){draftSync.leave();saveDraft();}
 current=id;currentDetails=dialogs.find(d=>d.id===id)||currentDetails;callUi.render();setPane('conversation');chooseChat(id);const gen=++generation;unreadDivider?.remove();earlierDivider?.remove();unreadDivider=earlierDivider=null;entryUnreadSnapshot=unreadSnapshot(currentChat());deletedCurrentIds.clear();resetComposerState();clearAttachments();history=[];setHistoryWindow();selectedMessage=null;clearFieldErrors('messageText','attachment');$('conversationTitle').textContent=dialogTitle(currentChat());$('conversationControls').hidden=true;$('conversation').setAttribute('aria-busy','true');say('正在載入聊天…');error('');
 try{
  // Do not open a broadcast channel unless its sponsored messages can also be retrieved.
  await loadSponsors(id,gen);if(gen!==generation)return;
  const revision=liveRevision,result=historicalWindow||await adapter.messages(id);if(gen!==generation)return;
  history=withoutDeleted(historicalWindow?result:mergeMessageWindow(result,history));
  if(historicalWindow&&historicalMid){setHistoryWindow(historicalMid);entryUnreadSnapshot=null;selectedMessage=String(historicalMid);}
  if(!historicalWindow&&revision!==liveRevision)scheduleReconcile('all');
  if(entryUnreadSnapshot){entryUnreadSnapshot={...entryUnreadSnapshot,endId:history.at(-1)?.id||null};
   // Only two extra pages on entry; huge unread backlogs remain honest and
   // navigable with the usual Load earlier control.
   if(entryFocusPreference==='unread')for(let page=0;page<2&&history.length;page++){
    const boundary=unreadBoundary(history,entryUnreadSnapshot);if(boundary&&!boundary.partial)break;
    const prior=history[0].id;
    try{const extra=await adapter.messages(id,prior);if(gen!==generation)return;if(!extra.length)break;merge(extra);if(history[0].id>=prior)break;}catch{break;}
   }
  }
  const openedDialog=currentChat();if(!historicalWindow&&openedDialog&&history.length&&history.at(-1).id>=(openedDialog.latest?.id||0)){openedDialog.latest={id:history.at(-1).id,out:!!history.at(-1).out};}restoreDraft(); $('conversation').removeAttribute('aria-busy');$('conversationControls').hidden=false;activateCloudDraft();refreshVoiceControls();renderHistory();if(historicalWindow&&historicalMid){chooseMsg(historicalMid,true);say('已前往搜尋結果');}else focusChatEntry();
  say('已開啟 {name}，{count} 則訊息',{name:$('conversationTitle').textContent,count:history.length});
 }catch(e){if(gen===generation){$('conversation').removeAttribute('aria-busy');fail(e);if(conversationVisible())$('conversationTitle').focus();}}
}
async function refreshHistory(){if(!current||busy||loadingOlder)return false;const gen=generation,id=current,known=new Set(history.map(m=>m.id));busy=true;try{const result=withoutDeleted(await adapter.messages(id));if(gen!==generation)return;if(historyWindowEnd!==null){stopVoicePlayback();setHistoryWindow();history=result;selectedMessage=result.length?String(result.at(-1).id):null;}else {const first=result[0]?.id,last=result.at(-1)?.id;history=mergeMessageWindow(history.filter(m=>(first&&m.id<first)||(!known.has(m.id)&&(!last||m.id>last))),result);}renderHistory();say('已重新整理訊息');return true;}catch(e){fail(e);return false;}finally{busy=false;refreshVoiceControls();}}
async function older(step=false){if(!current||busy||!history.length||loadingOlder)return;loadingOlder=true;const gen=generation,id=current,before=history[0].id;try{const result=await adapter.messages(id,before);if(gen!==generation)return;merge(result);renderHistory();if(step===true&&selectedMessage===String(before)&&document.activeElement?.closest('#history')){const pos=history.findIndex(x=>x.id===before);if(pos>0)chooseMsg(history[pos-1].id,true);}say(result.length?'已載入 {count} 則較舊訊息':'無更多較舊訊息',{count:result.length});}catch(e){fail(e)}finally{loadingOlder=false}}
function moveMessage(delta){
 const targets=historyNavTargets();
 if(!targets.length)return;
 const i=targets.findIndex(el=>selectedSponsor?el.dataset.sponsorId===selectedSponsor:el.dataset.id===selectedMessage);
 const next=targets[i+delta];
 if(next)focusHistoryTarget(next);
 else if(delta<0&&i===0&&targets[0].dataset.id){focusHistory();older(true);}
}
function focusCompose(){if(current)setPane('conversation');refreshVoiceControls();$('messageText').focus()}
function focusChat(){setPane('chats');if(selectedChat)setRoving($('chatList'),selectedChat,true);else $('filter').focus()}
function focusHistory(){
 if(current)setPane('conversation');
 if(selectedSponsor&&$('history').querySelector('.sponsor-focus[data-sponsor-id="'+selectedSponsor+'"]'))chooseSponsor(selectedSponsor,true);
 else if(selectedMessage)chooseMsg(selectedMessage,true);
 else focusCompose();
}
function progress(v){$('transferWrap').hidden=false;let n=Math.max(0,Math.min(100,Math.round(v*100)));if(!Number.isFinite(n))return;$('transfer').value=n;$('transferText').textContent=n+'%';const bucket=Math.floor(n/10);if(bucket>lastProgressBucket){lastProgressBucket=bucket;say('傳輸進度 {percent}%',{percent:bucket*10})}}
let transferController=null,completeUpload=false;
function startTransfer(){transferController=new AbortController();completeUpload=false;$('cancelTransfer').disabled=false;progress(0);return transferController.signal;}
$('cancelTransfer').addEventListener('click',()=>{transferController?.abort();$('cancelTransfer').disabled=true;say('正在取消傳輸…')});
function finishTransfer(){const focused=document.activeElement===$('cancelTransfer');$('transferWrap').hidden=true;lastProgressBucket=-1;transferController=null;completeUpload=false;if(focused){if(current&&selectedMessage)focusHistory();else focusCompose();}}
// Voice capture is user-initiated, bound to one visible conversation, and
// released before any format conversion or upload. Only explicit Send or a second Ctrl+R sends.
let voiceOwner=null,voiceSending=false,voiceCallActive=false,voiceStatusKey='',voicePreviewUrl=null,voicePreviewBlob=null,voiceElapsedTimer=null,lastVoicePhase='idle';
const voiceErrors={VOICE_UNSUPPORTED:'此瀏覽器不支援安全的 Opus 麥克風錄音。',VOICE_MIC_DENIED:'無法使用麥克風，請檢查權限與裝置。',VOICE_RECORD_FAILED:'語音錄音失敗，未傳送任何內容。',VOICE_MIC_ENDED:'麥克風連線已中斷，錄音已取消。',VOICE_EMPTY:'錄音沒有音訊資料。',VOICE_FORMAT_FAILED:'無法將錄音轉換成 Telegram 所需的單聲道 Ogg Opus，未傳送任何內容。',VOICE_TOO_LARGE:'錄音超過大小限制，已取消。',VOICE_CANCELED:'錄音已取消。'};
const voicePhases={requesting:'正在等待麥克風權限，尚未錄音。',recording:'正在錄音。',paused:'錄音已暫停，麥克風仍連線。',processing:'錄音已停止，正在準備語音訊息。',ready:'錄音已完成，可以試聽或傳送。'};
function canUseVoice(){return !!(adapter?.sendVoice&&current&&!busy&&!pendingSendLimit()&&!currentPendingSend()&&!voiceCallActive&&callUi.getPhase()!=='incoming'&&!editId&&conversationVisible()&&!$('conversationControls').hidden&&currentChat()?.canPost!==false&&document.visibilityState==='visible'&&!document.querySelector('dialog[open]'));}
function canStartVoice(){return canUseVoice()&&voiceRecorder.getPhase()==='idle'&&!selectionRejected&&!selectedAttachments.length&&!$('messageText').value.trim();}
const voiceCaptureActive=()=>voiceRecorder.getPhase()!=='idle'||voiceSending;
function voiceOwnerValid(){return !!voiceOwner&&voiceOwner.adapter===adapter&&voiceOwner.id===current&&voiceOwner.generation===generation;}
const voiceRecorder=createVoiceRecorder({allowed:()=>canUseVoice()&&voiceOwnerValid(),onState:voiceStateChanged,beforeRecording:()=>sounds.play('voice_start',{wait:true}),beforeResume:()=>sounds.stop()});
function writeVoiceStatus(key){voiceStatusKey=key;const text=t(key);if($('voiceStatus').textContent!==text)$('voiceStatus').textContent=text;}
function showVoiceElapsed(){
 const seconds=voiceRecorder.elapsed(),time=String(Math.floor(seconds/60))+':'+String(seconds%60).padStart(2,'0');
 $('voiceElapsed').textContent=t('語音錄音時間：{time}',{time});
}
function refreshVoiceControls(){
 const phase=voiceRecorder.getPhase(),recording=phase==='recording',paused=phase==='paused',capturing=recording||paused,ready=phase==='ready',idle=phase==='idle';
 $('recordVoice').hidden=!idle;$('recordVoice').disabled=!voiceRecorder.supported()||!canStartVoice();
 $('stopVoice').hidden=!capturing;$('stopVoice').disabled=!capturing;
 const pause=$('pauseVoice');pause.hidden=!capturing||!voiceRecorder.canPause();pause.disabled=pause.hidden;
 const pauseLabel=t(paused?'繼續錄音':'暫停錄音');if(pause.textContent!==pauseLabel)pause.textContent=pauseLabel;
 $('cancelVoice').hidden=idle||voiceSending;$('sendVoice').hidden=!ready;$('sendVoice').disabled=voiceSending||busy||!voiceOwnerValid()||voiceCallActive||!!editId||!conversationVisible();
 $('voiceElapsed').hidden=!capturing&&!ready;
 if(capturing||ready)showVoiceElapsed();
 const item=voiceRecorder.getPrepared(),preview=$('voicePreview'),blob=ready&&!voiceSending?item?.blob:null;
 if(voicePreviewBlob!==blob){
  preview.pause();preview.removeAttribute('src');
  if(voicePreviewUrl)URL.revokeObjectURL(voicePreviewUrl);
  voicePreviewUrl=null;voicePreviewBlob=blob;
  if(blob){voicePreviewUrl=URL.createObjectURL(blob);preview.src=voicePreviewUrl;}
  preview.load();
 }
 preview.hidden=!blob;
 if(idle&&!voiceStatusKey&&!voiceRecorder.supported())writeVoiceStatus(voiceErrors.VOICE_UNSUPPORTED);
 else if(voiceStatusKey)writeVoiceStatus(voiceStatusKey);
 // Baseline app integration; after root's common updateSendAvailability()
 // is added, use that helper instead of unconditionally enabling Send.
 updateSendAvailability();
}
function voiceStateChanged({phase,error}){
 const previous=lastVoicePhase;lastVoicePhase=phase;
 if(phase==='processing'&&['recording','paused'].includes(previous))queueMicrotask(()=>{if(['processing','ready'].includes(voiceRecorder.getPhase()))sounds.play('voice_end');});
 if(phase==='idle'&&error==='VOICE_CANCELED'&&['recording','paused','processing','ready'].includes(previous)&&!voiceCallActive&&document.visibilityState==='visible')sounds.play('voice_cancel');
 if(phase==='idle'&&previous==='requesting')sounds.stop();

 clearInterval(voiceElapsedTimer);voiceElapsedTimer=null;
 if(phase==='idle'){voiceOwner=null;writeVoiceStatus(error?voiceErrors[error]||voiceErrors.VOICE_RECORD_FAILED:'');}
 else writeVoiceStatus(voicePhases[phase]||'');
 if(phase==='recording'){showVoiceElapsed();voiceElapsedTimer=setInterval(showVoiceElapsed,1000);}
 const activeId=document.activeElement?.id;refreshVoiceControls();
 if(phase==='requesting'&&activeId==='recordVoice')$('cancelVoice').focus();
 if(phase==='recording'&&activeId==='cancelVoice')$('stopVoice').focus();
 if(phase==='processing'&&['stopVoice','pauseVoice'].includes(activeId))$('cancelVoice').focus();
 if(phase==='ready'&&activeId==='cancelVoice')$('sendVoice').focus();
 if(phase==='idle'&&['cancelVoice','stopVoice','pauseVoice','sendVoice'].includes(activeId)&&!$('recordVoice').disabled)$('recordVoice').focus();
}
function cancelVoiceCapture(){if(voiceRecorder.getPhase()!=='idle')voiceRecorder.cancel('VOICE_CANCELED');}
function setVoiceCallActive(active){if(voiceCallActive===!!active)return;voiceCallActive=!!active;if(voiceCallActive)cancelVoiceCapture();refreshVoiceControls();}
async function startVoice(){
 if(!canStartVoice())return;
 voiceOwner={adapter,id:current,generation};stopVoicePlayback();sounds.stop();await voiceRecorder.start();
}
$('recordVoice').addEventListener('click',startVoice);
$('stopVoice').addEventListener('click',()=>voiceRecorder.stop());
$('pauseVoice').addEventListener('click',()=>voiceRecorder.togglePause());
$('cancelVoice').addEventListener('click',cancelVoiceCapture);
// Only the adapter may announce the network commit boundary. Upload progress
// at 100% is not server acceptance of a voice message.
async function performReliableSend(a,id,attempt){
 activeReliableSends++;syncPendingDepartureGuard();
 try{return await runSendAttempt(attempt,(attempt,commit,acknowledge)=>transmitSendAttempt(a,id,attempt,commit,acknowledge));}
 finally{activeReliableSends--;syncPendingDepartureGuard();}
}
function transmitSendAttempt(a,id,attempt,commit,acknowledge){
 if(attempt.kind==='text')return a.sendTextReliable(id,attempt.payload.text,attempt.payload.reply,attempt.randomId,commit,acknowledge,attempt.payload.formatOptions);
 const signal=startTransfer();
 return a.sendVoice(id,attempt.payload.prepared,attempt.payload.reply,progress,signal,attempt.randomId,()=>{completeUpload=true;$('cancelTransfer').disabled=true;commit();},acknowledge);
}
function clearPendingDraft(attempt){
 // Do not erase new text, a new reply or an independent edit typed while the
 // old operation was pending, and never turn an old retry into a new send.
 const {text,reply}=attempt.payload;
 const ordinary=readOrdinaryDraft();
 if(ordinary.replyTo!==reply)return;
 if(attempt.kind==='text'&&ordinary.text===text&&JSON.stringify(ordinary.entities)===JSON.stringify(attempt.payload.formatOptions?.entities||[])){
  if(editId){drafts.remove(current);}else{replaceComposerText('');clearReply();drafts.remove(current);}
  composerDraftChanged();
 }else if(attempt.kind==='voice'&&!ordinary.text.trim()&&!editId)clearReply();
}
function finishPendingSend(attempt,message){
 if(attempt.adapter!==adapter||String(attempt.peer)!==String(current)||currentPendingSend()!==attempt)return;
 pendingSends.delete(String(current));clearPendingDraft(attempt);draftSync.remoteChanged(current);
 if(message){updateFolderMessage(current,message);merge([message]);renderHistory();say('已確認原本傳送的訊息。');sounds.play(outgoingSoundEvent(soundSettings,!!attempt.payload.reply));}
 else say('已捨棄待確認內容，未重新傳送。');
 renderPendingSend();focusCompose();
}
$('discardPendingSend').addEventListener('click',()=>{const attempt=currentPendingSend();if(attempt&&!busy)finishPendingSend(attempt);});
$('reviewPendingSend').addEventListener('click',async()=>{
 const attempt=currentPendingSend(),a=adapter,id=current,gen=generation;if(!attempt||busy||loadingOlder)return;
 if(attempt.acknowledgedId){
  busy=true;updateSendAvailability();
  try{
   const m=await a.readConfirmedSend(id,attempt.acknowledgedId);
   if(a===adapter&&gen===generation&&currentPendingSend()===attempt&&m?.id===attempt.acknowledgedId)finishPendingSend(attempt,m);
  }catch{if(a===adapter&&gen===generation)say('重新整理失敗，仍無法確認傳送結果。');}
  finally{busy=false;refreshVoiceControls();focusPendingReview();}
 }else{
  const refreshed=await refreshHistory();
  if(a!==adapter||gen!==generation||currentPendingSend()!==attempt)return;
  if(refreshed){reviewSend(attempt);renderPendingSend();say(pendingSendNotice(attempt));if(history.length)chooseMsg(history.at(-1).id,true);else focusCompose();}
  else say('重新整理失敗，仍無法確認傳送結果。');
 }
});
$('retryPendingSend').addEventListener('click',async()=>{
 const attempt=currentPendingSend(),a=adapter,id=current,gen=generation;
 if(!canRetrySend(attempt)||busy||loadingOlder||!conversationVisible())return;
 busy=true;updateSendAvailability();say('正在重試原本的傳送…');
 try{
  const result=await performReliableSend(a,id,attempt);
  if(a!==adapter||gen!==generation)return;
  if(result.status==='sent')finishPendingSend(attempt,result.message);
  else if(result.status==='uncertain')say(pendingSendNotice(attempt));
 }finally{busy=false;finishTransfer();refreshVoiceControls();focusPendingReview();}
});
async function sendVoiceRecording(expectedOwner=voiceOwner){
 const prepared=voiceRecorder.getPrepared();
 if(!prepared||voiceRecorder.getPhase()!=='ready'||voiceSending||expectedOwner!==voiceOwner||!voiceOwnerValid()||!canUseVoice())return false;
 const a=adapter,id=current,gen=generation,reply=replyTo;
 const attempt=createSendAttempt('voice',a.newSendId(),{prepared,reply});
 voiceSending=true;busy=true;refreshVoiceControls();writeVoiceStatus('正在傳送語音訊息。');$('send').disabled=true;
 try{
  const result=await performReliableSend(a,id,attempt);
  if(result.status==='sent'){
   if(voiceRecorder.getPrepared()===prepared)voiceRecorder.cancel();
   if(adapter===a&&gen===generation){
    const m=result.message;updateFolderMessage(id,m);merge([m]);renderHistory();
    if(replyTo===reply)clearReply();
    writeVoiceStatus(a.demo?'語音訊息已在離線示範中加入，沒有上傳。':'語音訊息已傳送。');sounds.play(outgoingSoundEvent(soundSettings,!!reply));focusCompose();
   }
  }else if(result.status==='uncertain'){
   // Move the immutable Blob to peer-bound pending state. Even if a call or
   // chat switch cancels the recorder, this send can be independently reviewed.
   if(voiceRecorder.getPrepared()===prepared)voiceRecorder.cancel();
   rememberUncertainSend(a,id,attempt);
  }else if(voiceRecorder.getPrepared()===prepared)writeVoiceStatus('尚未提出傳送請求，內容仍保留。');
 }finally{voiceSending=false;busy=false;finishTransfer();refreshVoiceControls();focusPendingReview();}
 return true;
}
$('sendVoice').addEventListener('click',()=>sendVoiceRecording());
for(const id of ['messageText','attachment'])$(id).addEventListener(id==='messageText'?'input':'change',refreshVoiceControls);
document.addEventListener('keydown',e=>{
 const command=voiceShortcut(e,{phase:voiceRecorder.getPhase(),inside:!!(current&&conversationVisible()&&!$('conversationControls').hidden&&e.target.closest?.('#conversation')),inModal:!!document.querySelector('dialog[open]'),sending:voiceSending,canStart:canStartVoice()&&voiceRecorder.supported(),canPause:voiceRecorder.canPause()});
 if(!command)return;
 e.preventDefault();
 if(command==='start')startVoice();
 else if(command==='stopAndSend')stopAndSendVoice(voiceRecorder,voiceOwner,owner=>owner===voiceOwner&&voiceOwnerValid(),sendVoiceRecording).catch(fail);
 else if(command==='send')sendVoiceRecording();
 else if(command==='cancel')cancelVoiceCapture();
 else if(command==='togglePause')voiceRecorder.togglePause();
 else if(command==='unavailable')writeVoiceStatus('目前無法開始錄音，請檢查輸入框與錄音按鈕。');
});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&['requesting','recording','paused'].includes(voiceRecorder.getPhase()))cancelVoiceCapture();else refreshVoiceControls();});
window.addEventListener('pagehide',()=>{stopVoicePlayback({restoreFocus:false});cancelVoiceCapture();transferController?.abort();});
for(const d of document.querySelectorAll('dialog'))new MutationObserver(()=>{if(d.open&&['requesting','recording','paused'].includes(voiceRecorder.getPhase()))cancelVoiceCapture();if(d.open&&d.id==='localLockDialog')stopVoicePlayback({restoreFocus:false});}).observe(d,{attributes:true,attributeFilter:['open']});
function canPlayVoiceMessage(m){
 return isAudioMessage(m)&&!currentChat()?.restricted&&!!(adapter?.videoPart&&m.raw?.media?.document?.id||m.file.blob instanceof Blob);
}
function stopVoicePlayback(options){audioPlayer.close(options);}
async function playVoiceMessage(m,opener){
 const a=adapter,id=current;if(!a||!canPlayVoiceMessage(m)||voiceCaptureActive()||voiceCallActive||document.querySelector('dialog[open]'))return;
 // Keep this playback tied to the original peer/document. A replaced,
 // deleted or newly restricted message stops its stream immediately.
 const docId=String(m.raw?.media?.document?.id||'');
 const valid=()=>{const row=history.find(x=>String(x.id)===String(m.id));return !!(a===adapter&&id===current&&conversationVisible()&&canPlayVoiceMessage(row)&&row.file.size===m.file.size&&row.file.kind===m.file.kind&&row.file.name===m.file.name&&String(row.raw?.media?.document?.id||'')===docId&&!localLock.isLocked());};
 const part=async(start,length,signal)=>{
  if(!valid())throw Error('AUDIO_RESTRICTED_OR_REPLACED');
  signal.throwIfAborted();
  const bytes=m.file.blob instanceof Blob?new Uint8Array(await m.file.blob.slice(start,start+length).arrayBuffer()):await a.videoPart(id,m,start,length,signal);
  if(!valid())throw Error('AUDIO_RESTRICTED_OR_REPLACED');
  signal.throwIfAborted();return bytes;
 };
 await audioPlayer.open({message:m,part,valid,opener,focusFallback:()=>{if(current&&conversationVisible())focusHistory();}});
}
let linkReviewOpener=null;
function showLinkReview(link,opener){
 const review=reviewMessageLink(link),d=$('linkReviewDialog');if(!review||d.open||document.querySelector('dialog[open]:not(#videoDialog)'))return;
 linkReviewOpener=opener;
 $('linkReviewLabel').textContent=review.label;$('linkReviewHost').textContent=review.host;$('linkReviewUrl').textContent=review.url;
 $('linkReviewWarnings').replaceChildren(...review.warnings.map(key=>{const li=document.createElement('li');li.textContent=t(key);return li}));
 $('linkReviewWarnings').hidden=!review.warnings.length;
 $('openReviewedLink').href=review.url;d.showModal();$('cancelLinkReview').focus();
}
$('cancelLinkReview').addEventListener('click',()=>$('linkReviewDialog').close());
$('openReviewedLink').addEventListener('click',()=>{setTimeout(()=>{if($('linkReviewDialog').open)$('linkReviewDialog').close()},0)});
$('linkReviewDialog').addEventListener('close',()=>{$('openReviewedLink').removeAttribute('href');for(const id of ['linkReviewLabel','linkReviewHost','linkReviewUrl'])$(id).textContent='';$('linkReviewWarnings').replaceChildren();if(linkReviewOpener?.isConnected)linkReviewOpener.focus();else if(current)focusHistory();linkReviewOpener=null});
function confirmAction(title,description,acceptLabel){return new Promise(resolve=>{const d=$('confirmDialog'),opener=document.activeElement;let confirmed=false;$('confirmTitle').textContent=t(title);$('confirmDescription').textContent=t(description);$('acceptConfirm').textContent=t(acceptLabel);const cancel=()=>d.close(),accept=()=>{confirmed=true;d.close()};$('cancelConfirm').addEventListener('click',cancel,{once:true});$('acceptConfirm').addEventListener('click',accept,{once:true});d.addEventListener('close',()=>{$('cancelConfirm').removeEventListener('click',cancel);$('acceptConfirm').removeEventListener('click',accept);if(opener?.isConnected)opener.focus();resolve(confirmed)},{once:true});d.showModal();$('cancelConfirm').focus()})}
async function downloadMessage(m){
 if(busy||!adapter||!canDownload(m))return;
 const filename=sanitizeFilename(m.file.name),large=requiresSavePicker(m.file.size);
 if(large&&typeof window.showSaveFilePicker!=='function'){error('此瀏覽器不支援大型檔案直接儲存。請使用支援檔案儲存選擇器的瀏覽器再試。');return;}
 busy=true;updateSendAvailability();let writer;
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
 }finally{busy=false;updateSendAvailability();finishTransfer()}
}
let forwardState=null;
function forwardLabel(d){
 return [dialogName(d),d.username?'@'+d.username:'',t(d.type==='group'?'群組':d.type==='channel'?'頻道':'個人聊天'),...dialogBadges(d,t,{includeUnread:false})].filter(Boolean).join(chatSeparator());
}
function renderForwardChoices(){
 const state=forwardState,sel=$('forwardDestination');if(!state)return;const prior=sel.value;
 const query=$('forwardSearch').value.trim().toLocaleLowerCase();sel.replaceChildren();
 for(const d of state.choices.filter(d=>forwardLabel(d).toLocaleLowerCase().includes(query))){
  const opt=document.createElement('option');opt.value=d.id;opt.textContent=forwardLabel(d);sel.append(opt);
 }
 sel.selectedIndex=-1;if(prior&&[...sel.options].some(o=>o.value===prior))sel.value=prior;
 $('forwardSend').disabled=!sel.value||state.sending;$('forwardStatus').textContent=t(sel.options.length?'顯示 {count} 個聊天':'沒有符合的聊天',{count:sel.options.length});
}
async function loadForwardChoices(state){
 const a=state.adapter;if(state.loading)return;state.loading=true;$('forwardMore').disabled=true;$('forwardStatus').textContent=t('載入中…');
 try{
  const matches=await Promise.all([a.dialogs(state.limit,0),a.dialogs(state.limit,1),a.savedDialog?.()]);
  if(forwardState!==state||a!==adapter)return;
  state.choices=uniqueDialogs([...matches[0],...matches[1],...(matches[2]?[matches[2]]:[])]).filter(d=>d.canPost!==false);
  renderForwardChoices();
  $('forwardMore').hidden=matches[0].length<state.limit&&matches[1].length<state.limit;
 }catch{if(forwardState===state)$('forwardStatus').textContent=t('無法載入轉傳目的地。')}
 finally{state.loading=false;if(forwardState===state)$('forwardMore').disabled=false}
}
function showForwardPicker(id,message){
 const a=adapter;if(!a?.forwardMessage||!canForwardMessage(message,currentChat())||$('forwardDialog').open)return;
 const opener=actionOpener?.isConnected?actionOpener:document.activeElement;
 const state={adapter:a,id,message,opener,choices:[],limit:50,loading:false,sending:false};forwardState=state;
 $('forwardSearch').value='';$('forwardDestination').replaceChildren();$('forwardSend').disabled=true;$('forwardCancel').disabled=false;$('forwardMore').hidden=false;
 $('forwardDialog').showModal();$('forwardSearch').focus();loadForwardChoices(state);
}
installSelectNavigation({input:$('forwardSearch'),select:$('forwardDestination'),enabled:()=>!!forwardState&&!forwardState.sending&&!forwardState.loading});
$('forwardSearch').addEventListener('input',renderForwardChoices);
$('forwardDestination').addEventListener('change',()=>{$('forwardSend').disabled=!$('forwardDestination').value||!!forwardState?.sending});
$('forwardMore').addEventListener('click',()=>{if(forwardState){forwardState.limit+=50;loadForwardChoices(forwardState)}});
$('forwardCancel').addEventListener('click',()=>{if(!forwardState?.sending)$('forwardDialog').close()});
$('forwardDialog').addEventListener('cancel',e=>{if(forwardState?.sending)e.preventDefault()});
$('forwardDialog').addEventListener('close',()=>{
 const state=forwardState;forwardState=null;
 if(state?.opener?.isConnected)state.opener.focus();else if(current&&conversationVisible()&&selectedMessage)chooseMsg(selectedMessage,true);
});
$('forwardSend').addEventListener('click',async()=>{
 const state=forwardState,target=state?.choices.find(d=>d.id===$('forwardDestination').value);
 if(!state||state.sending||state.loading||state.adapter!==adapter||state.id!==current||!target||!canForwardMessage(state.message,currentChat()))return;
 state.sending=true;$('forwardSend').disabled=$('forwardCancel').disabled=$('forwardMore').disabled=$('forwardDestination').disabled=$('forwardSearch').disabled=true;$('forwardStatus').textContent=t('正在轉傳…');
 try{
  const messages=await state.adapter.forwardMessage(state.id,state.message,target.id);
  if(state!==forwardState||state.adapter!==adapter)return;
  for(const message of messages)updateFolderMessage(target.id,message);if(target.id===current){merge(messages);renderHistory();}
  $('forwardDialog').close();say('已轉傳至 {name}',{name:dialogName(target)});
 }catch{if(forwardState===state)$('forwardStatus').textContent=t('無法轉傳。請檢查目的地與 Telegram 權限，再確認是否已送達。')}
 finally{
  state.sending=false;
  $('forwardDestination').disabled=$('forwardSearch').disabled=$('forwardCancel').disabled=$('forwardMore').disabled=false;
  if(forwardState===state)$('forwardSend').disabled=!$('forwardDestination').value;
 }
});
function applyCurrentDeletion(ids){
 const focused=document.activeElement?.closest('#history li');
 let changed=false;
 for(const mid of ids){
  deletedCurrentIds.add(mid);
  if(deletedCurrentIds.size>512)deletedCurrentIds.delete(deletedCurrentIds.values().next().value);
  drafts.dropReply(current,mid);if(replyTo===mid||editId===mid)clearReply();
  if(!history.some(m=>m.id===mid))continue;
  const result=afterDeletion(history,mid,selectedMessage);history=result.remaining;selectedMessage=result.selected;changed=true;
 }
 if(changed){renderHistory();if(focused&&!history.length&&!document.querySelector('dialog[open]'))focusCompose();}
 return changed;
}
function receiveDeletion(event){
 const ids=new Set(event.ids),d=currentChat(),isCurrent=isDeletionForChat(event,d);
 if(isCurrent)applyCurrentDeletion(ids);
 const candidates=new Set([...dialogs,...(folderScan?.rows.values()||[]),d].filter(Boolean));
 let changed=false;
 for(const dialog of candidates)if(isDeletionForChat(event,dialog)&&ids.has(dialog.latest?.id)){
  const tail=dialog.id===current&&historyWindowEnd===null?history.at(-1):null;
  dialog.latest=tail?{id:tail.id,out:!!tail.out}:null;changed=true;
 }
 if(changed)renderChats();
}
const reactionUI=createReactionUI({$,t,getLocale,getAdapter:()=>adapter,getChat:currentChat,getMessage:mid=>history.find(m=>m.id===mid),getGeneration:()=>generation,
 isBusy:()=>busy||loadingOlder||settingsTransferBusy||chatActionBusy||voiceCaptureActive(),setBusy:value=>{busy=value;refreshVoiceControls()},
 onChanged:(mid,reactions)=>{const m=history.find(x=>x.id===mid);if(m){m.reactions=reactions;liveRevision++;renderHistory();}},
 focusFallback:focusHistory});
function openReactions(message,opener){
 if(message)reactionUI.open(message,opener,()=>msgLabel(history.find(x=>x.id===message.id)||message));
}
// Only short-poll visible incoming messages that already have reactions,
// as required by Telegram. Bound the page, skip background/other dialogs and
// discard results after a concurrent message change or chat/account switch.
let reactionRefreshRunning=false;
setInterval(async()=>{
 const a=adapter,id=current,gen=generation,revision=liveRevision;
 if(reactionRefreshRunning||!id||!a?.refreshReactionCounts||currentChat()?.isSelf||!conversationVisible()||isPageBackground()||busy||loadingOlder||document.querySelector('dialog[open]'))return;
 const box=$('history').getBoundingClientRect();
 const ids=[],models=new Map(history.map(m=>[String(m.id),m]));
 for(const control of $('history').querySelectorAll('.message-focus[data-id]')){
  if(ids.length>=30)break;
  const rect=control.getBoundingClientRect();
  if(rect.bottom<=Math.max(0,box.top)||rect.top>=Math.min(innerHeight,box.bottom))continue;
  const m=models.get(control.dataset.id);
  if(m&&!m.out&&!m.reactions?.tags&&(m.raw?.reactions||m.reactions?.results.some(r=>r.count>0)))ids.push(m.id);
 }
 if(!ids.length)return;
 reactionRefreshRunning=true;
 try{
  const patches=await a.refreshReactionCounts(id,ids);
  if(a!==adapter||id!==current||gen!==generation||revision!==liveRevision||busy||document.querySelector('dialog[open]'))return;
  let changed=false;
  for(const patch of patches){const m=history.find(x=>x.id===patch.mid);if(m&&JSON.stringify(m.reactions)!==JSON.stringify(patch.reactions)){m.reactions=patch.reactions;changed=true;}}
  if(changed){liveRevision++;renderHistory();}
 }catch{}finally{reactionRefreshRunning=false;}
},20000);
const pollUI=createPollUI({$,t,getAdapter:()=>adapter,getChat:currentChat,
 isBusy:()=>busy||loadingOlder||settingsTransferBusy||chatActionBusy||voiceCaptureActive()||!!currentPendingSend()||pendingSendLimit(),setBusy:value=>{busy=value;refreshVoiceControls()},
 onChanged:m=>{if(history.some(x=>x.id===m.id)){merge([m]);renderHistory()}},
 onCreated:m=>{updateFolderMessage(current,m);merge([m]);renderHistory();sounds.play(outgoingSoundEvent(soundSettings,false));},
 focusFallback:focusHistory,say});
 $('createPoll').addEventListener('click',()=>pollUI.openCreate($('createPoll')));
const pinUI=createPinUI({$,t,getAdapter:()=>adapter,getChat:currentChat,isBusy:()=>busy||loadingOlder||settingsTransferBusy,
 setBusy:value=>{busy=value;refreshVoiceControls();},summary:msgLabel,say,focusFallback:focusHistory,canJump:mid=>!deletedCurrentIds.has(mid),
 onChanged:patch=>{const message=history.find(x=>x.id===patch.id);if(message)message.pinned=patch.pinned;renderHistory()},
 onJump:(window,mid)=>{clearTimeout(readTimer);stopVoicePlayback();setHistoryWindow(mid);history=withoutDeleted(window);selectedMessage=String(mid);setPane('conversation');renderHistory({focus:true});say('已前往置頂訊息')}
});
const batchUI=createBatchUI({$,t,getAdapter:()=>adapter,getChat:currentChat,getHistory:()=>history,getSelected:()=>selectedMessage,
 isBusy:()=>busy||loadingOlder||settingsTransferBusy||chatActionBusy,setBusy:value=>{busy=value;refreshVoiceControls()},summary:msgLabel,dialogName,focusFallback:focusHistory,
 onForward:(target,messages)=>{for(const m of messages)updateFolderMessage(target.id,m);if(target.id===current){merge(messages);renderHistory();}},
 onDelete:(id,ids)=>{const d=currentChat();if(d?.id!==id)return;receiveDeletion({channelId:d.channelBacked?id:null,ids});}
});
$('batchOpen').addEventListener('click',()=>batchUI.open($('batchOpen')));
let deleteState=null;
function openDelete(message,opener=document.activeElement){
 const a=adapter,id=current,gen=generation,d=$('deleteDialog');
 const scopes=a?.deleteOptions?.(id,message)||[];
 if(!scopes.length||busy||loadingOlder||document.querySelector('dialog[open]'))return;
 deleteState={a,id,gen,message,opener,pending:false,completed:false};
 $('deleteSummary').textContent=msgLabel(message);$('deleteStatus').textContent='';
 $('deleteLocal').hidden=!scopes.includes('local');$('deleteEveryone').hidden=!scopes.includes('everyone');
 $('deleteLocal').disabled=$('deleteEveryone').disabled=$('cancelDelete').disabled=false;
 d.showModal();$('cancelDelete').focus();
}
$('cancelDelete').addEventListener('click',()=>{if(!deleteState?.pending)$('deleteDialog').close()});
$('deleteDialog').addEventListener('cancel',e=>{if(deleteState?.pending)e.preventDefault()});
$('deleteDialog').addEventListener('close',()=>{
 const state=deleteState;deleteState=null;$('deleteSummary').textContent='';$('deleteStatus').textContent='';
 if(!state||state.a!==adapter||state.gen!==generation)return;
 if(state.completed)focusHistory();else if(state.opener?.isConnected)state.opener.focus();else focusHistory();
});
async function executeDelete(scope){
 const state=deleteState;
 if(!state||state.pending||state.a!==adapter||state.gen!==generation||state.id!==current||busy)return;
 const message=history.find(m=>m.id===state.message.id);
 if(!state.a.deleteOptions(state.id,message).includes(scope)){
  $('deleteStatus').textContent=t('無法確認刪除結果。請關閉並重新整理，確認訊息狀態。');$('deleteLocal').disabled=$('deleteEveryone').disabled=true;$('cancelDelete').focus();return;
 }
 state.pending=true;busy=true;updateSendAvailability();
 $('deleteStatus').textContent=t('正在刪除訊息…');$('deleteStatus').focus();
 $('deleteLocal').disabled=$('deleteEveryone').disabled=$('cancelDelete').disabled=true;
 let timer;
 try{
  // A network timeout is not a confirmed failure or success. Leave the
  // destructive buttons disabled until the user refreshes the history.
  const ok=await Promise.race([state.a.remove(state.id,message,scope),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('DELETE_TIMEOUT')),25000)})]);
  if(!ok)throw Error('DELETE_UNCONFIRMED');
  if(state!==deleteState||state.a!==adapter||state.gen!==generation)return;
  applyCurrentDeletion([message.id]);
  const d=currentChat(),cached=folderScan?.rows.get(state.id);
  // If the deleted message was the last in the chat, the last remaining
  // visible tail is a valid local approximation; a historical window is not.
  for(const detail of new Set([d,cached].filter(Boolean)))if(detail.latest?.id===message.id){
   const last=historyWindowEnd===null?history.at(-1):null;detail.latest=last?{id:last.id,out:!!last.out}:null;
  }
  renderChats();renderHistory();state.completed=true;$('deleteDialog').close();
  say(scope==='everyone'?'已為所有人刪除訊息':'已為我刪除訊息');
 }catch{
  if(state===deleteState){$('deleteStatus').textContent=t('無法確認刪除結果。請關閉並重新整理，確認訊息狀態。');$('cancelDelete').disabled=false;$('cancelDelete').focus();}
 }finally{clearTimeout(timer);state.pending=false;busy=false;$('cancelDelete').disabled=false;refreshVoiceControls();}
}
$('deleteLocal').addEventListener('click',()=>executeDelete('local'));
$('deleteEveryone').addEventListener('click',()=>executeDelete('everyone'));
function closeActions(){if($('actionsDialog').open)$('actionsDialog').close()}
function showActions(opener){
 const m=findMsg();if(!m||$('actionsDialog').open)return;
 const id=current;actionOpener=opener;$('actionSummary').textContent=msgLabel(m);const buttons=$('actionButtons');buttons.replaceChildren();
 const action=(label,fn)=>buttons.append(button(label,async()=>{closeActions();try{await fn()}catch(e){fail(e)}}));
 if(adapter?.batchMessages)action('選取多則訊息',()=>batchUI.open(actionOpener));
 if(!currentChat()?.forum||m.forumTopic===1)action('回覆',()=>beginReply(m));
 if(adapter?.getReactionDetails&&reactionCanOpen(m,currentChat()))action('查看或變更表情回應',()=>{if(id===current)openReactions(history.find(x=>x.id===m.id),actionOpener)});
 if(m.poll)action('查看投票',()=>pollUI.openVote(m,actionOpener));
 if(m.out&&m.text&&!m.rich&&!m.poll)action('編輯',()=>beginEdit(m));
 if(adapter?.setMessagePinned&&pinScopes(m,currentChat()).length)action(m.pinned?'取消置頂訊息':'置頂訊息',()=>pinUI.openChange(m,actionOpener));
 if(canForwardMessage(m,currentChat())&&adapter.forwardMessage)action('轉傳',()=>showForwardPicker(id,m));
 if(!m.restricted&&m.text)action('複製文字',async()=>{await navigator.clipboard.writeText(publicMessageText(m,t));say('已複製')});
 if(canDownload(m))action(t('下載 {filename}',{filename:m.file.name}),()=>downloadMessage(m));
 if(adapter?.deleteOptions?.(id,m).length)action('刪除訊息',()=>openDelete(m,actionOpener));
 $('actionsDialog').showModal();buttons.querySelector('button')?.focus();
}
$('actionsDialog').addEventListener('close',()=>{if(document.activeElement===document.body){if(actionOpener?.isConnected)actionOpener.focus();else if(conversationVisible()&&selectedMessage)chooseMsg(selectedMessage,true);}});
$('closeActions').addEventListener('click',closeActions);
installActionNavigation($('actionsDialog'));
installActionNavigation($('chatMenuDialog'));
// Handle browser/AT-delivered Shift+F10 in capture phase before focus moves.
let contextKey=null,contextSuppressUntil=0;
function ownedContextTarget(target){
 if(!target?.closest||target.closest('input,textarea,select,[contenteditable=true]'))return null;
 const chat=target.closest('#chatList button[data-id]');
 if(chat)return {chat};
 const row=target.closest('#history > li'),message=row?.querySelector('.message-focus[data-id]');
 if(message)return {message,opener:target===message||target.matches('button,a[href],summary')?target:message};
 return null;
}
function openOwnedContext(target){
 if(target.chat){chooseChat(target.chat.dataset.id);showChatMenu(target.chat.dataset.id,target.chat,{fromList:true});}
 else{chooseMsg(target.message.dataset.id);showActions(target.opener);}
}
function interceptContext(e){e.preventDefault();e.stopImmediatePropagation();}
document.addEventListener('keydown',e=>{
 if(!contextMenuShortcut(e))return;
 const now=Date.now(),active=document.querySelector('dialog[open]');
 if(active){if(now<contextSuppressUntil&&['actionsDialog','chatMenuDialog'].includes(active.id))interceptContext(e);return;}
 const target=adapter&&ownedContextTarget(e.target);if(!target)return;
 interceptContext(e);contextKey=e.key;contextSuppressUntil=now+1000;
 if(!e.repeat&&!busy&&!loadingOlder)openOwnedContext(target);
},{capture:true});
document.addEventListener('keyup',e=>{
 if(e.key!==contextKey)return;
 if(Date.now()<contextSuppressUntil){interceptContext(e);contextSuppressUntil=Date.now()+650;}
 contextKey=null;
},{capture:true});
document.addEventListener('contextmenu',e=>{
 const active=document.querySelector('dialog[open]'),target=adapter&&ownedContextTarget(e.target);
 const ownedMenu=active&&['actionsDialog','chatMenuDialog'].includes(active.id);
 if(Date.now()<contextSuppressUntil&&(target||ownedMenu)){interceptContext(e);return;}
 // Some assistive technology dispatches only a keyboard contextmenu event.
 // Preserve deliberate pointer browser menus on independent links and inputs.
 if(!active&&target&&keyboardContextMenuEvent(e)){interceptContext(e);if(!busy&&!loadingOlder)openOwnedContext(target);}
},{capture:true});
$('chatList').addEventListener('keydown',e=>{
 const list=$('chatList'),key=chatLetterKey(e);
 if(key){
  const rows=[...list.querySelectorAll('button[data-id]')];
  const index=rows.indexOf(e.target);
  if(index<0)return;
  const next=nextChatByLetter(key,index,rows.map(b=>b.dataset.chatName));
  if(next>=0){e.preventDefault();chooseChat(rows[next].dataset.id,true);}
  return;
 }
 movement(list,e,chooseChat,(e,b)=>{if(e.key==='ArrowRight'){e.preventDefault();openChat(b.dataset.id)}});
});
$('history').addEventListener('keydown',e=>{
 if(e.target===unreadDivider?.firstElementChild&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&e.keyCode!==229){
  const b=unreadBoundary(history,entryUnreadSnapshot);if(!b)return;
  const pos=history.findIndex(m=>m.id===b.id);
  if(['ArrowDown','Enter',' '].includes(e.key)){e.preventDefault();chooseMsg(b.id,true);return;}
  if(e.key==='ArrowUp'){e.preventDefault();if(pos>0)chooseMsg(history[pos-1].id,true);else{chooseMsg(b.id,true);older(true);}return;}
  if(e.key==='Home'||e.key==='End'){e.preventDefault();chooseMsg((e.key==='Home'?history[0]:history.at(-1)).id,true);return;}
  if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();focusCompose();return;}
  if(e.key==='ArrowLeft'){e.preventDefault();focusChat();return;}
 }

 const sponsorHeading=e.target.closest('#history > .sponsor-item')?.querySelector('.sponsor-focus[data-sponsor-id]');
 if(sponsorHeading&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing){
  const targets=historyNavTargets(),index=targets.indexOf(sponsorHeading);
  if(['ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)&&(e.target===sponsorHeading||(!mobile()&&e.target.matches('button,a[href],summary')))){
   e.preventDefault();
   const next=nextIndex(e.key,index,targets.length);
   if(next!==null&&next>=0)focusHistoryTarget(targets[next]);
   return;
  }
  if(e.target===sponsorHeading){
   if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();focusCompose();}
   else if(e.key==='ArrowLeft'){e.preventDefault();focusChat();}
  }else if(e.key==='Escape'){e.preventDefault();chooseSponsor(sponsorHeading.dataset.sponsorId,true);}
  return;
 }
 const heading=e.target.closest('#history li')?.querySelector('.message-focus[data-id]');
 if(!heading||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
 if(deleteShortcut(e)&&(e.target===heading||e.target.classList.contains('message-options'))){
  const m=history.find(m=>String(m.id)===heading.dataset.id);if(adapter?.deleteOptions?.(current,m)?.length){e.preventDefault();chooseMsg(m.id);openDelete(m,e.target);}return;
 }
 if(e.target===heading){
  if(['ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)){
   e.preventDefault();
   const targets=historyNavTargets(),index=targets.indexOf(heading);
   if(index===0&&e.key==='ArrowUp'){older(true);return;}
   const next=nextIndex(e.key,index,targets.length);
   if(next!==null&&next>=0)focusHistoryTarget(targets[next]);
   return;
  }
  if(e.key==='Enter'||(mobile()&&e.key===' ')){e.preventDefault();showActions(heading);}
  else if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();focusCompose();}
  else if(e.key==='ArrowLeft'){e.preventDefault();focusChat();}
 }else if(e.target.matches('button,a[href],summary.message-rich-toggle,.message-spoiler-text')){
  if(!mobile()&&['ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)){
   e.preventDefault();chooseMsg(heading.dataset.id,true);
   const targets=historyNavTargets(),index=targets.indexOf(heading);
   if(index===0&&e.key==='ArrowUp'){older(true);return}
   const next=nextIndex(e.key,index,targets.length);if(next!==null&&next>=0)focusHistoryTarget(targets[next]);return;
  }
  if(e.key==='Escape'){e.preventDefault();chooseMsg(heading.dataset.id,true)}
 }
});
const chatExportUI=createChatExportUI({$,t,getLocale,getDefaults:()=>({...exportPrefs}),getAdapter:()=>adapter,getCurrent:()=>current,isBusy:()=>busy||settingsTransferBusy,setBusy:value=>{busy=value;updateSendAvailability();},confirm:confirmAction,onError:error,onSaved:async a=>{if(a===adapter){await refreshChats();if(currentChat()?.isSelf)await refreshHistory();}}});
let chatMenuOpener=null,chatActionBusy=false;
function patchChatMetadata(id,patch){
 const visible=dialogs.find(d=>d.id===id),cached=folderScan?.rows.get(id),detail=currentDetails?.id===id?currentDetails:null;
 for(const d of new Set([visible,cached,detail].filter(Boolean)))applyDialogPatch(d,patch);
 if(currentFolder()&&folderScan)renderCustomFolder(folderScan);else renderChats();
}
const secretFeature=__X32GRAM_EXPERIMENTAL_SECRET_CHATS__;
const secretUI=createSecretUI({$,t,scope:sessionScope,getContext:()=>adapter?.demo?{demo:true}:tabOwnership.isOwned()?adapter?.secretContext?.():null,confirm:confirmAction,isLocked:()=>localLock.isLocked()});
$('secretChatsBtn').hidden=!secretFeature;
$('secretChatsBtn').addEventListener('click',()=>{if(secretFeature)secretUI.open(null,$('secretChatsBtn'))});
window.addEventListener('pagehide',()=>secretUI.terminate());
new MutationObserver(()=>{if($('localLockDialog').open&&secretUI.isOpen())void secretUI.close()}).observe($('localLockDialog'),{attributes:true,attributeFilter:['open']});
const forumUI=createForumUI({$,t,getAdapter:()=>adapter,onSnapshot:rememberDialogSnapshot,isBusy:()=>busy});
function showChatMenu(targetId=current,opener=document.activeElement,{fromList=false}={}){
 const d=dialogs.find(x=>x.id===targetId)||(targetId===current?currentChat():null),modal=$('chatMenuDialog');
 if(!d||!adapter||busy||chatActionBusy||modal.open||(!fromList&&$('conversationControls').hidden))return;
 const id=d.id,a=adapter,menu=$('chatMenuButtons');menu.replaceChildren();chatMenuOpener=opener;
 $('chatMenuTitle').textContent=t('聊天室選單：{name}',{name:dialogName(d)});
 const action=(label,fn)=>menu.append(button(label,async()=>{if(chatActionBusy)return;chatActionBusy=true;modal.close();try{await fn()}catch(e){fail(e)}finally{chatActionBusy=false;if(fromList&&!opener?.isConnected&&document.activeElement===document.body)focusChat();}}));
 if(secretFeature&&eligibleSecretTarget(d))action('開始秘密聊天',()=>secretUI.open(d,opener));
 if(a.setMuted&&!d.isSelf)action(d.muted?'取消靜音聊天室':'靜音聊天室',async()=>{
  const next=!d.muted,patch=await a.setMuted(id,next);if(a!==adapter)return;patchChatMetadata(id,patch);say(next?'聊天室已靜音':'聊天室已取消靜音');
 });
 if(d.forum&&a.forumTopics&&a.forumMessages)action('檢視論壇主題',()=>forumUI.open(a,id,opener,dialogName(d)));
 if(a.setUnread&&!d.isSelf&&!d.forum)action(hasUnread(d)?'標記為已讀':'將聊天室標記為未讀',async()=>{
  const unread=!hasUnread(d);if(id===current){clearTimeout(readTimer);queuedRead=null;}
  if(pendingReads.has(id))await pendingReads.get(id);if(a!==adapter)return;
  const patch=await a.setUnread(id,unread);if(a!==adapter)return;patchChatMetadata(id,patch);
  if(!unread&&d.latest?.id)lastRead.set(id,d.latest.id);
  say(unread?'聊天室已標記為未讀':'聊天室已標記為已讀');
 });
 if(a.setPinned&&typeof chatFolder!=='string')action(d.pinned?'取消置頂聊天室':'置頂聊天室',async()=>{
  const next=!d.pinned;await a.setPinned(id,next);d.pinned=next;try{await refreshChats()}catch{}say(d.pinned?'聊天室已置頂':'聊天室已取消置頂');
 });
 if(a.setArchived&&!d.isSelf)action(d.archived?'取消封存聊天室':'封存聊天室',async()=>{
  const next=!d.archived;await a.setArchived(id,next);d.archived=next;const cached=folderScan?.rows.get(id);if(cached)cached.archived=next;try{await refreshChats()}catch{}say(d.archived?'聊天室已封存':'聊天室已取消封存');
 });
 if(!fromList&&a.pinnedMessages&&a.replyContext)action('查看置頂訊息',()=>pinUI.openList($('chatMenuBtn')));
 if(!fromList&&a.searchMessages)action('搜尋聊天訊息',()=>openChatSearch($('chatMenuBtn')));
 if(!fromList&&a.sharedMessages)action('共享媒體、檔案及連結',()=>discoveryUI.open('shared',$('chatMenuBtn'),dialogName(currentChat())));
 if(!fromList&&a.exportChat&&a.exportChatInfo?.(id)&&!a.exportChatInfo(id).restricted)action('匯出聊天紀錄',()=>chatExportUI.open(a,id,$('chatMenuBtn')));
 if(!fromList){action('前往最新訊息',goToLatest);action('前往輸入框',focusCompose);action('重新整理',refreshHistory);}
 modal.showModal();menu.querySelector('button')?.focus();
}
$('chatMenuBtn').addEventListener('click',()=>showChatMenu());
$('chatList').addEventListener('contextmenu',e=>{const b=e.target.closest('button[data-id]');if(!b)return;e.preventDefault();chooseChat(b.dataset.id,true);showChatMenu(b.dataset.id,b,{fromList:true})});
$('closeChatMenu').addEventListener('click',()=>$('chatMenuDialog').close());
$('chatMenuDialog').addEventListener('close',()=>{if(document.activeElement===document.body&&chatMenuOpener?.isConnected)chatMenuOpener.focus()});
$('savedMessages').addEventListener('click',openSaved);
$('archiveChats').addEventListener('click',()=>switchChatFolder(chatFolder===1?0:1));
$('chatFolders').addEventListener('change',()=>{const v=$('chatFolders').value;switchChatFolder(v==='0'?0:v==='1'?1:v,{keepFocus:true})});
$('refreshChats').addEventListener('click',async()=>{try{await refreshFolders();await refreshChats();say($('chatCount').textContent)}catch(e){fail(e)}});
document.addEventListener('keydown',e=>{
 if(!adapter||busy)return;
 const command=keyboardSettings.command(e,{inModal:!!document.querySelector('dialog[open]'),inInput:!!e.target.closest?.('input,textarea,select,[contenteditable=true]')});
 if(!command)return;
 e.preventDefault();
 if(command==='saved'){openSaved();return}
 if(command==='archive'){switchChatFolder(chatFolder===1?0:1);return}
 if(command==='chatMenu'){const row=document.activeElement?.closest('#chatList button[data-id]');if(row)showChatMenu(row.dataset.id,row,{fromList:true});else showChatMenu();return}
 if(command==='previousFolder'||command==='nextFolder'){const options=[...$('chatFolders').options],i=options.findIndex(o=>o.value===String(chatFolder));const v=options[Math.max(0,Math.min(options.length-1,i+(command==='previousFolder'?-1:1)))]?.value;if(v)switchChatFolder(v==='0'?0:v==='1'?1:v);return}
 if(command==='filter'){setPane('chats');$('filter').focus();$('filter').select();return}
 const list=dialogs.filter(d=>dialogName(d).toLowerCase().includes($('filter').value.toLowerCase().trim()));
 const id=command==='firstChat'?list[0]?.id:command==='lastChat'?list.at(-1)?.id:adjacentChat(list,current||selectedChat,command==='previousChat'?-1:1);
 if(id)openChat(id);
});
$('filter').addEventListener('input',()=>{renderChats();clearTimeout(filterTimer);filterTimer=setTimeout(()=>say($('chatCount').textContent),250)});
$('moreChats').addEventListener('click',async()=>{if(currentFolder()){resumeCustomFolder();return;}chatLimit+=50;try{await refreshChats();say('已載入 {count} 個聊天',{count:dialogs.length})}catch(e){fail(e)}});
$('prev').addEventListener('click',()=>moveMessage(-1));$('next').addEventListener('click',()=>moveMessage(1));$('actions').addEventListener('click',()=>showActions($('actions')));$('older').addEventListener('click',older);$('refresh').addEventListener('click',refreshHistory);
$('backChats').addEventListener('click',focusChat);$('toLast').addEventListener('click',goToLatest);$('toCompose').addEventListener('click',focusCompose);
$('cancelReply').addEventListener('click',()=>{if(busy)return;clearReply();focusCompose()});
$('discardSavedEdit').addEventListener('click',()=>{if(busy||editId||!current)return;drafts.removeEdit(current);showComposerState();focusCompose();say('已捨棄暫存的編輯。');});
$('messageText').addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();if(busy)return;if(editId||replyTo){clearReply();focusCompose();}else focusHistory()}else if(e.key==='Enter'&&e.ctrlKey){e.preventDefault();if(!$('send').disabled)$('composer').requestSubmit()}});
$('composer').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!adapter||!current||voiceCaptureActive()||currentPendingSend()||pendingSendLimit()||composerComposing)return;
 syncComposerFormatting();const text=$('messageText').value,files=selectedAttachments.slice(),a=adapter,id=current,gen=generation,reply=replyTo,wasEditing=!!editId,entities=composerEntities.slice();
 clearFieldErrors('messageText','attachment');error('');$('attachmentStatus').textContent='';
 if(selectionRejected){validateAttachments();$('attachment').focus();return;}
 if(!text.trim()&&!files.length){fieldError('messageText','請輸入訊息或選擇附件。');say('訊息未傳送：請輸入文字或選擇附件。');focusCompose();return;}
 if(!validateAttachments()){$('attachment').focus();return;}
 busy=true;$('messageText').readOnly=true;updateSendAvailability();
 try{
  if(files.length){
   const signal=startTransfer(),group=!!(files.length>1&&$('groupAttachments').checked&&a.sendAttachmentGroup);
   const result=await sendAttachmentBatch({files,text,group,signal,
    sendOne:(file,caption,upload,commit)=>a.sendAttachment(id,file,caption,reply,upload,signal,commit,{entities:caption?entities:[]}),
    sendGroup:(items,caption,upload,commit)=>a.sendAttachmentGroup(id,items,caption,reply,upload,signal,commit,{entities:caption?entities:[]}),
    onProgress:progress,
    onStage:({index,total,committing,group})=>{
     if(a!==adapter||gen!==generation)return;
     completeUpload=committing;$('cancelTransfer').disabled=committing||signal.aborted;
     $('attachmentStatus').textContent=t(group?(committing?'正在傳送 {total} 個群組附件，請稍候…':'正在準備 {total} 個群組附件…'):(committing?'正在傳送附件 {index}／{total}…':'正在準備附件 {index}／{total}…'),{index,total});
    }
   });
   if(a!==adapter||gen!==generation)return;
   for(const row of result.sent)updateFolderMessage(id,row);
   merge(result.sent);renderHistory();
   selectedAttachments=result.remaining;$('attachment').value='';renderAttachments();
   if(result.captionConsumed)replaceComposerText('');
   if(!selectedAttachments.length){$('groupAttachments').checked=false;clearReply();drafts.remove(id);}else saveDraft();composerDraftChanged();
   if(result.sent.length)sounds.play(outgoingSoundEvent(soundSettings,!!reply));
   const stopped=result.failed||result.canceled||result.uncertain.length;
   const status=stopped?t('附件傳送已停止。已確認 {sent} 個，保留 {remaining} 個尚未傳送的附件。',{sent:result.sent.length,remaining:result.remaining.length}):t('已傳送 {count} 個附件。',{count:result.sent.length});
   const uncertain=result.uncertain.length?' '+t('無法確認 {count} 個附件的傳送結果。請重新整理聊天室並確認後再重新選取，不會自動重試。',{count:result.uncertain.length}):'';
   $('attachmentStatus').textContent=status+uncertain;
   if(document.activeElement===$('cancelTransfer')||document.activeElement===document.body||document.activeElement===$('send')||document.activeElement===$('messageText'))focusCompose();
  }else{
   let m;
   if(wasEditing)m=await a.edit(id,editId,text,{keepSpoiler:editKeepsSpoiler,expectedText:editBaseText,expectedEntities:editBaseEntities,entities});
   else{
    const attempt=createSendAttempt('text',a.newSendId(),{text,reply,formatOptions:{entities:structuredClone(entities)}});
    const result=await performReliableSend(a,id,attempt);
    if(result.status==='uncertain'){rememberUncertainSend(a,id,attempt);return;}
    if(result.status!=='sent'){say('尚未提出傳送請求，內容仍保留。');return;}
    m=result.message;
   }
   if(a!==adapter||gen!==generation)return;
   if(!wasEditing)updateFolderMessage(id,m);
   merge([m]);renderHistory();if(wasEditing)finishEdit();else{replaceComposerText('');clearAttachments();clearReply();drafts.remove(id);composerDraftChanged();}say('訊息已傳送或更新');if(!wasEditing)sounds.play(outgoingSoundEvent(soundSettings,!!reply));focusCompose();
  }
 }catch(e){if(e.message==='COMPOSER_EDIT_CHANGED'){say('原始訊息已在其他裝置更新；請取消編輯後重新載入。');}else if(e.message==='COMPOSER_FORMAT_UNSUPPORTED'){say('此訊息含有尚未支援的格式，無法安全編輯。');}else if(transferController?.signal.aborted&&!completeUpload)say('傳輸已取消');else fail(e)}
 finally{busy=false;$('messageText').readOnly=false;finishTransfer();refreshVoiceControls();focusPendingReview();}
});
// Reconnect, folder-order changes and update gaps trigger a debounced,
 // bounded reconciliation. Never jump from a historical context to the tail.
function scheduleReconcile(kind='all'){
 if(!adapter)return;
 liveRevision++;
 const rank={dialogs:1,folders:2,all:3};
 if(!reconcileKind||rank[kind]>rank[reconcileKind])reconcileKind=kind;
 clearTimeout(reconcileTimer);reconcileTimer=setTimeout(runReconcile,650);
}
async function runReconcile(){
 if(!adapter||!reconcileKind)return;
 if(busy||loadingOlder||chatActionBusy||reconcileRunning){reconcileTimer=setTimeout(runReconcile,650);return;}
 const a=adapter,kind=reconcileKind,id=current,gen=generation;reconcileKind=null;reconcileRunning=true;
 try{
  if(kind!=='dialogs'||currentFolder())await refreshFolders({preserve:true});
  if(adapter!==a)return;
  await refreshChats();
  if(kind!=='all'||!id||adapter!==a||current!==id||generation!==gen||busy)return;
  const revision=liveRevision,ids=history.map(m=>m.id).slice(-MAX_RECONCILE_MESSAGES);
  const check=await a.reconcileMessages?.(id,ids);
  let added=[],gap=false;
  if(historyWindowEnd===null){
   let page=await a.messages(id);added=page;
   // If the new tail does not overlap loaded history, try two bounded earlier
   // pages. A disjoint snapshot cannot be stitched in as though it were complete.
   const known=new Set(ids);
   for(let attempt=0;attempt<2&&added.length&&ids.length&&!added.some(m=>known.has(m.id));attempt++){
    const earlier=await a.messages(id,added[0].id);if(!earlier.length)break;added=mergeMessageWindow(earlier,added);
   }
   if(ids.length&&added.length&&!added.some(m=>known.has(m.id))){
    added=[];gap=true;
   }
  }
  if(adapter!==a||current!==id||generation!==gen||busy||revision!==liveRevision){if(adapter===a)scheduleReconcile('all');return;}
  if(check?.deleted?.length)applyCurrentDeletion(check.deleted);
  if(gap&&history.length){setHistoryWindow(history.at(-1).id);say('重新連線後尚有較新的訊息，請在聊天室選單前往最新訊息。');}
  merge(check?.updated||[]);merge(added);renderHistory();
 }catch{}finally{reconcileRunning=false;if(adapter===a&&reconcileKind){clearTimeout(reconcileTimer);reconcileTimer=setTimeout(runReconcile,650);}}
}
function announceIncoming(){incomingCount++;clearTimeout(incomingTimer);incomingTimer=setTimeout(()=>{say('收到 {count} 則新訊息，焦點未移動',{count:incomingCount});incomingCount=0},500)}
async function begin(a){if(!a.demo&&(pageFrozen||!tabOwnership.isOwned()))throw Error('TAB_OWNERSHIP_REQUIRED');draftSync.configure(a,false);$('cloudDraftEnabled').checked=false;adapter=a;await callUi.bind(a);$('rememberSessionWrap').hidden=!!a.demo;updateUploadLimit();setPane('chats');$('welcome').hidden=true;$('app').hidden=false;$('account').textContent=a.demo?t(a.account):a.account;$('logout').textContent=t(a.demo?'離開示範':'登出 Telegram');renderSettingsAccount();unsubscribe=a.subscribe((id,m,meta={})=>{
 if(adapter!==a)return;
 liveRevision++;
 let d=dialogs.find(d=>d.id===id)||folderScan?.rows.get(id)||(current===id?currentChat():null);
 const visible=id===current&&conversationVisible();
 // If the authoritative dialog lookup already includes the event, don't
 // increment its unread count again. Display only the matching real peer.
 const hadDialog=!!d;
 if(!d&&meta.dialog?.id===id)d=rememberDialogSnapshot(meta.dialog);
 const wasNew=hadDialog?noteDialogMessage(d,m,{visible})|| (!!meta.authoritative&&!m.out&&m.id>(d?.readInboxMaxId||0)):!!d&&!m.out&&m.id>(d.readInboxMaxId||0);
 if(wasNew&&d){
  d.lastDate=Math.max(d.lastDate||0,m.date||0);
  const cached=folderScan?.rows.get(id);if(cached&&cached!==d){noteDialogMessage(cached,m,{visible});cached.lastDate=d.lastDate;}
  if(!currentFolder())dialogs=sortedRecentDialogs(dialogs,chatLimit);
  if(currentFolder()&&folderScan)renderCustomFolder(folderScan);else renderChats();
 }
 // Unknown unread peers that have not yet been resolved are reconciled,
 // never represented by a guessed chat ID or sender.
 if(!d){scheduleReconcile('dialogs');return;}
 const isNew=wasNew;
 if(!localLock.isLocked()&&eligibleIncomingNotification({isNew,connected:adapter===a&&!a.demo,background:isPageBackground(),message:m,dialog:d})){
  browserNotifications.show({body:t('收到新的 Telegram 訊息。'),lang:getLocale(),stillEligible:()=>!localLock.isLocked()&&eligibleIncomingNotification({isNew,connected:adapter===a&&!a.demo,background:isPageBackground(),message:m,dialog:d})});
 }
 if(id===current){if(!m.out&&typingChat===id)clearTyping();const prior=history.find(x=>x.id===m.id);if(!prior?.edited||m.edited)merge([m]);renderHistory();if(isNew&&!m.out){announceIncoming();if(!m.silent&&!d?.muted&&!isRecordingCapturePhase(voiceRecorder.getPhase()))sounds.play(incomingSoundEvent(soundSettings,{type:d.type,reply:!!m.replyTo,foreground:visible}));}}
 else if(isNew&&!m.out){announceIncoming();if(!m.silent&&!d.muted&&!isRecordingCapturePhase(voiceRecorder.getPhase()))sounds.play(incomingSoundEvent(soundSettings,{type:d.type,reply:!!m.replyTo,foreground:false}));}
 },(id,patch)=>{
 if(adapter!==a)return;liveRevision++;
 const d=dialogs.find(x=>x.id===id)||folderScan?.rows.get(id)||(current===id?currentChat():null);
 if(!d)return;
 if(applyDialogPatch(d,patch)){
 const cached=folderScan?.rows.get(id);if(cached&&cached!==d)applyDialogPatch(cached,patch);
 if(Object.hasOwn(patch,'archived')){if(current===id)currentDetails=d;rememberDialogSnapshot(d);}else if(currentFolder()&&folderScan)renderCustomFolder(folderScan);else renderChats();if(current===id&&d.type==='user'&&!d.isSelf&&!d.bot&&Number.isInteger(patch.readOutboxMaxId)){for(const m of history)if(m.out&&m.id<=patch.readOutboxMaxId)m.read=true;renderHistory();}}
 },id=>{
 if(adapter===a&&id===current&&conversationVisible())showTyping(id);
 if(adapter===a&&eligibleTypingSound({current,id,muted:currentChat()?.muted,visible:conversationVisible(),background:isPageBackground(),recording:voiceCaptureActive(),callActive:!['idle','ended','error'].includes(callUi.getPhase()),modal:!!document.querySelector('dialog[open]')}))sounds.play('typing');
 },event=>{if(adapter===a){liveRevision++;receiveDeletion(event)}},{
 onEdit:(id,m)=>{if(adapter!==a)return;liveRevision++;if(id!==current||deletedCurrentIds.has(m.id)||!history.some(x=>x.id===m.id))return;
  merge([m]);if(replyTarget?.id===m.id)replyTarget=m;refreshReplyPreview();renderHistory();},
 onPinned:(id,ids,pinned)=>{if(adapter!==a)return;liveRevision++;if(id!==current)return;
  const selected=new Set(ids);for(const m of history)if(selected.has(m.id))m.pinned=pinned;renderHistory();},
 onReaction:(id,mid,reactions)=>{if(adapter!==a||id!==current)return;const m=history.find(x=>x.id===mid);if(m){liveRevision++;m.reactions=reactions;reactionUI.notify(mid,reactions);renderHistory();}},
 onPoll:(id,mid,pollId)=>{if(adapter===a&&current&&(!id||String(current)===String(id))&&history.some(m=>m.poll?.id===pollId&&(!mid||m.id===mid)))scheduleReconcile('all');},
 onDraft:id=>{if(adapter===a)draftSync.remoteChanged(id);},
 onReconcile:kind=>{if(adapter===a){scheduleReconcile(kind);if(current&&kind==='all')draftSync.remoteChanged(current);}}
 });await refreshFolders();await refreshChats();say('已載入聊天列表');if(selectedChat)focusChat();else $('filter').focus();syncOfficialLanguage();}
$('demoBtn').addEventListener('click',async()=>{if(busy)return;try{await begin(demoAdapter())}catch(e){fail(e)}});
function ask(label,type='password'){return new Promise((resolve,reject)=>{const d=$('authDialog'),form=$('authStep'),input=$('authValue');$('authLabel').textContent=t(label);setPasswordVisibility(input,$('showAuthPassword'),false,type==='password');input.type=type;input.value='';let finished=false;function cleanup(){form.removeEventListener('submit',submit);d.removeEventListener('cancel',cancel);$('cancelAuth').removeEventListener('click',cancel);input.value='';setPasswordVisibility(input,$('showAuthPassword'),false,false);if(d.open)d.close()}function submit(e){e.preventDefault();if(finished)return;finished=true;const val=input.value;cleanup();resolve(val)}function cancel(e){e.preventDefault();if(finished)return;finished=true;cleanup();reject(Error('AUTH_USER_CANCEL'))}form.addEventListener('submit',submit);d.addEventListener('cancel',cancel);$('cancelAuth').addEventListener('click',cancel);d.showModal();input.focus()})}
function setLoginBusy(value){
 const blocked=tabMustClose||tabNotice===TAB_UNAVAILABLE;
 $('loginBtn').disabled=value||blocked;$('demoBtn').disabled=value;
 $('rememberLogin').disabled=(value&&!restoring)||blocked;
 $('retryRemembered').disabled=value||blocked;
}
function resetClientUi(){
 secretUI.terminate();
 draftSync.configure(null,false);$('cloudDraftEnabled').checked=false;
 pendingSends.clear();renderPendingSend();
 if($('chatSearchDialog').open)chatSearchUI.close();
 clearTyping();clearTimeout(reconcileTimer);reconcileKind=null;queuedRead=null;liveRevision++;
 reactionUI.close();settingsUi.close({returnFocus:false});sponsorReport.close();videoPlayer.close();forumUI.close();clearTimeout(forumFocusTimer);stopVoicePlayback();cancelVoiceCapture();callUi.detach();setVoiceCallActive(false);unsubscribe?.();unsubscribe=null;forwardState=null;clearSponsors();sounds.stop();browserNotifications.dismiss();localeGeneration++;adapter=null;activeRememberApp=null;$('rememberSession').checked=false;$('rememberSessionWrap').hidden=true;setLocale(getLocale());applyStaticLocale();$('langPackStatus').textContent=t('本機語言包');clearTimeout(readTimer);clearTimeout(incomingTimer);clearTimeout(filterTimer);incomingCount=0;lastRead.clear();pendingReads.clear();drafts.clear();resetFolderScan();chatFolder=0;customFolders=[];chatRefreshGeneration++;renderFolderOptions();dialogs=[];history=[];entryUnreadSnapshot=null;unreadDivider=null;earlierDivider=null;deletedCurrentIds.clear();setHistoryWindow();current=selectedChat=selectedMessage=null;currentDetails=null;setPane('chats');generation++;$('history').replaceChildren();$('chatList').replaceChildren();$('sponsors').replaceChildren();$('conversationControls').hidden=true;$('conversationTitle').textContent=t('請選擇聊天');resetComposerState();clearAttachments();$('filter').value='';restoreLogin();updateUploadLimit();$('app').hidden=true;$('account').textContent='';$('welcome').hidden=false;renderSettingsAccount();renderSettingsFolders();
}
async function forgetRemembered(){
 // Another tab may own the shared remembered database; do not erase it
 // unless this document has atomically acquired ownership.
 if(!tabOwnership.isOwned())return false;
 ++rememberEpoch;
 try{await rememberStore.clear();hadRememberedSession=false;return true}
 catch{error('無法確認本機登入資料已移除。請清除本網站資料，並在 Telegram 的裝置設定撤銷工作階段。');return false}
}
async function saveRemembered(a){
 if(!tabOwnership.isOwned())return false;
 const epoch=++rememberEpoch;
 try{
  await rememberStore.save(activeRememberApp,a.sessionSnapshot(),true);
  if(epoch!==rememberEpoch||a!==adapter)return false;
  hadRememberedSession=true;$('rememberSession').checked=true;say('已啟用自動登入');return true;
 }catch{
  if(epoch===rememberEpoch){$('rememberSession').checked=false;error('無法儲存自動登入資料，仍可於本頁使用。')}
  return false;
 }
}
$('rememberLogin').addEventListener('change',async()=>{
 if(!$('rememberLogin').checked&&(restoring||hadRememberedSession)){
  const cleared=await forgetRemembered();if(cleared)say('已停用自動登入並移除本機資料。');else $('rememberLogin').checked=true;
 }
});
$('rememberSession').addEventListener('change',async()=>{
 if(!adapter||adapter.demo)return;
 const a=adapter,box=$('rememberSession'),enable=box.checked;
 box.disabled=true;
 try{
  if(enable)await saveRemembered(a);
  else{const cleared=await forgetRemembered();if(cleared)say('已停用自動登入並移除本機資料。');else if(adapter===a)box.checked=true;}
 }finally{box.disabled=false}
});
$('login').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||adapter||tabMustClose)return;
 const manual=!!($('apiId').value.trim()||$('apiHash').value.trim())||!deploymentConfig;
 const credentials={apiId:manual?Number($('apiId').value):deploymentConfig.apiId,apiHash:manual?$('apiHash').value.trim():deploymentConfig.apiHash,phone:normalizePhone($('phone').value,country.value)};
 clearFieldErrors('apiId','apiHash','phone');error('');const invalid=[];
 if(!Number.isSafeInteger(credentials.apiId)||credentials.apiId<=0||credentials.apiId>2147483647){$('apiSettings').open=true;fieldError('apiId','請輸入有效的正整數 API ID。');invalid.push('apiId')}
 if(!/^[0-9a-fA-F]{32}$/.test(credentials.apiHash)){$('apiSettings').open=true;fieldError('apiHash','請輸入 32 個十六進位字元。');invalid.push('apiHash')}
 if(!credentials.phone){fieldError('phone','請確認所選國家及電話號碼，或輸入完整國際號碼。');invalid.push('phone')}
 if(invalid.length){say('登入表單有 {count} 個欄位需要修正。',{count:invalid.length});$(invalid[0]).focus();return}
 const optIn=$('rememberLogin').checked;
 busy=true;setLoginBusy(true);
 let connected=null,failed=false;
 try{
  if(!await ownLiveTab())return;
  say('開始與 Telegram 連線…');
  const {connectTelegram}=await import('./telegram.js');
  connected=await connectTelegram({...credentials,langCode:LANGUAGES.find(x=>x.code===getLocale())?.telegramCode||'en'},ask,()=>error('Telegram 拒絕登入或驗證失敗'),{shouldLoadSponsors:()=>shouldLoadSponsors(sponsorDisplayPreference)});
  activeRememberApp=appDescriptor(credentials,manual);restoreLogin();await begin(connected);
  if(optIn)await saveRemembered(connected);
  else await forgetRemembered();
 }catch(e){
  if(e?.message==='TAB_SESSION_DISCONNECT_FAILED')requireTabClosure();
  if(connected){
   try{await connected.logout()}catch{await disconnectOwnedTab(connected)}
   if(adapter===connected)resetClientUi();
  }
  fail(e);failed=true;
 }finally{
  if(!adapter&&!tabMustClose&&!pageFrozen)await tabOwnership.release();
  credentials.apiHash=credentials.phone='';busy=false;setLoginBusy(false);
  if(tabMustClose||tabNotice===TAB_UNAVAILABLE)$('demoBtn').focus();else if(failed||tabNotice===TAB_BLOCKED)$('loginBtn').focus();
 }
});
async function resumeRemembered(interactive=false){
 if(busy||adapter||tabMustClose)return;
 busy=true;restoring=true;setLoginBusy(true);
 let connected=null,record=null,credentials=null;
 const epoch=++rememberEpoch;
 try{
  // Acquire BEFORE reading even a remembered record (read may clear an
  // invalid envelope). A losing tab performs no Telegram or storage action.
  if(!await ownLiveTab())return;
  record=await rememberStore.read();
  if(!record||epoch!==rememberEpoch){
   if(interactive){say('沒有可恢復的自動登入資料。請手動登入。');$('loginBtn').disabled=false;$('loginBtn').focus();}
   return;
  }
  hadRememberedSession=true;$('rememberLogin').checked=true;
  credentials=restoreCredentials(record,deploymentConfig);
  if(!credentials)throw Error('SESSION_APP_CHANGED');
  say('正在恢復登入…');
  const {connectTelegram}=await import('./telegram.js');
  connected=await connectTelegram({...credentials,langCode:LANGUAGES.find(x=>x.code===getLocale())?.telegramCode||'en'},undefined,undefined,{shouldLoadSponsors:()=>shouldLoadSponsors(sponsorDisplayPreference)});
  if(epoch!==rememberEpoch){await disconnectOwnedTab(connected);return;}
  activeRememberApp=appDescriptor(credentials,record.appMode==='custom');
  restoreLogin();$('rememberSession').checked=true;await begin(connected);
  say('已恢復登入');
 }catch(e){
  if(e?.message==='TAB_SESSION_DISCONNECT_FAILED')requireTabClosure();
  if(connected){await disconnectOwnedTab(connected);if(adapter===connected)resetClientUi()}
  if(!tabMustClose&&epoch===rememberEpoch&&record){
   $('rememberLogin').checked=false;
   if(await forgetRemembered())say('自動登入失敗，已移除本機登入資料。請重新登入，或在 Telegram 的裝置設定撤銷舊工作階段。');
  }else if(e?.message==='SESSION_STORAGE_INVALID')say('自動登入失敗，已移除本機登入資料。請重新登入，或在 Telegram 的裝置設定撤銷舊工作階段。');
  else if(e?.message==='SESSION_STORAGE_CLEAR_FAILED')error('無法確認本機登入資料已移除。請清除本網站資料，並在 Telegram 的裝置設定撤銷工作階段。');
 }finally{
  if(credentials){credentials.apiHash='';credentials.session=''}
  if(record){record.session='';if(record.apiHash)record.apiHash=''}
  if(!adapter&&!tabMustClose&&!pageFrozen)await tabOwnership.release();
  busy=false;restoring=false;setLoginBusy(false);
  if(interactive&&tabMustClose)$('demoBtn').focus();
  else if(interactive&&tabNotice===TAB_BLOCKED)$('retryRemembered').focus();
  else if(interactive&&!adapter){
   if(tabNotice===TAB_UNAVAILABLE)$('demoBtn').focus();else $('loginBtn').focus();
  }
 }
}
$('retryRemembered').addEventListener('click',()=>resumeRemembered(true));
$('logout').addEventListener('click',async()=>{
 if(busy||!adapter)return;
 cancelVoiceCapture();const a=adapter;
 if((!a.demo||pendingSends.size)&&!await confirmAction('登出 Telegram？',pendingSends.size?'登出將捨棄本機待確認的傳送內容，不會撤回可能已送達的訊息。':secretFeature?'撤銷本頁的 Telegram 登入工作階段。秘密聊天使用獨立工作階段，請先在秘密聊天面板登出。':'撤銷本頁的 Telegram 登入工作階段。','確認登出'))return;
 busy=true;draftSync.configure(null,false);$('cloudDraftEnabled').checked=false;
 let localCleared=true,remoteCleared=true;
 try{
  if(!a.demo&&(hadRememberedSession||$('rememberSession').checked||$('rememberSession').disabled))localCleared=await forgetRemembered();
  try{await a.logout()}catch{remoteCleared=false;await disconnectOwnedTab(a)}
  resetClientUi();
  if(!a.demo&&!tabMustClose)await tabOwnership.release();
  setLoginBusy(false);
  if(!remoteCleared)say('遠端登出失敗：請在 Telegram 的裝置設定撤銷該工作階段。');
  else say('已離開');
  if(!localCleared)error('無法確認本機登入資料已移除。請清除本網站資料，並在 Telegram 的裝置設定撤銷工作階段。');
  $('demoBtn').focus();
 }finally{busy=false}
});
$('helpBtn').addEventListener('click',()=>{$('helpDialog').showModal();$('helpTitle').focus()});$('closeHelp').addEventListener('click',()=>$('helpDialog').close());

// Native modal dialogs isolate background controls. Explicitly wrap Tab before
// browser chrome receives it, while preserving Escape and all text editing.
for(const dialog of document.querySelectorAll('dialog')){
 dialog.addEventListener('keydown',e=>{
  if(e.key!=='Tab'||e.ctrlKey||e.altKey||e.metaKey||!dialog.open||e.isComposing)return;
  const stops=[...dialog.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
  // Its own controls are inside the player, and only the browser can move between them.
  if(!stops.length||document.activeElement?.tagName==='VIDEO')return;
  const first=stops[0],last=stops.at(-1),active=document.activeElement;
  if(e.shiftKey&&(active===first||!stops.includes(active))){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
 });
}

// A cached document must never resume the old connection after the browser
// may have changed its lock ownership. Ordinary navigation destroys the
// document and releases the lock automatically; a BFCache restore reloads.
window.addEventListener('pagehide',e=>{
 if(!e.persisted||adapter?.demo||(!adapter&&!busy&&!tabOwnership.isOwned()))return;
 pageFrozen=true;const a=adapter;
 if(!a||a.demo)return;
 busy=true;$('app').inert=true;generation++;unsubscribe?.();unsubscribe=null;
 callUi.detach();sounds.stop();browserNotifications.dismiss();
 // Invalidate queued UI callbacks before releasing the live ownership.
 // The restored document is always reloaded, never reconnected.
 draftSync.configure(null,false);adapter=null;clearTimeout(readTimer);queuedRead=null;clearTimeout(reconcileTimer);reconcileKind=null;
 void disconnectOwnedTab(a).then(ok=>{if(ok)void tabOwnership.release();});
});
window.addEventListener('pageshow',e=>{if(e.persisted&&pageFrozen)location.reload()});

// Check releases only before any session or demo starts. Never reload a live
// conversation, transfer, voice recording or call. This does not touch the
// remember-sign-in database; the new document restores it normally.
async function startClient(){
 if(busy||adapter)return;
 busy=true;setLoginBusy(true);
 try{
  const next=await startupUpdateURL({page:location.href,currentVersion:__X32GRAM_BUILD_VERSION__,onStale:()=>{
   const key='網站新版本暫時尚未載入，已保留目前版本。請稍後重新整理。';
   const notice=document.createElement('p');notice.setAttribute('role','status');notice.textContent=t(key);$('status').after(notice);
   staticTexts.push([notice.firstChild,key,key]);
  }});
  if(next&&!adapter){location.replace(next);return;}
 }catch{} // Network/storage are not required to open the existing client.
 busy=false;setLoginBusy(false);
 // Attempt automatic login only when a previously opted-in, valid session exists.
 await resumeRemembered();
}
void startClient();

let lockStorage;try{lockStorage=window.localStorage}catch{}
localLock=createLocalLock({$,t,crypto:browserCrypto,storage:lockStorage,scope:sessionScope});
