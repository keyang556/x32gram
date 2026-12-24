// Telegram account limits are counts of 512 KiB MTProto file parts.
// https://core.telegram.org/api/files
export const PART_BYTES=512*1024;
export const BIG_FILE_BYTES=10*1024*1024;
// Only applies when a browser cannot stream straight to a selected local file.
export const BUFFERED_DOWNLOAD_BYTES=128*1024*1024;
const DEFAULT_PARTS=4000, PREMIUM_PARTS=8000; // Teleproto 1.237.0 fallback if app config is unavailable
export function accountUploadBytes(config={},premium=false){
 const parts=config[premium?'upload_max_fileparts_premium':'upload_max_fileparts_default'];
 return (Number.isSafeInteger(parts)&&parts>0&&Number.isSafeInteger(parts*PART_BYTES)?parts:premium?PREMIUM_PARTS:DEFAULT_PARTS)*PART_BYTES;
}
export function requiresSavePicker(size){return Number(size)>BUFFERED_DOWNLOAD_BYTES;}
export function sanitizeFilename(name){return String(name||'attachment').replace(/[\\/\u0000-\u001f\u007f]/g,'_')||'attachment';}
export function abortIfRequested(signal){if(signal?.aborted)throw new DOMException('Aborted','AbortError');}
// Read only one part at a time per worker; even multi-gigabyte File instances
// are never converted into an aggregate ArrayBuffer or Buffer here.
export async function uploadParts(file,savePart,{maxBytes,signal,progress=()=>{},workers=4}={}){
 if(!Number.isSafeInteger(file?.size)||file.size<=0||file.size>maxBytes)throw new Error('FILE_SIZE_INVALID');
 const count=Math.ceil(file.size/PART_BYTES);
 let cursor=0,completed=0,failure;
 progress(0);
 async function worker(){
  try{
   for(;;){
    abortIfRequested(signal);
    if(failure||cursor>=count)return;
    const i=cursor++,start=i*PART_BYTES,end=Math.min(file.size,start+PART_BYTES);
    const bytes=await file.slice(start,end).arrayBuffer();
    abortIfRequested(signal);
    if(bytes.byteLength!==end-start)throw new Error('FILE_READ_SIZE_INVALID');
    if(failure)return;
    if(await savePart(i,count,bytes)!==true)throw new Error('FILE_PART_REJECTED');
    abortIfRequested(signal);
    completed+=bytes.byteLength;progress(completed/file.size);
   }
  }catch(e){failure??=e;}
 }
 await Promise.all(Array.from({length:Math.min(Math.max(1,workers),count)},()=>worker()));
 if(failure)throw failure;
 return count;
}
// Stream transfer into the supplied browser-local writer. Enforce the advertised
// size before committing the file, to avoid partial-file success announcements.
export async function writeDownload(chunks,write,{size,progress=()=>{},signal}={}){
 let done=0;progress(0);
 for await(const bytes of chunks){
  abortIfRequested(signal);
  if(size&&done+bytes.byteLength>size)throw new Error('FILE_DOWNLOAD_SIZE_INVALID');
  await write(bytes);done+=bytes.byteLength;if(size)progress(done/size);
 }
 abortIfRequested(signal);
 if(size&&done!==size)throw new Error('FILE_DOWNLOAD_SIZE_INVALID');
 progress(1);
 return done;
}
