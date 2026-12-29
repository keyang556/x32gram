// Lets the browser's video player read any part of a Telegram file. The service
// worker turns each request of the player into a question to this page, which
// downloads only that part. Nothing is stored, and no server is involved.
const PART=1024*1024,WAIT_MS=2000;
const after=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// One part of a file. Asked for by its address alone, so that it does not queue
// behind the person's own large downloads.
export async function readPart({client,Api},{id,accessHash,fileReference,dcId},start,length,signal){
 signal?.throwIfAborted();
 const chunks=client.iterDownload(new Api.InputDocumentFileLocation({id,accessHash,fileReference,thumbSize:''}),{dcId,offset:start,limit:length,signal});
 const bytes=new Uint8Array(length);let done=0;
 for await(const chunk of chunks){
  signal?.throwIfAborted();
  const piece=chunk.subarray(0,length-done);bytes.set(piece,done);done+=piece.length;
  if(done===length)return bytes;
 }
 throw Error('VIDEO_PART_INCOMPLETE');
}
export function createVideoParts({client,Api,peer,allowed=()=>true}){
 const restricted=m=>!!(m?.noforwards||m?.ttlPeriod||m?.media?.ttlSeconds);
 return {
  videoPart:async(id,m,start,length,signal)=>{
   if(m.restricted||restricted(m.raw)||!allowed(id))throw Error('VIDEO_RESTRICTED');
   const read=()=>readPart({client,Api},m.raw.media.document,start,length,signal);
   try{return await read();}catch(e){
    // Telegram's permission to read a file expires, also in the middle of a long video.
    if(!String(e?.errorMessage).startsWith('FILE_REFERENCE_'))throw e;
    const document=raw=>String(raw?.media?.document?.id),rows=Array.from(await client.getMessages(peer(id),{ids:[m.id]}));
    const fresh=rows.find(row=>row?.id===m.id&&row.media?.document&&document(row)===document(m.raw));
    if(!fresh)throw e;
    if(restricted(fresh)||!allowed(id))throw Error('VIDEO_RESTRICTED');
    signal?.throwIfAborted();m.raw=fresh;return read();
   }
  }
 };
}
// Reading a part again covers a short loss of the connection.
async function persistent({part},start,length,signal,retryMs){
 for(let tries=1;;tries++){
  signal.throwIfAborted();
  try{const bytes=await part(start,length,signal);signal.throwIfAborted();if(!(bytes instanceof Uint8Array)||bytes.byteLength!==length)throw Error('MEDIA_PART_INCOMPLETE');return bytes;}catch(e){if(tries===3||signal.aborted||/RESTRICTED/.test(String(e?.message)))throw e;}
  await after(retryMs*tries);if(signal.aborted)throw signal.reason;
 }
}
// For a browser that cannot stream: everything, four parts at a time. Each part
// becomes a Blob at once, which the browser can move from memory to disk.
export async function loadWhole(source,signal,progress,retryMs=1000){
 const {size,type}=source,parts=[],stop=new AbortController();let next=0,done=0;
 const abort=()=>stop.abort(signal.reason);signal.throwIfAborted();
 signal.addEventListener('abort',abort,{once:true});
 try{await Promise.all(Array.from({length:4},async()=>{
  try{while(next<size){
   const start=next,length=Math.min(PART,size-start);next+=length;
   parts[start/PART]=new Blob([await persistent(source,start,length,stop.signal,retryMs)]);
   progress((done+=length)/size);
  }}catch(e){stop.abort(e);throw e;}
 }));
 signal.throwIfAborted();return new Blob(parts,{type});
 }finally{signal.removeEventListener('abort',abort);}
}
export function createVideoStreams({serviceWorker=globalThis.navigator?.serviceWorker,baseURI=globalThis.document?.baseURI,retryMs=1000}={}){
 const open=new Map();let listening=false;
 async function answer({data,ports}){
  if(data?.type!=='x32gram-video-part')return;
  const s=open.get(data.id),{start}=data;let reply=null;if(s)s.used=true;
  if(!ports?.[0])return;
  if(s&&Number.isSafeInteger(start)&&start>=0&&start<s.size&&(Number.isSafeInteger(data.end)||data.end===Infinity)&&s.inflight<8){
   // Never past the next whole part, so that Telegram's own part limits line up.
   const end=Math.min(data.end+1,s.size,(Math.floor(start/PART)+1)*PART);
   if(end>start){s.inflight++;try{reply={start,size:s.size,mime:s.type,bytes:await persistent(s,start,end-start,s.abort.signal,retryMs)};}catch{}finally{s.inflight--;}}
  }
  if(s?.abort.signal.aborted)reply=null;
  try{ports[0].postMessage(reply,reply?[reply.bytes.buffer]:[]);}catch{}
 }
 // A worker from before streaming does not answer.
 const ask=worker=>new Promise(resolve=>{
  const {port1,port2}=new MessageChannel(),done=value=>{clearTimeout(timer);port1.close();resolve(value);};
  const timer=setTimeout(()=>done(false),WAIT_MS);
  port1.onmessage=()=>done(true);worker.postMessage({type:'x32gram-video-ready'},[port2]);
 });
 const until=(target,event,test)=>new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);target.removeEventListener(event,check);resolve();};
  const check=()=>{if(test())done();},timer=setTimeout(done,WAIT_MS);
  target.addEventListener(event,check);check();
 });
 async function ready(){
  if(!serviceWorker?.register)return false;
  if(!listening){listening=true;serviceWorker.addEventListener('message',answer);serviceWorker.startMessages();}
  const registration=await serviceWorker.register(new URL('./notification-worker.js',baseURI));
  for(const last of [false,true]){
   const worker=registration.installing||registration.waiting||registration.active;
   await until(worker,'statechange',()=>worker.state==='activated');
   if(await ask(worker)){
    await until(serviceWorker,'controllerchange',()=>serviceWorker.controller===worker);
    return serviceWorker.controller===worker&&registration.scope;
   }
   if(!last)await registration.update();
  }
  return false;
 }
 return {
  // An address for the player, or nothing when this browser cannot stream.
  open:async({size,type,part,signal})=>{
   if(signal?.aborted||!Number.isSafeInteger(size)||size<=0)return null;
   const scope=await ready().catch(()=>false);if(!scope||signal?.aborted)return null;
   const id=crypto.randomUUID(),abort=new AbortController();
   const s={size,part,abort,used:false,inflight:0,type:/^(?:video|audio)\/[\w.+-]+$/.test(type)?type:'video/mp4'};open.set(id,s);
   const close=()=>{open.delete(id);abort.abort();signal?.removeEventListener('abort',close);};
   signal?.addEventListener('abort',close,{once:true});
   return {url:new URL('video-stream/'+id,scope).href,used:()=>s.used,close};
  }
 };
}
