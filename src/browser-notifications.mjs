// OS notifications are optional presentation of live events delivered to this page.
// There is no Push API subscription, network backend, message data in notifications,
// persistent Telegram connection, or notification with the page closed.
export function isPageBackground(doc=globalThis.document){
 return !!doc&&(doc.visibilityState!=='visible'||(typeof doc.hasFocus==='function'&&!doc.hasFocus()));
}
export function eligibleIncomingNotification({isNew,connected,background,message,dialog}={}){
 // Unknown chats do not have a trustworthy notification setting.
 return !!(isNew&&connected&&background&&message&&!message.out&&!message.silent&&dialog&&!dialog.muted);
}
const MESSAGE_TAG='x32gram-message',TEST_TAG='x32gram-notification-test';
export function createBrowserNotifications({
 NotificationClass=globalThis.Notification,
 serviceWorker=globalThis.navigator?.serviceWorker,
 secureContext=globalThis.isSecureContext,
 documentRef=globalThis.document,
 windowRef=globalThis.window,
 clock=()=>Date.now(),
 throttleMs=2000
}={}){
 let wanted=false,registrationPromise=null,registration=null,activeNotification=null,lastIncoming=-Infinity,revision=0;
 const permission=()=>{
  if(secureContext===false||!NotificationClass||typeof NotificationClass.requestPermission!=='function')return 'unsupported';
  const p=NotificationClass.permission;
  return p==='granted'||p==='denied'?p:'default';
 };
 const enabled=()=>wanted&&permission()==='granted';
 function prepareWorker(){
  if(registrationPromise||!serviceWorker||typeof serviceWorker.register!=='function')return registrationPromise;
  try{
   // The worker's own directory defines its scope on GitHub Pages subpaths
   // and on self-hosted deployments; never request a broader scope.
   const url=new URL('./notification-worker.js',documentRef.baseURI);
   registrationPromise=Promise.resolve(serviceWorker.register(url)).then(r=>{registration=r;return r},()=>null);
  }catch{return null}
  return registrationPromise;
 }
 function configure(next){
  wanted=next===true;
  revision++;
  if(wanted&&permission()==='granted')prepareWorker();
  else dismiss();
  return enabled();
 }
 // This is the *only* requestPermission path. Call it directly inside the
 // user's click/change gesture, before the first asynchronous suspension.
 async function enableFromGesture(){
  const rev=++revision;
  const before=permission();
  if(before==='unsupported'||before==='denied'){wanted=false;return false}
  let result=before;
  if(before==='default'){try{result=await NotificationClass.requestPermission()}catch{result='default'}}
  if(rev!==revision)return enabled();
  wanted=result==='granted'&&permission()==='granted';
  if(wanted)prepareWorker();
  return enabled();
 }
 function dismiss(){
  revision++;
  if(activeNotification){try{activeNotification.close()}catch{}activeNotification=null;}
  // Only close notifications owned by this app, never another path's notices.
  const r=registration;
  if(r?.getNotifications)for(const tag of [MESSAGE_TAG,TEST_TAG]){
   try{Promise.resolve(r.getNotifications({tag})).then(list=>list?.forEach(n=>n.close()),()=>{}).catch(()=>{})}catch{}
  }
 }
 async function activeWorker(){
  const p=prepareWorker();
  if(!p)return null;
  const r=await p;
  if(!r||typeof r.showNotification!=='function')return null;
  if(r.active)return r;
  // First registration may not be active yet. Bound the wait so a broken
  // worker cannot indefinitely block the notification or the preview button.
  if(serviceWorker?.ready){
   let timer;
   try{
    const ready=await Promise.race([serviceWorker.ready,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1500)})]);
    if(ready&&ready.scope===r.scope&&ready.active&&typeof ready.showNotification==='function')return ready;
   }catch{}finally{clearTimeout(timer)}
  }
  return r.active?r:null;
 }
 async function show({test=false,body,lang,stillEligible=()=>true}={}){
  const rev=revision,allow=()=>rev===revision&&enabled()&&stillEligible();
  if(!allow())return false;
  const now=clock();
  if(!test){if(now-lastIncoming<throttleMs)return false;lastIncoming=now;}
  // Generic string only; app always passes a fixed locale-controlled body.
  // silent prevents double playback; user-selected in-page sound is independent.
  const options={body:String(body||''),tag:test?TEST_TAG:MESSAGE_TAG,silent:true,renotify:false,...(lang?{lang}:{})};
  try{
   const r=await activeWorker();
   if(!allow())return false;
   if(r){try{await r.showNotification('x32gram',options);return true}catch{/* desktop fallback */}}
  }catch{}
  if(!allow())return false;
  try{
   if(activeNotification)activeNotification.close();
   const n=new NotificationClass('x32gram',options);
   activeNotification=n;
   n.onclick=()=>{try{windowRef?.focus();n.close()}catch{}};
   return true;
  }catch{return false;}
 }
 return {permission,enabled,configure,enableFromGesture,dismiss,show};
}
