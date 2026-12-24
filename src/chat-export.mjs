import {zipSync} from 'fflate';
import {abortIfRequested} from './file-transfers.mjs';

// A bounded browser-only export, not a full account download. No backend,
// external URLs, or stored session/auth material is involved.
export const EXPORT_LIMITS=Object.freeze({messages:2000,scanned:5000,mediaBytes:32*1024*1024,metadataBytes:3*1024*1024,archiveBytes:56*1024*1024,fileBytes:32*1024*1024});
export const EXPORT_MEDIA=Object.freeze(['photo','video_file','voice_message','video_message','sticker','animation','file']);
const mediaFolders={photo:'photos',video_file:'video_files',voice_message:'voice_messages',video_message:'video_messages',sticker:'stickers',animation:'animations',file:'files'};
const allowedFormats=new Set(['html','json','both']);
const encoder=new TextEncoder();
const invalid=()=>Error('CHAT_EXPORT_INVALID');
function parseDay(value,end=false){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw invalid();
 const [y,m,d]=value.split('-').map(Number);
 if(y<1970||y>2037)throw invalid();
 const day=new Date(y,m-1,d);
 if(day.getFullYear()!==y||day.getMonth()!==m-1||day.getDate()!==d)throw invalid();
 if(end)day.setDate(day.getDate()+1); // exclusive next local midnight, including DST
 return Math.floor(day.getTime()/1000);
}
export function exportOptions(input={},chat={}){
 const format=input.format,media=input.media,fileMiB=Number(input.fileMiB);
 if(!allowedFormats.has(format)||!Array.isArray(media)||media.length>EXPORT_MEDIA.length||new Set(media).size!==media.length||media.some(x=>!EXPORT_MEDIA.includes(x))||![1,4,8,16,32].includes(fileMiB))throw invalid();
 if(chat.restricted)throw Error('CHAT_EXPORT_RESTRICTED');
 const from=parseDay(input.from),until=parseDay(input.to,true);
 if(from!==null&&until!==null&&from>=until)throw invalid();
 return {format,media:[...media],fileBytes:fileMiB*1024*1024,from,until,ownOnly:chat.public===true||input.ownOnly===true,locale:typeof input.locale==='string'?input.locale:'en'};
}
const escaped=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=time=>Number.isInteger(time)&&time>=0&&time<=2147483647?new Date(time*1000).toISOString():null;
const peerId=value=>{
 const n=Number(value);return Number.isSafeInteger(n)?n:String(value);
};
export function safeExportPath(kind,id,filename){
 const dir=mediaFolders[kind];
 if(!dir||!Number.isSafeInteger(id)||id<=0)throw invalid();
 let base=String(filename||'attachment').normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,'_').replace(/^[. ]+|[. ]+$/g,'').slice(0,120);
 if(!base)base='attachment';
 if(typeof base.toWellFormed==='function')base=base.toWellFormed();
 return dir+'/'+id+'-'+base;
}
function messageRecord(m){
 const date=iso(m.date);
 const row={id:m.id,type:m.serviceAction?'service':'message',date:date||'',date_unixtime:date?String(m.date):'',text:String(m.text??''),text_entities:m.text?[{type:'plain',text:String(m.text)}]:[]};
 if(m.spoilerRedacted||m.spoiler)row.spoiler_redacted=true;
 if(m.serviceAction)row.action=String(m.serviceAction);
 if(m.sender)row[m.serviceAction?'actor':'from']=String(m.sender);
 if(m.senderId)row[m.serviceAction?'actor_id':'from_id']=String(m.senderId);
 if(Number.isSafeInteger(m.replyTo)&&m.replyTo>0)row.reply_to_message_id=m.replyTo;
 if(m.forwardedFrom)row.forwarded_from=String(m.forwardedFrom);
 if(iso(m.editedDate)){row.edited=iso(m.editedDate);row.edited_unixtime=String(m.editedDate);}
 if(m.media){
  if(!['photo','file'].includes(m.media.kind))row.media_type=m.media.kind;
  if(m.media.filename)row.file_name=String(m.media.filename);
  if(Number.isSafeInteger(m.media.size)&&m.media.size>0)row.file_size=m.media.size;
 }
 return row;
}
function formatHtml(chat,rows,meta,labels={}){
 const l={title:'Chat history export',partial:'Partial export — narrow the date range and export again.',info:'Export contains only eligible messages and selected available attachments.',own:'Only messages sent by you.',message:'Message',notSaved:'Attachment not included',reply:'Reply to',forward:'Forwarded from',service:'Service message',skipped:'Skipped {protected} protected messages; {media} selected attachments could not be included.',...labels};
 const title=escaped(chat.name||l.title);
 const lang=/^[A-Za-z-]{2,16}$/.test(meta.locale)?meta.locale:'en';
 const htmlRows=rows.map(r=>{
  const path=r.photo||r.file;
  const link=path?'<p><a download href="'+path.split('/').map(encodeURIComponent).join('/')+'">'+escaped(r.file_name||path)+'</a> ('+escaped(path)+')</p>':(r.file_name||r.media_type)?'<p>'+escaped(l.notSaved)+': '+escaped(r.file_name||r.media_type)+'</p>':'';
  return '<li><article><h2>'+escaped(r.from||r.actor||l.service)+' · '+escaped(l.message)+' '+r.id+'</h2><p><time datetime="'+escaped(r.date)+'">'+escaped(r.date)+'</time></p>'+
   (r.reply_to_message_id?'<p>'+escaped(l.reply)+': '+r.reply_to_message_id+'</p>':'')+(r.forwarded_from?'<p>'+escaped(l.forward)+': '+escaped(r.forwarded_from)+'</p>':'')+
   (r.action?'<p>'+escaped(r.action)+'</p>':'')+'<p class="message">'+escaped(r.text)+'</p>'+link+'</article></li>';
 }).join('');
 return '<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><meta name="referrer" content="no-referrer"><title>'+title+'</title><style>body{font:1rem/1.6 system-ui,sans-serif;max-width:60rem;margin:auto;padding:1rem}li{margin-bottom:1rem}h2{font-size:1.1rem}.message{white-space:pre-wrap;overflow-wrap:anywhere}a{overflow-wrap:anywhere}</style></head><body><main><h1>'+title+'</h1><p>'+escaped(l.info)+'</p>'+(meta.partial?'<p><strong>'+escaped(l.partial)+'</strong></p>':'')+(meta.own_only?'<p>'+escaped(l.own)+'</p>':'')+'<p>'+escaped(l.skipped.replace('{protected}',String(meta.protected_skipped)).replace('{media}',String(meta.media_skipped)))+'</p><ol>'+htmlRows+'</ol></main></body></html>';
}
function asBytes(data){return data instanceof Uint8Array?data:data instanceof ArrayBuffer?new Uint8Array(data):null}
// Source is bound to the chosen chat by its adapter, not a user-provided peer.
// Iterate newest-first, deduplicate, retain only the bounded export rows.
export async function buildChatExport({chat,options,source,signal,onProgress=()=>{},labels,limits=EXPORT_LIMITS}){
 const o=exportOptions(options,chat),rows=[],files=Object.create(null),seen=new Set();
 let scanned=0,metaBytes=0,mediaBytes=0,protectedSkipped=0,mediaSkipped=0,partial=false;
 const update=()=>onProgress({scanned:Math.max(scanned,source.inspected||0),messages:rows.length,mediaBytes});
 abortIfRequested(signal);update();
 for await(const m of source.messages(o,signal)){
  abortIfRequested(signal);
  if(scanned>=limits.scanned){partial=true;break;}
  scanned++;
  if(!m||!Number.isSafeInteger(m.id)||m.id<=0||seen.has(m.id))continue;
  seen.add(m.id);
  if(m.restricted){protectedSkipped++;continue;} // Do not export even the protected text/filename.
  if(o.ownOnly&&!m.out||!iso(m.date)||(o.from!==null&&m.date<o.from)||(o.until!==null&&m.date>=o.until))continue;
  if(rows.length>=limits.messages){partial=true;break;}
  const row=messageRecord(m),rowSize=encoder.encode(JSON.stringify(row)).length;
  if(metaBytes+rowSize>limits.metadataBytes){partial=true;break;}
  if(m.media&&o.media.includes(m.media.kind)){
   const size=m.media.size;
   if(!Number.isSafeInteger(size)||size<=0||size>Math.min(o.fileBytes,limits.fileBytes)||!m.media.downloadable){mediaSkipped++;}
   else if(mediaBytes+size>limits.mediaBytes){mediaSkipped++;partial=true;}
   else{
    try{
     const data=asBytes(await source.download(m.media,signal));
     abortIfRequested(signal);
     if(!data||data.byteLength!==size)throw Error('CHAT_EXPORT_MEDIA_UNAVAILABLE');
     const path=safeExportPath(m.media.kind,m.id,m.media.filename);
     if(Object.hasOwn(files,path))throw invalid();
     files[path]=data;mediaBytes+=data.byteLength;
     if(m.media.kind==='photo')row.photo=path;
     else row.file=path;
    }catch(e){if(signal?.aborted||e?.name==='AbortError')throw e;mediaSkipped++;partial=true;}
   }
  }
  metaBytes+=rowSize;rows.push(row);if(rows.length%20===0)update();
 }
 abortIfRequested(signal);
 partial=partial||!!source.partial;
 rows.sort((a,b)=>a.id-b.id);
 const meta={source:'x32gram',version:1,partial,own_only:o.ownOnly,from:options.from||null,to:options.to||null,locale:o.locale,protected_skipped:protectedSkipped,media_skipped:mediaSkipped,scanned:Math.max(scanned,source.inspected||0)};
 const result={name:String(chat.name??''),type:chat.exportType||'personal_chat',id:peerId(chat.bareId??chat.id),messages:rows,x32gram_export:meta};
 const stamp=new Date().toISOString().slice(0,10),suffix=partial?'-partial':'';
 if(o.format!=='html')files['result.json']=encoder.encode(JSON.stringify(result,null,2)+'\n');
 if(o.format!=='json')files['messages.html']=encoder.encode(formatHtml(chat,rows,meta,labels));
 const bytes=Object.values(files).reduce((total,value)=>total+value.byteLength,0);
 if(bytes>limits.archiveBytes)throw Error('CHAT_EXPORT_TOO_LARGE');
 abortIfRequested(signal);
 const zip=o.media.length>0||o.format==='both';
 const raw=zip?zipSync(files,{level:0}):files[o.format==='json'?'result.json':'messages.html'];
 if(raw.byteLength>limits.archiveBytes)throw Error('CHAT_EXPORT_TOO_LARGE');
 const extension=zip?'zip':o.format;
 const type=zip?'application/zip':o.format==='json'?'application/json':'text/html';
 update();
 return {blob:new Blob([raw],{type}),filename:'x32gram-chat-export-'+stamp+suffix+'.'+extension,partial,messages:rows.length,mediaSkipped,protectedSkipped};
}
