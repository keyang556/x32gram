// Frontend adapter. Every operation revalidates TDLib's secret-chat identity;
// there is intentionally no fallback to messages.sendMessage on Teleproto.
const type=o=>o?.['@type'];
const id=n=>Number.isSafeInteger(n)&&n!==0;
export const SECRET_TTLS=Object.freeze([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,30,60,3600,86400,604800]);
export function eligibleSecretTarget(dialog){return !!dialog&&dialog.type==='user'&&!dialog.isSelf&&!dialog.bot&&/^\d+$/.test(String(dialog.id))&&Number.isSafeInteger(Number(dialog.id))&&Number(dialog.id)>0;}
export function secretChatInfo(chat){
 if(type(chat)!=='chat'||type(chat.type)!=='chatTypeSecret'||!id(chat.id)||!Number.isInteger(chat.type.secret_chat_id)||chat.type.secret_chat_id<=0||!id(chat.type.user_id))return null;
 return {id:chat.id,secretId:chat.type.secret_chat_id,userId:chat.type.user_id,name:String(chat.title||''),ttl:Number.isInteger(chat.message_auto_delete_time)?chat.message_auto_delete_time:0,unread:Number(chat.unread_count)||0};
}
export function secretRow(message,chatId){
 if(type(message)!=='message'||message.chat_id!==chatId||!id(message.id))return null;
 const kind=type(message.content);let text='';
 if(kind==='messageText')text=String(message.content.text?.text||'');
 // Media isn't rendered or cached by this frontend. TDLib owns encrypted protocol and expiration.
 return {id:message.id,out:!!message.is_outgoing,date:message.date,text,kind:kind==='messageText'?'text':kind==='messageChatSetMessageAutoDeleteTime'?'ttl':'unsupported',timer:Number(message.content?.message_auto_delete_time)||0,status:type(message.sending_state)||'',ttl:Number(message.self_destruct_in)||0};
}
export function fingerprintText(base64){
 try{const b=Uint8Array.from(atob(base64),s=>s.charCodeAt(0));if(b.length!==16&&b.length!==36)return '';return [...b].map(v=>v.toString(16).padStart(2,'0').toUpperCase()).join('').match(/.{1,4}/g).join(' ');}catch{return '';}
}
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export async function secretStorageConfig({crypto,storage,scope,accountId,passphrase}){
 if(!crypto?.subtle||!storage||!id(accountId)||accountId<0||typeof passphrase!=='string'||passphrase.length<12||passphrase.length>256)throw Error('SECRET_PASSWORD_REQUIRED');
 const enc=new TextEncoder();const storageId='x32secret-'+hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('x32gram-secret-v1\0'+scope+'\0'+accountId))));
 const saltKey=storageId+'.salt';let salt=storage.getItem(saltKey);
 if(salt===null){salt=hex(crypto.getRandomValues(new Uint8Array(32)));storage.setItem(saltKey,salt);}
 if(!/^[a-f0-9]{64}$/.test(salt))throw Error('SECRET_STORAGE_INVALID');
 const key=await crypto.subtle.importKey('raw',enc.encode(passphrase),'PBKDF2',false,['deriveBits']);
 const derived=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:Uint8Array.from(salt.match(/../g),v=>parseInt(v,16))},key,256));
 const databaseKey=btoa(String.fromCharCode(...derived));derived.fill(0);return {storageId,databaseKey};
}
export function createWorkerTransport(worker,{storageId,onEvent=()=>{},onFatal=()=>{}}){
 let sequence=0,closed=false,root=null;const pending=new Map();let resolveReady,rejectReady,resolveClosed;
 const done=new Promise(resolve=>{resolveClosed=resolve});
 const ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject});
 let readyTimeout=setTimeout(()=>fail(),20000);
 function fail(){if(closed)return;closed=true;clearTimeout(readyTimeout);rejectReady(Error('SECRET_ENGINE_FAILED'));for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('SECRET_ENGINE_FAILED'));}pending.clear();worker.terminate();resolveClosed(false);onFatal();}
 worker.onmessage=({data})=>{
  if(closed)return;
  if(data?.kind==='ready'&&data.root==='/'+storageId){root=data.root;clearTimeout(readyTimeout);resolveReady(root);}
  else if(data?.kind==='event'){
   const e=data.event,extra=e?.['@extra'];if(extra&&pending.has(extra)){const p=pending.get(extra);pending.delete(extra);clearTimeout(p.timer);if(type(e)==='error')p.reject(Error('SECRET_REQUEST_FAILED'));else p.resolve(e);}
   else if(!extra)onEvent(e);
  }else if(data?.kind==='closed'){closed=true;clearTimeout(readyTimeout);for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('SECRET_ENGINE_CLOSED'));}pending.clear();worker.terminate();resolveClosed(true);}
  else fail();
 };
 worker.onerror=fail;worker.onmessageerror=fail;worker.postMessage({kind:'init',storageId});
 return {ready,done,async request(method,params={}){await ready;if(closed)throw Error('SECRET_ENGINE_CLOSED');if(typeof method!=='string')throw Error('SECRET_REQUEST_FAILED');const extra='x32-'+(++sequence);return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(extra);reject(Error('SECRET_REQUEST_TIMEOUT'));},30000);pending.set(extra,{resolve,reject,timer});worker.postMessage({kind:'request',request:{...params,'@type':method,'@extra':extra}});});},terminate(){if(!closed){closed=true;clearTimeout(readyTimeout);rejectReady(Error('SECRET_ENGINE_CLOSED'));for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('SECRET_ENGINE_CLOSED'));}pending.clear();worker.terminate();resolveClosed(false);}}};
}
export function createSecretSession({transport,expectedAccountId,onState=()=>{},onUpdate=()=>{}}){
 let verified=false,closed=false,mismatch=false;const chats=new Map();
 const request=(method,params)=>transport.request(method,params);
 const requireReady=()=>{if(!verified||closed)throw Error('SECRET_NOT_AUTHORIZED');};
 async function verify(){const me=await request('getMe');if(type(me)!=='user'||me.id!==expectedAccountId){verified=false;mismatch=true;throw Error('SECRET_ACCOUNT_MISMATCH');}verified=true;return me;}
 function note(chat){const info=secretChatInfo(chat);if(info)chats.set(info.id,info);return info;}
 async function exact(chatId){requireReady();if(!id(chatId))throw Error('SECRET_CHAT_INVALID');const info=note(await request('getChat',{chat_id:chatId}));if(!info||info.id!==chatId)throw Error('SECRET_CHAT_INVALID');return info;}
 async function state(info){const s=await request('getSecretChat',{secret_chat_id:info.secretId});if(type(s)!=='secretChat'||s.id!==info.secretId||s.user_id!==info.userId)throw Error('SECRET_CHAT_INVALID');return s;}
 async function readyChat(chatId){const info=await exact(chatId),s=await state(info);if(type(s.state)!=='secretChatStateReady')throw Error('SECRET_CHAT_NOT_READY');return info;}
 return {request(method,params){if(!['setTdlibParameters','setAuthenticationPhoneNumber','checkAuthenticationCode','checkAuthenticationPassword','setAuthenticationEmailAddress','checkAuthenticationEmailCode'].includes(method))throw Error('SECRET_AUTH_METHOD_INVALID');return request(method,params);},verify,verified:()=>verified&&!closed,ingest(e){if(type(e)==='updateAuthorizationState'){onState(type(e.authorization_state));return;}
   if(!verified||closed)return;if(type(e)==='updateNewChat'){const info=note(e.chat);if(info)onUpdate(e);return;}if(type(e)==='updateSecretChat'||chats.has(e.chat_id)||chats.has(e.message?.chat_id))onUpdate(e);},
  async list(){requireReady();const rows=[];for(const listType of ['chatListMain','chatListArchive']){const list={'@type':listType};try{await request('loadChats',{chat_list:list,limit:100});}catch{}const result=await request('getChats',{chat_list:list,limit:100});const ids=(result.chat_ids||[]).filter(chatId=>id(chatId)&&!chats.has(chatId));for(let i=0;i<ids.length;i+=12)await Promise.all(ids.slice(i,i+12).map(async chatId=>{try{note(await request('getChat',{chat_id:chatId}));}catch{}}));}for(const chatId of [...chats.keys()]){try{const info=await exact(chatId);rows.push({...info,state:type((await state(info)).state)});}catch{chats.delete(chatId);}}return rows;},
  async create(target){requireReady();const uid=Number(target.id);if(!eligibleSecretTarget(target))throw Error('SECRET_TARGET_INVALID');let u;try{u=await request('getUser',{user_id:uid});}catch{if(!target.username)throw Error('SECRET_TARGET_INVALID');const result=await request('searchPublicChat',{username:target.username});if(type(result.type)!=='chatTypePrivate'||result.type.user_id!==uid)throw Error('SECRET_TARGET_INVALID');u=await request('getUser',{user_id:uid});}if(type(u)!=='user'||u.id!==uid||type(u.type)!=='userTypeRegular'||uid===expectedAccountId)throw Error('SECRET_TARGET_INVALID');const info=note(await request('createNewSecretChat',{user_id:uid}));if(!info||info.userId!==uid)throw Error('SECRET_CHAT_INVALID');return info;},
  async details(chatId){const info=await exact(chatId),s=await state(info);return {...info,state:type(s.state),fingerprint:fingerprintText(s.key_hash)};},
  async open(chatId){await exact(chatId);await request('openChat',{chat_id:chatId});},
  async closeChat(chatId){await exact(chatId);await request('closeChat',{chat_id:chatId});},
  async history(chatId,before=0){await exact(chatId);if(before!==0&&!id(before))throw Error('SECRET_MESSAGE_INVALID');const result=await request('getChatHistory',{chat_id:chatId,from_message_id:before,offset:0,limit:50,only_local:false});return (result.messages||[]).map(m=>secretRow(m,chatId)).filter(Boolean).filter(m=>m.id!==before).reverse();},
  async send(chatId,text){await readyChat(chatId);if(typeof text!=='string'||!text.trim()||text.length>4096)throw Error('SECRET_MESSAGE_INVALID');const m=await request('sendMessage',{chat_id:chatId,input_message_content:{'@type':'inputMessageText',text:{'@type':'formattedText',text,entities:[]},link_preview_options:{'@type':'linkPreviewOptions',is_disabled:true},clear_draft:false}});const row=secretRow(m,chatId);if(!row)throw Error('SECRET_MESSAGE_INVALID');return row;},
  async read(chatId,messageId){await exact(chatId);if(!id(messageId))throw Error('SECRET_MESSAGE_INVALID');await request('viewMessages',{chat_id:chatId,message_ids:[messageId],source:{'@type':'messageSourceChatHistory'},force_read:true});},
  async ttl(chatId,ttl){await readyChat(chatId);if(!SECRET_TTLS.includes(ttl))throw Error('SECRET_TTL_INVALID');await request('setChatMessageAutoDeleteTime',{chat_id:chatId,message_auto_delete_time:ttl});},
  async remove(chatId,messageId){await exact(chatId);if(!id(messageId))throw Error('SECRET_MESSAGE_INVALID');await request('deleteMessages',{chat_id:chatId,message_ids:[messageId],revoke:true});},
  async end(chatId){const info=await exact(chatId);await request('closeSecretChat',{secret_chat_id:info.secretId});},
  async logOut({wrongAccount=false}={}){if(!(wrongAccount&&mismatch))requireReady();await request('logOut');verified=false;const ok=await Promise.race([transport.done,new Promise(resolve=>setTimeout(()=>resolve(false),10000))]);if(!ok){transport.terminate();throw Error('SECRET_ENGINE_FAILED');}closed=true;},
  async close(){if(closed)return;closed=true;verified=false;try{await request('close');const ok=await Promise.race([transport.done,new Promise(resolve=>setTimeout(()=>resolve(false),10000))]);if(!ok)throw Error('SECRET_ENGINE_FAILED');}catch{transport.terminate();throw Error('SECRET_ENGINE_FAILED');}}
 };
}
