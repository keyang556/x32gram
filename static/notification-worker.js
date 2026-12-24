// No fetch handler, cache, push registration or account/message persistence.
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
