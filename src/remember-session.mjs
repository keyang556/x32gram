// Opt-in session persistence. A Telegram StringSession is a bearer credential;
// never log it, include it in a URL, or save a phone/password/verification code.
// A nonextractable browser key reduces accidental plaintext exposure. It does
// NOT protect against another script on the same origin or a compromised device.
const VERSION=1;
const STORE='session', RECORD='remembered';
const prefix='x32gram.session.v1:';
export const scopeFor=pathname=>prefix+String(pathname||'/').replace(/\/index\.html$/,'/').replace(/\/$/,'');
const validApiId=x=>Number.isInteger(x)&&x>0&&x<=2147483647;
const validApiHash=x=>typeof x==='string'&&/^[a-f0-9]{32}$/i.test(x);
export function checkedRecord(value){
 if(!value||value.version!==VERSION||value.optIn!==true||!['builtin','custom'].includes(value.appMode)||!validApiId(value.apiId)||typeof value.session!=='string'||!/^1[A-Za-z0-9+/]{300,1000}={0,2}$/.test(value.session))return null;
 if(value.appMode==='custom'&&!validApiHash(value.apiHash))return null;
 return {version:VERSION,optIn:true,appMode:value.appMode,apiId:value.apiId,...(value.appMode==='custom'?{apiHash:value.apiHash}:{}),session:value.session};
}
export function appDescriptor(credentials,manual){
 return {appMode:manual?'custom':'builtin',apiId:credentials.apiId,...(manual?{apiHash:credentials.apiHash}:{})};
}
export function restoreCredentials(record,deployment){
 const checked=checkedRecord(record);
 if(!checked)return null;
 const builtIn=checked.appMode==='builtin';
 const apiHash=builtIn?deployment?.apiHash:checked.apiHash;
 if(!validApiHash(apiHash)||(builtIn&&deployment?.apiId!==checked.apiId))return null;
 return {apiId:checked.apiId,apiHash,session:checked.session};
}
export async function sealRecord(record,crypto,scope){
 const clean=checkedRecord(record);
 if(!clean||!crypto?.subtle)throw Error('SESSION_STORAGE_UNAVAILABLE');
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(scope)},key,new TextEncoder().encode(JSON.stringify(clean)));
 return {version:VERSION,key,iv,data};
}
export async function unsealRecord(envelope,crypto,scope){
 if(!envelope||envelope.version!==VERSION||!envelope.key||!envelope.iv||!envelope.data||!crypto?.subtle)throw Error('SESSION_STORAGE_INVALID');
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:envelope.iv,additionalData:new TextEncoder().encode(scope)},envelope.key,envelope.data);
 const result=checkedRecord(JSON.parse(new TextDecoder().decode(data)));
 if(!result)throw Error('SESSION_STORAGE_INVALID');
 return result;
}
export function indexedSessionBackend(indexedDB,scope){
 function open(){
  return new Promise((resolve,reject)=>{
   if(!indexedDB){reject(Error('SESSION_STORAGE_UNAVAILABLE'));return;}
   const req=indexedDB.open(scope,1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)};
   req.onsuccess=()=>resolve(req.result);
   req.onerror=req.onblocked=()=>reject(Error('SESSION_STORAGE_UNAVAILABLE'));
  });
 }
 async function execute(mode,fn){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode),req=fn(tx.objectStore(STORE));let result;
   req.onsuccess=()=>{result=req.result};
   tx.oncomplete=()=>resolve(result);
   tx.onerror=tx.onabort=()=>reject(Error('SESSION_STORAGE_UNAVAILABLE'));
  });}finally{db.close()}
 }
 return {read:()=>execute('readonly',s=>s.get(RECORD)),write:data=>execute('readwrite',s=>s.put(data,RECORD)),clear:()=>execute('readwrite',s=>s.delete(RECORD))};
}
export function createRememberStore(backend,crypto,scope){
 // Serialize writes/clears so forget/logout during save always wins.
 let pending=Promise.resolve();
 const queue=operation=>{
  const task=pending.then(operation);
  pending=task.catch(()=>{});
  return task;
 };
 return {
  read:()=>queue(async()=>{
   const envelope=await backend.read();
   if(envelope==null)return null;
   try{return await unsealRecord(envelope,crypto,scope)}
   catch{try{await backend.clear()}catch{throw Error('SESSION_STORAGE_CLEAR_FAILED')}throw Error('SESSION_STORAGE_INVALID')}
  }),
  save:(descriptor,session,optIn)=>queue(async()=>{
   if(optIn!==true)throw Error('SESSION_OPT_IN_REQUIRED');
   const record=checkedRecord({...descriptor,session,optIn:true,version:VERSION});
   if(!record)throw Error('SESSION_STORAGE_INVALID');
   await backend.write(await sealRecord(record,crypto,scope));
  }),
  clear:()=>queue(()=>backend.clear())
 };
}
// Resume uses only an already-authorized key. Never call start() on restore:
// start() may request a fresh SMS code or password, which is not authorized.
export async function authorizeSession(client,resume,startOptions){
 if(resume){
  await client.connect();
  if(!await client.checkAuthorization())throw Error('SESSION_NOT_AUTHORIZED');
 }else await client.start(startOptions);
}
export function setPasswordVisibility(input,button,visible,available=true){
 input.type=visible&&available?'text':'password';
 button.hidden=!available;
 button.setAttribute('aria-pressed',String(visible&&available));
}
