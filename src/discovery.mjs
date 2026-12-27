// First-stage discovery: Telegram-only, bounded pages, explicit peer identities.
// SearchGlobal uses the server's next_rate AND the last message's peer/id;
// message IDs on different peers are not interchangeable.
import {SEARCH_PAGE_SIZE,searchPage,searchRequest} from './chat-search.mjs';
export const DISCOVERY_LIMIT=30;
export const DISCOVERY_PAGE_LIMIT=20;
const validId=id=>Number.isInteger(id)&&id>0&&id<2147483647;
const peerKey=id=>typeof id==='string'&&/^-?[1-9][0-9]{0,30}$/.test(id);
const FILTERS=Object.freeze({all:'InputMessagesFilterEmpty',files:'InputMessagesFilterDocument',media:'InputMessagesFilterPhotoVideo',links:'InputMessagesFilterUrl',audio:'InputMessagesFilterMusic',voice:'InputMessagesFilterVoice'});
export const DISCOVERY_KINDS=Object.freeze(Object.keys(FILTERS));
export function discoveryQuery(query,{allowEmpty=false}={}){
 const q=typeof query==='string'?query.trim():'';
 if((!q&&!allowEmpty)||q.length>256)throw Error('DISCOVERY_QUERY_INVALID');
 return q;
}
export function discoveryFilter(Api,kind){
 if(!Object.hasOwn(FILTERS,kind))throw Error('DISCOVERY_FILTER_INVALID');
 return new Api[FILTERS[kind]]();
}
export function validGlobalCursor(c){
 return c==null||c&&peerKey(c.peer)&&validId(c.id)&&Number.isInteger(c.rate)&&c.rate>=-2147483648&&c.rate<=2147483647;
}
const sameCursor=(a,b)=>!!a&&!!b&&a.id===b.id&&a.peer===b.peer&&a.rate===b.rate;
const safePeer=(getPeerId,entity)=>{try{const id=String(getPeerId(entity));return peerKey(id)?id:null}catch{return null}};
const safeEntity=e=>!!e&&!e.min&&!e.deleted&&['User','Chat','Channel'].includes(e.className);
export function globalPage(response,{cursor=null,getPeerId,dialogOf,normalize}){
 if(!validGlobalCursor(cursor))throw Error('DISCOVERY_CURSOR_INVALID');
 const raw=Array.from(response?.messages||[]).slice(0,DISCOVERY_LIMIT),matches=[],seen=new Set();
 let last=null;
 for(const m of raw){
  if(!validId(m?.id)||m.className==='MessageEmpty'||!m.peerId)continue;
  const id=safePeer(getPeerId,m.peerId);if(!id)continue;
  const d=dialogOf(id);if(d?.id!==id)continue;
  // Keep per-peer IDs separate and never present an invalid cursor as a row.
  const key=id+':'+m.id;
  last={peer:id,id:m.id,rate:response.nextRate};
  if(seen.has(key)||cursor?.peer===id&&cursor.id===m.id)continue;
  seen.add(key);
  const message=normalize(m,id);if(message?.id===m.id)matches.push({dialog:d,message});
 }
 // If any raw trailing message could not be mapped we cannot safely page past it.
 const tail=raw.at(-1),tailPeer=safePeer(getPeerId,tail?.peerId);
 const next=(raw.length===DISCOVERY_LIMIT&&last&&last.id===tail?.id&&last.peer===tailPeer&&validGlobalCursor(last)&&!sameCursor(last,cursor)&&matches.length)?last:null;
 return {matches,next};
}
export function createDiscoveryAdapter({client,Api,utils,map,formatDialog,normalize,name,selfId}){
 const getPeerId=e=>utils.getPeerId(e);
 let contactsCache=null;
 function fromEntity(e){
  const id=safePeer(getPeerId,e);if(!id||!safeEntity(e))return null;
  const existing=map.get(id);
  if(existing)return formatDialog(existing);
  let inputEntity;try{inputEntity=id===selfId?new Api.InputPeerSelf():utils.getInputPeer(e)}catch{return null;}
  const isUser=e.className==='User',isChannel=e.className==='Channel',isGroup=e.className==='Chat'||isChannel&&!!e.megagroup;
  return formatDialog({id,entity:e,inputEntity,name:name(e),title:e.title,isUser,isChannel,isGroup,unreadCount:0});
 }
 function entitiesOf(response){
  const result=new Map();
  // Only retain bounded server entities; each page has 30 messages and a
  // bounded set of users/chats. A candidate is registered only when referenced.
  for(const entity of [...(response?.users||[]),...(response?.chats||[])].slice(0,1000)){
   const id=safePeer(getPeerId,entity);if(id&&safeEntity(entity))result.set(id,entity);
  }
  return result;
 }
 function dialogOf(id,entities){
  const e=entities.get(id);
  if(e)return fromEntity(e);
  const existing=map.get(id);return existing?formatDialog(existing):null;
 }
 return {
  globalSearch:async(query,kind='all',cursor=null)=>{
   const q=discoveryQuery(query);if(!validGlobalCursor(cursor))throw Error('DISCOVERY_CURSOR_INVALID');
   const offsetPeer=cursor?map.get(cursor.peer)?.inputEntity:new Api.InputPeerEmpty();
   if(!offsetPeer)throw Error('DISCOVERY_CURSOR_INVALID');
   const response=await client.invoke(new Api.messages.SearchGlobal({q,filter:discoveryFilter(Api,kind),minDate:0,maxDate:0,offsetRate:cursor?.rate??0,offsetPeer,offsetId:cursor?.id??0,limit:DISCOVERY_LIMIT}));
   const entities=entitiesOf(response);
   return globalPage(response,{cursor,getPeerId,dialogOf:id=>dialogOf(id,entities),normalize:(m,id)=>normalize(m,map.get(id))});
  },
  findPeers:async query=>{
   const value=discoveryQuery(query),q=value.replace(/^@/,'');if(!q)throw Error('DISCOVERY_QUERY_INVALID');
   if(value.startsWith('@')&&/^[A-Za-z0-9_]{3,32}$/.test(q)){
    const response=await client.invoke(new Api.contacts.ResolveUsername({username:q}));
    const id=safePeer(getPeerId,response?.peer),d=id?dialogOf(id,entitiesOf(response)):null;
    return {rows:d?[d]:[],limited:false};
   }
   // The search still works when the sponsored results cannot be loaded.
   const [response,sponsored]=await Promise.all([client.invoke(new Api.contacts.Search({q,limit:DISCOVERY_LIMIT})),client.invoke(new Api.contacts.GetSponsoredPeers({q})).catch(()=>null)]);
   const entities=new Map([...entitiesOf(sponsored),...entitiesOf(response)]),rows=[],seen=new Set();
   // Telegram's order: own results, sponsored results, other results. A full page
   // of own results still leaves room for the sponsored ones.
   const ads=(sponsored?.peers||[]).slice(0,DISCOVERY_LIMIT);
   for(const p of [...(response?.myResults||[]).slice(0,DISCOVERY_LIMIT-ads.length),...ads,...(response?.results||[])].slice(0,DISCOVERY_LIMIT)){
    const ad=p.className==='SponsoredPeer'?p:null,id=safePeer(getPeerId,ad?ad.peer:p);if(!id||seen.has(id))continue;
    const d=dialogOf(id,entities);if(!d)continue;
    seen.add(id);rows.push(ad?{...d,sponsored:ad}:d);
   }
   return {rows,limited:rows.length>=DISCOVERY_LIMIT};
  },
  contacts:async(before=0)=>{
   if(!Number.isInteger(before)||before<0||before>=600||before%DISCOVERY_LIMIT)throw Error('DISCOVERY_CURSOR_INVALID');
   // Contacts API returns the whole set; load a bounded in-memory snapshot
   // only once per browse, registering no more than a page of peers at once.
   if(before===0||!contactsCache){
    const response=await client.invoke(new Api.contacts.GetContacts({hash:0}));
    const all=Array.from(response?.users||[]);contactsCache={candidates:all.slice(0,600).filter(e=>e.contact&&safeEntity(e)),limited:all.length>600};
   }
   const {candidates,limited}=contactsCache,rows=candidates.slice(before,before+DISCOVERY_LIMIT).map(fromEntity).filter(Boolean);
   return {rows,next:before+DISCOVERY_LIMIT<candidates.length?before+DISCOVERY_LIMIT:0,limited};
  },
  sharedMessages:async(id,kind,before=0)=>{
   if(kind==='all'||!map.has(id)||!(before===0||validId(before)))throw Error('DISCOVERY_CURSOR_INVALID');
   const d=map.get(id),input=d.inputEntity;
   const response=await client.invoke(new Api.messages.Search({peer:input,q:'',filter:discoveryFilter(Api,kind),minDate:0,maxDate:0,offsetId:before,addOffset:0,limit:SEARCH_PAGE_SIZE,maxId:0,minId:0,hash:0}));
   const fresh=entitiesOf(response).get(id);
   return searchPage(response?.messages||[],{before,normalize:m=>{const result=normalize(m,d);if(fresh?.noforwards)result.restricted=true;return result;},accept:m=>m.className!=='MessageEmpty'&&safePeer(getPeerId,m.peerId)===id});
  }
 };
}
