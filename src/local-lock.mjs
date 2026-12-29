// Local privacy screen, not account authentication or encryption of browser
// storage. A passcode is never stored or included in settings backups.
export const LOCK_MINUTES=Object.freeze([0,1,5,15,60]);
const HEX=/^[0-9a-f]+$/;
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g)||[],v=>parseInt(v,16));
export function lockRecord(value){
 try{const v=typeof value==='string'?JSON.parse(value):value;
 if(v?.version===1&&typeof v.salt==='string'&&v.salt.length===32&&HEX.test(v.salt)&&typeof v.hash==='string'&&v.hash.length===64&&HEX.test(v.hash)&&LOCK_MINUTES.includes(v.minutes))return {version:1,salt:v.salt,hash:v.hash,minutes:v.minutes};}catch{}
 return null;
}
export function idleLockDue(minutes,last,now){return LOCK_MINUTES.includes(minutes)&&minutes>0&&Number.isFinite(last)&&now-last>=minutes*60000}
export async function deriveLockHash(crypto,passcode,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(passcode),'PBKDF2',false,['deriveBits']);
 return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:310000},key,256)));
}
export async function makeLockRecord(crypto,passcode,minutes=5){
 if(typeof passcode!=='string'||passcode.length<6||passcode.length>128||!LOCK_MINUTES.includes(minutes))throw Error('INVALID_PASSCODE');
 const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
 return {version:1,salt,hash:await deriveLockHash(crypto,passcode,salt),minutes};
}
export async function verifyLock(crypto,record,passcode){
 if(!lockRecord(record)||typeof passcode!=='string'||passcode.length>128)return false;
 const h=await deriveLockHash(crypto,passcode,record.salt);let difference=0;
 for(let i=0;i<h.length;i++)difference|=h.charCodeAt(i)^record.hash.charCodeAt(i);
 return difference===0;
}
export function createLocalLock({$,t,crypto,storage,scope}){
 const key='x32gram.localLock:'+scope,dialog=$('localLockDialog'),pin=$('localLockPasscode'),form=$('localLockForm'),
 settings=$('localLockSettings'),setForm=$('localLockSetup'),newPin=$('localLockNew'),confirm=$('localLockConfirm'),
 oldPin=$('localLockCurrent'),error=$('localLockError'),settingsStatus=$('localLockStatus'),
 nowButton=$('localLockNow'),remove=$('localLockRemove');
 let record=null,available=false,locked=false,last=Date.now(),opener=null,pending=false,failed=0,retryAt=0;
 const covered=new Map();
 try{if(crypto?.subtle&&storage){const probe=key+':probe';storage.setItem(probe,'1');storage.removeItem(probe);record=lockRecord(storage.getItem(key));available=true}}catch{}
 const note=(node,k)=>{node.textContent=k?t(k):''};
 function save(next){if(next)storage.setItem(key,JSON.stringify(next));else storage.removeItem(key);record=next}
 function render(){
  settings.hidden=!available;$('localLockUnavailable').hidden=available;
  $('localLockSetup').hidden=!!record;$('localLockConfigured').hidden=!record;
  for(const radio of settings.querySelectorAll('input[name=lockMinutes]'))radio.checked=Number(radio.value)===(record?.minutes??5);
 }
 function lock(){
  if(!record||locked)return;locked=true;opener=document.activeElement;
  // Use a modal plus visibility suppression for other top-level UI, including
  // underlying dialogs. Existing state stays intact; no chats are sent or lost.
  for(const el of document.body.children)if(el!==dialog&&!['SCRIPT','STYLE'].includes(el.tagName)){covered.set(el,el.inert);el.inert=true;el.setAttribute('data-local-locked','');}
  document.documentElement.dataset.x32LockActive='true';pin.value='';note(error,'');
  if(!dialog.open)dialog.showModal();pin.focus();
 }
 function unlock(){
  if(!locked)return;locked=false;failed=0;retryAt=0;last=Date.now();
  delete document.documentElement.dataset.x32LockActive;
  for(const [el,wasInert] of covered){el.inert=wasInert;el.removeAttribute('data-local-locked');}covered.clear();
  dialog.close();pin.value='';note(error,'');
  if(opener?.isConnected&&opener!==document.body&&!opener.closest('[hidden]'))opener.focus();else $('settingsBtn').focus();opener=null;
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!locked||pending||!record)return;
  if(Date.now()<retryAt){note(error,'請稍候 30 秒再試。');return}
  pending=true;const value=pin.value;pin.value='';
  try{if(await verifyLock(crypto,record,value))unlock();else{failed++;if(failed>=5){retryAt=Date.now()+30000;failed=0;note(error,'請稍候 30 秒再試。')}else note(error,'密碼不正確。');pin.focus()}}catch{note(error,'無法驗證密碼。')}
  finally{pending=false}
 });
 dialog.addEventListener('cancel',e=>e.preventDefault());
 dialog.addEventListener('close',()=>{if(locked&&!dialog.open){dialog.showModal();pin.focus()}});
 const observer=new MutationObserver(records=>{if(!locked)return;for(const mutation of records){const el=mutation.target;if(el!==dialog&&el.tagName==='DIALOG'&&el.open){dialog.close();dialog.showModal();pin.focus();break}}});
 for(const el of document.querySelectorAll('dialog'))if(el!==dialog)observer.observe(el,{attributes:true,attributeFilter:['open']});
 setForm.addEventListener('submit',async e=>{
  e.preventDefault();if(pending||record||!available)return;const value=newPin.value,again=confirm.value;
  if(value!==again||value.length<6||value.length>128){note(settingsStatus,'請輸入至少 6 個字元且兩次相同的密碼。');newPin.focus();return}
  pending=true;try{save(await makeLockRecord(crypto,value,5));newPin.value=confirm.value='';last=Date.now();render();note(settingsStatus,'已啟用本機鎖定。');nowButton.focus()}catch{note(settingsStatus,'無法儲存本機鎖定設定。')}finally{pending=false}
 });
 remove.addEventListener('click',async()=>{
  if(pending||!record)return;pending=true;const value=oldPin.value;oldPin.value='';
  try{if(!await verifyLock(crypto,record,value)){note(settingsStatus,'密碼不正確。');oldPin.focus();return}save(null);render();note(settingsStatus,'已停用本機鎖定。');newPin.focus()}catch{note(settingsStatus,'無法儲存本機鎖定設定。')}finally{pending=false}
 });
 for(const radio of settings.querySelectorAll('input[name=lockMinutes]'))radio.addEventListener('change',()=>{
  if(!record||!radio.checked)return;
  try{save({...record,minutes:Number(radio.value)});last=Date.now();note(settingsStatus,'設定已儲存')}catch{render();note(settingsStatus,'無法儲存本機鎖定設定。')}
 });
 nowButton.addEventListener('click',lock);
 function check(){if(!locked&&record&&idleLockDue(record.minutes,last,Date.now()))lock()}
 function activity(e){const wasLocked=locked;check();if(!wasLocked&&locked){e.preventDefault();e.stopImmediatePropagation();return}if(!locked)last=Date.now()}
 for(const event of ['keydown','pointerdown','touchstart'])document.addEventListener(event,activity,{capture:true,passive:false});
 document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
 setInterval(check,1000);
 render();if(record)lock();
 return {isLocked:()=>locked};
}
