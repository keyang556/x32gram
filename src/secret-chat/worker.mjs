// Dedicated TDLib worker. Bundled only in explicitly opted-in test builds.
// TDLib implements Telegram Secret Chats; no encrypted traffic uses Teleproto.
import initTdlib,* as td from './index.mjs';
let client=0,root='',timer=null,pumping=false,again=false,failed=false;
const queue=[];
const sync=populate=>new Promise((resolve,reject)=>td.FS.syncfs(populate,e=>e?reject(e):resolve()));
function fatal(){if(failed)return;failed=true;clearTimeout(timer);self.postMessage({kind:'fatal'});self.close();}
function schedule(delay=0){if(failed||!client)return;clearTimeout(timer);timer=setTimeout(pump,delay);}
async function pump(){
 if(failed||!client)return;if(pumping){again=true;return;}pumping=true;
 try{
  for(const request of queue.splice(0))td.send(client,JSON.stringify(request));
  const events=[];
  for(let i=0;i<128;i++){const raw=td.receive();if(raw===null)break;const event=JSON.parse(raw);if(event['@client_id']===client)events.push(event);}
  // Persist before delivering any updates or acknowledgements to the UI.
  // IDBFS is asynchronous; this cannot promise durability on an abrupt browser kill.
  if(events.length)await sync(false);
  if(failed)return;
  for(const event of events){if(event['@extra']==='x32-internal-auth-state'){if(event['@type']?.startsWith('authorizationState'))self.postMessage({kind:'event',event:{'@type':'updateAuthorizationState',authorization_state:event}});}else self.postMessage({kind:'event',event});}
  if(events.some(e=>e['@type']==='updateAuthorizationState'&&e.authorization_state?.['@type']==='authorizationStateClosed')){self.postMessage({kind:'closed'});self.close();return;}
  const timeout=td.getTimeout();schedule(again||queue.length||events.length===128?0:Math.max(20,Math.min(1000,Number.isFinite(timeout)?timeout*1000:1000)));again=false;
 }catch{fatal();}finally{pumping=false;}
}
self.onmessage=async({data})=>{
 if(failed)return;
 try{
  if(data?.kind==='init'&&!client&&!root){
   if(!/^x32secret-[a-f0-9]{64}$/.test(data.storageId))throw Error('Invalid storage scope');
   root='/'+data.storageId;
   await initTdlib({onAbort:fatal,print:()=>{},printErr:()=>{}});
   td.execute(JSON.stringify({'@type':'setLogVerbosityLevel',new_verbosity_level:0}));
   td.FS.mkdir(root);td.FS.mount(td.IDBFS,{},root);await sync(true);
   for(const event of ['open','message','close','error'])td.onSocketEvent(event,()=>schedule());
   client=td.createClientId();
   // td_create_client_id is lazy; the first request activates the client.
   td.send(client,JSON.stringify({'@type':'getAuthorizationState','@extra':'x32-internal-auth-state'}));
   self.postMessage({kind:'ready',root});schedule();
  }else if(data?.kind==='request'&&client&&data.request&&typeof data.request['@type']==='string'){
   queue.push(data.request);schedule();
  }else throw Error('Invalid worker request');
 }catch{fatal();}
};
