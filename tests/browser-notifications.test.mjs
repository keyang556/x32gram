import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserNotifications,eligibleIncomingNotification,isPageBackground} from '../src/browser-notifications.mjs';
import {LANGUAGES,t,setLocale} from '../src/i18n.mjs';

function mockPermission(initial='default'){
 let requests=0,shown=[],closed=0,focused=0;
 class N{
  static permission=initial;
  static async requestPermission(){requests++;N.permission='granted';return 'granted';}
  constructor(title,options){shown.push({title,options});}
  close(){closed++}
 }
 return {N,shown,get requests(){return requests},get closed(){return closed},get focused(){return focused},windowRef:{focus(){focused++}}};
}
test('Live incoming eligibility requires open connected background page, unmuted nonsilent known dialog',()=>{
 const base={isNew:true,connected:true,background:true,message:{out:false,silent:false},dialog:{muted:false}};
 assert.equal(eligibleIncomingNotification(base),true);
 for(const patch of [{isNew:false},{connected:false},{background:false},{message:{out:true}},{message:{silent:true}},{dialog:null},{dialog:{muted:true}}])assert.equal(eligibleIncomingNotification({...base,...patch}),false);
 assert.equal(isPageBackground({visibilityState:'hidden',hasFocus:()=>true}),true);
 assert.equal(isPageBackground({visibilityState:'visible',hasFocus:()=>false}),true);
 assert.equal(isPageBackground({visibilityState:'visible',hasFocus:()=>true}),false);
});
test('No browser permission prompt on initialization or delivery; opt-in explicit gesture only',async()=>{
 const m=mockPermission(),n=createBrowserNotifications({NotificationClass:m.N,serviceWorker:null,secureContext:true});
 assert.equal(n.configure(true),false);
 assert.equal(m.requests,0);
 assert.equal(await n.show({body:'New message'}),false);
 assert.equal(m.requests,0);
 assert.equal(await n.enableFromGesture(),true);
 assert.equal(m.requests,1);
 assert.equal(await n.show({body:'New message',lang:'en'}),true);
 assert.deepEqual(m.shown,[{title:'x32gram',options:{body:'New message',tag:'x32gram-message',silent:true,renotify:false,lang:'en'}}]);
 assert.equal(n.configure(false),false);
 assert.equal(m.closed,1);
 assert.equal(await n.show({body:'should not display'}),false);
});
test('Worker notifications have a subpath scope, throttle, and silent generic test; no double desktop fallback',async()=>{
 let t=0,registered=[],shown=[],dismissed=[];
 const m=mockPermission('granted');
 const registration={scope:'https://unit.test/x32gram/',active:true,async showNotification(title,options){shown.push({title,options})},async getNotifications({tag}){return [{close(){dismissed.push(tag)}}]}};
 const n=createBrowserNotifications({NotificationClass:m.N,serviceWorker:{async register(url){registered.push(String(url));return registration}},secureContext:true,documentRef:{baseURI:'https://unit.test/x32gram/?v=1'},clock:()=>t});
 assert.equal(n.configure(true),true);
 assert.equal(m.requests,0);
 assert.equal(await n.show({body:'New message'}),true);
 assert.equal(await n.show({body:'New message'}),false);
 assert.equal(await n.show({test:true,body:'Test'}),true);
 t=2100;assert.equal(await n.show({body:'New message'}),true);
 assert.deepEqual(registered,['https://unit.test/x32gram/notification-worker.js']);
 assert.equal(shown.length,3);
 assert.deepEqual(shown.map(n=>n.options.tag),['x32gram-message','x32gram-notification-test','x32gram-message']);
 assert.ok(shown.every(n=>n.options.silent));
 assert.equal(m.shown.length,0);
 n.configure(false);
 await Promise.resolve();await Promise.resolve();
 assert.deepEqual(dismissed,['x32gram-message','x32gram-notification-test']);
});
test('Worker error falls back to one desktop notice; permission revocation prevents all display',async()=>{
 const m=mockPermission('granted');
 const n=createBrowserNotifications({NotificationClass:m.N,serviceWorker:{register:async()=>({scope:'https://unit.test/',active:true,showNotification:async()=>{throw Error('not supported')}})},documentRef:{baseURI:'https://unit.test/'},secureContext:true});
 n.configure(true);
 assert.equal(await n.show({body:'New message'}),true);
 assert.equal(m.shown.length,1);
 m.N.permission='denied';
 assert.equal(n.enabled(),false);
 assert.equal(await n.show({test:true,body:'Test'}),false);
 assert.equal(m.shown.length,1);
});
test('Permission denial or insecure context gives no alerts or extra prompt',async()=>{
 const m=mockPermission('denied');
 const n=createBrowserNotifications({NotificationClass:m.N,serviceWorker:null,secureContext:true});
 assert.equal(await n.enableFromGesture(),false);assert.equal(m.requests,0);
 const insecure=createBrowserNotifications({NotificationClass:m.N,serviceWorker:null,secureContext:false});
 assert.equal(insecure.permission(),'unsupported');
 assert.equal(await insecure.enableFromGesture(),false);assert.equal(m.requests,0);
});
test('Dismiss while service worker is loading prevents stale notification',async()=>{
 const m=mockPermission('granted');let registerResolve,workerShown=0;
 const n=createBrowserNotifications({NotificationClass:m.N,serviceWorker:{register:()=>new Promise(r=>{registerResolve=r})},documentRef:{baseURI:'https://unit.test/'},secureContext:true});
 n.configure(true);
 const showing=n.show({body:'New message'});
 n.dismiss();
 registerResolve({active:true,showNotification:async()=>{workerShown++}});
 assert.equal(await showing,false);assert.equal(workerShown,0);assert.equal(m.shown.length,0);
});
test('All six locales include browser notification controls and generic message strings',()=>{
 for(const {code} of LANGUAGES){
  setLocale(code);
  for(const key of ['瀏覽器通知','啟用瀏覽器通知','測試瀏覽器通知','收到新的 Telegram 訊息。','這是一則 x32gram 測試通知。']){const val=t(key);assert.ok(val);if(code!=='zh-Hant')assert.notEqual(val,key);}
 }
 setLocale('zh-Hant');
});
