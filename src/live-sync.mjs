// Exact dialog identity is essential when an update references a previously
// unlisted peer. Never substitute a username, sender or another returned row.
export const MAX_RECONCILE_MESSAGES=120;
export function canonicalPeerId(peer,peerId,selfId){
 try{
  if(peer?.className==='InputPeerSelf')return String(selfId||'');
  const id=String(peerId(peer));
  return /^-?[1-9]\d*$/.test(id)?id:'';
 }catch{return '';}
}
export function exactDialogWrapper(result,input,id,peerId,selfId){
 const target=String(id);
 if(!target||canonicalPeerId(input,peerId,selfId)!==target)return null;
 const dialog=result?.dialogs?.find(d=>d.className==='Dialog'&&canonicalPeerId(d.peer,peerId,selfId)===target);
 if(!dialog)return null;
 const entity=[...(result.users||[]),...(result.chats||[])].find(e=>
  ['User','Chat','ChatForbidden','Channel','ChannelForbidden'].includes(e.className)&&canonicalPeerId(e,peerId,selfId)===target);
 if(!entity)return null;
 const message=(result.messages||[]).find(m=>m.id===dialog.topMessage&&canonicalPeerId(m.peerId,peerId,selfId)===target);
 const isChannel=['Channel','ChannelForbidden'].includes(entity.className);
 return {id:target,entity,inputEntity:input,dialog,pinned:!!dialog.pinned,archived:dialog.folderId===1,
  unreadCount:dialog.unreadCount,message,isUser:entity.className==='User',isChannel,
  isGroup:['Chat','ChatForbidden'].includes(entity.className)||isChannel&&!!entity.megagroup};
}
// Bound lookup bursts and collapse concurrent requests for the same peer.
// A failed lookup is retryable; no guessed dialog is registered.
export function boundedPeerLookup(load,{limit=8}={}){
 const pending=new Map();
 return (id,input)=>{
  if(pending.has(id))return pending.get(id);
  if(pending.size>=limit)return Promise.resolve(null);
  const task=Promise.resolve().then(()=>load(id,input)).catch(()=>null);
  pending.set(id,task);
  task.finally(()=>{if(pending.get(id)===task)pending.delete(id)});
  return task;
 };
}
export function newMessageDeduper(limit=2048){
 const seen=new Set();
 return (id,mid)=>{
  if(!id||!Number.isInteger(mid)||mid<1)return false;
  const key=id+':'+mid;
  if(seen.has(key))return false;
  seen.add(key);if(seen.size>limit)seen.delete(seen.values().next().value);
  return true;
 };
}
// Bounded verified readback of loaded IDs. A mismatched peer or omitted ID
// is not a confirmed deletion; only explicit MessageEmpty can remove a row.
export function checkedReadback(rows,ids,id,peerId,selfId){
 const requested=new Set(ids),updated=[],deleted=[];
 for(const row of rows||[]){
  if(!row||!requested.has(row.id))continue;
  if(row.className==='MessageEmpty'){
   if(!row.peerId||canonicalPeerId(row.peerId,peerId,selfId)===String(id))deleted.push(row.id);
  }else if(canonicalPeerId(row.peerId,peerId,selfId)===String(id))updated.push(row);
 }
 return {updated,deleted};
}
export function sortedRecentDialogs(rows,limit){
 // Preserve Telegram's existing pin order. Incoming non-pinned chats move to
 // their recency position; keep explicit Saved Messages reachable.
 const unique=[...new Map(rows.map(d=>[d.id,d])).values()];
 const pins=unique.filter(d=>d.pinned),rest=unique.filter(d=>!d.pinned).sort((a,b)=>(b.lastDate||0)-(a.lastDate||0));
 const result=[...pins,...rest].slice(0,Math.max(limit,pins.length));
 const saved=unique.find(d=>d.isSelf);if(saved&&!result.some(d=>d.isSelf))result.push(saved);
 return result;
}
export function focusReadTarget({mid,lastRead=0,dialog,history,visible=true,active=true,historical=false}){
 return !dialog?.isSelf&&visible&&active&&!historical&&Number.isInteger(mid)&&mid>0&&
  mid>Math.max(lastRead,dialog?.readInboxMaxId||0)&&history?.some(m=>m.id===mid)?mid:null;
}
