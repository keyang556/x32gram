import {zipSync} from 'fflate';
import {canForwardMessage} from './chat-folders.mjs';
import {abortIfRequested,sanitizeFilename} from './file-transfers.mjs';

export const BATCH_LIMIT=20;
export const BATCH_BYTES=32*1024*1024;
export const BATCH_WINDOW=200;
export function validBatchIds(ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>BATCH_LIMIT||new Set(ids).size!==ids.length||ids.some(id=>!Number.isInteger(id)||id<1||id>=2147483647))throw Error('BATCH_INVALID');
 return [...ids].sort((a,b)=>a-b);
}
export function batchRows(rows,focused){
 const at=Math.max(0,rows.findIndex(m=>m.id===focused)),start=Math.max(0,Math.min(at-Math.floor(BATCH_WINDOW/2),rows.length-BATCH_WINDOW));
 return rows.slice(start,start+BATCH_WINDOW).filter(m=>Number.isInteger(m.id)&&!m.serviceAction);
}
// Photo metadata exposes several renditions. Require a bounded upper size
// before buffering, including progressive sizes; unknown size is not safe.
export function batchMediaSize(m){
 const known=Number(m?.file?.size);
 if(Number.isSafeInteger(known)&&known>0)return known;
 const photo=m?.raw?.photo||m?.raw?.media?.photo;
 if(!photo||!Array.isArray(photo.sizes))return 0;
 let size=0;
 for(const p of photo.sizes){
  const values=[Number(p?.size),...(Array.isArray(p?.sizes)?p.sizes.map(Number):[]),Number(p?.bytes?.length)];
  for(const n of values)if(Number.isSafeInteger(n)&&n>size)size=n;
 }
 return size;
}
export function batchDownloadable(rows,chat){
 if(!rows.length||chat?.restricted||rows.some(m=>m.restricted||m.serviceAction||!m.file||batchMediaSize(m)<=0))return false;
 return rows.reduce((sum,m)=>sum+batchMediaSize(m),0)<=BATCH_BYTES;
}
export function batchDeleteScopes(rows,scopes){
 if(!rows.length)return [];
 return ['local','everyone'].filter(scope=>rows.every(m=>scopes(m).includes(scope)));
}
export function batchCanForward(rows,chat){return rows.length>0&&rows.every(m=>canForwardMessage(m,chat));}
export function validateBatchRows(ids,rows){
 const expected=validBatchIds(ids),byId=new Map((rows||[]).map(m=>[m.id,m]));
 if(rows?.length!==expected.length||byId.size!==expected.length||expected.some(id=>!byId.has(id)))throw Error('BATCH_NOT_AVAILABLE');
 return expected.map(id=>byId.get(id));
}
export function batchMediaIdentity(m){
 const media=m?.raw?.document||m?.raw?.media?.document||m?.raw?.photo||m?.raw?.media?.photo;
 return media?.id!=null?String(media.id):m?.file?.name+':'+m?.file?.size;
}
export function unchangedBatchMedia(original,fresh){
 return original.length===fresh.length&&original.every((m,i)=>m.id===fresh[i].id&&batchMediaIdentity(m)===batchMediaIdentity(fresh[i]));
}
export async function buildBatchArchive(rows,chat,download,{signal,onProgress=()=>{}}={}){
 if(!batchDownloadable(rows,chat))throw Error('BATCH_DOWNLOAD_NOT_ALLOWED');
 const contents=Object.create(null);let length=0;
 for(const [i,m] of rows.entries()){
  abortIfRequested(signal);
  const blob=await download(m,p=>onProgress((i+Math.max(0,Math.min(1,Number(p)||0)))/rows.length),{signal});
  abortIfRequested(signal);
  if(!(blob instanceof Blob)||blob.size<=0||blob.size>batchMediaSize(m)||length+blob.size>BATCH_BYTES)throw Error('BATCH_DOWNLOAD_UNCONFIRMED');
  length+=blob.size;
  // Prefix the numeric message ID so duplicate names remain distinct and
  // archive paths never resolve to a parent directory.
  let base=sanitizeFilename(m.file.name).replace(/[<>:"|?*\u007f\u202a-\u202e\u2066-\u2069]/gu,'_');
  if(base.length>200){const extension=base.match(/\.[^.]{1,20}$/)?.[0]||'';base=base.slice(0,200-extension.length)+extension;}
  if(!base||base==='.'||base==='..')base='attachment';
  contents[m.id+'-'+base]=new Uint8Array(await blob.arrayBuffer());
  onProgress((i+1)/rows.length);
 }
 abortIfRequested(signal);
 return new Blob([zipSync(contents,{level:0})],{type:'application/zip'});
}
// Stop after the first ambiguous result: a timed-out RPC might still finish,
// so never retry it or continue destructive commands automatically.
export async function executeBatchDelete(rows,remove,{timeoutMs=25000,onConfirmed=()=>{},stillValid=()=>true}={}){
 const confirmed=[];let uncertain=null;
 for(const row of rows){
  if(!stillValid())break;
  let timer;
  try{
   const result=await Promise.race([remove(row),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('BATCH_TIMEOUT')),timeoutMs)})]);
   if(!result)throw Error('BATCH_DELETE_UNCONFIRMED');
   confirmed.push(row.id);onConfirmed(row.id);
  }catch{uncertain=row.id;break;}finally{clearTimeout(timer)}
 }
 return {confirmed,uncertain,total:rows.length};
}
export async function boundedBatchRequest(request,timeoutMs=30000){
 let timer;
 try{return await Promise.race([Promise.resolve().then(request),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('BATCH_TIMEOUT')),timeoutMs)})]);}
 finally{clearTimeout(timer)}
}
