// No cache, push registration or account/message persistence.
self.addEventListener('install',()=>self.skipWaiting());
// The player asks for a video part by part. The page that plays it has the parts;
// every other request goes to the network as if this worker did not exist.
self.addEventListener('message',event=>{
 if(event.data?.type==='x32gram-video-ready')event.waitUntil(self.clients.claim().then(()=>event.ports[0].postMessage(true)));
});
self.addEventListener('fetch',event=>{
 const prefix=new URL('video-stream/',self.registration.scope).href;
 if(event.request.url.startsWith(prefix))event.respondWith(videoPart(event,event.request.url.slice(prefix.length)));
});
async function videoPart(event,id){
 const client=event.clientId&&await self.clients.get(event.clientId);
 const range=/^bytes=(\d+)-(\d*)$/.exec(event.request.headers.get('Range')||'bytes=0-');
 if(!client||!range)return new Response(null,{status:client?416:404});
 const reply=await new Promise(resolve=>{
  const {port1,port2}=new MessageChannel();
  const done=value=>{clearTimeout(timer);port1.close();resolve(value);};
  const timer=setTimeout(()=>done(null),30000);
  port1.onmessage=e=>done(e.data);
  try{client.postMessage({type:'x32gram-video-part',id,start:Number(range[1]),end:range[2]?Number(range[2]):Infinity},[port2]);}catch{port2.close();done(null);}
 });
 if(!reply)return new Response(null,{status:503});
 const {start,size,mime,bytes}=reply;
 return new Response(bytes,{status:206,headers:{'Content-Type':mime,'Content-Length':String(bytes.length),'Content-Range':`bytes ${start}-${start+bytes.length-1}/${size}`,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});
}
// A user clicking an existing generic notification can bring x32gram forward.
self.addEventListener('notificationclick',event=>{
 const tag=event.notification?.tag;
 if(tag!=='x32gram-message'&&tag!=='x32gram-notification-test')return;
 event.notification.close();
 event.waitUntil((async()=>{
  const scope=new URL(self.registration.scope);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){
   try{
    const url=new URL(client.url);
    if(url.origin===scope.origin&&url.pathname.startsWith(scope.pathname)&&typeof client.focus==='function'){
     await client.focus();return;
    }
   }catch{}
  }
  // Only respond to this explicit user click, not to a closed-tab message.
  if(self.clients.openWindow)await self.clients.openWindow(scope.href);
 })());
});
