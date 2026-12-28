import {validatePortableSettings,invalidSettings as invalid,exactKeys} from './portable-settings.mjs';
// Both destinations use the same bounded, versioned JSON document. The
// stable caption marker is independent of the schema version.
export const SETTINGS_FILENAME='x32gram-settings.json';
export const SETTINGS_MARKER='X32GRAM_SETTINGS_V1';
export const SETTINGS_MAX_BYTES=16384;
export const SETTINGS_SEARCH_LIMIT=20;
export const SETTINGS_VERSION=4;
const FORMAT='x32gram-settings';
export function validateSettings(value,version=SETTINGS_VERSION){
 if(version!==SETTINGS_VERSION){
  const keys=version===3?['language','layout','entryFocus','sounds']:['language','layout','sounds'];
  if(![1,2,3].includes(version)||!exactKeys(value,keys)||!exactKeys(value.sounds,version===1?['scheme','volume']:['choices','volume']))throw invalid();
 }
 return validatePortableSettings(value);
}
export function encodeSettings(value){
 const settings=validateSettings(value);
 return checkedBytes(new TextEncoder().encode(JSON.stringify({format:FORMAT,version:SETTINGS_VERSION,settings},null,2)+'\n'));
}
function checkedBytes(value){
 const bytes=value instanceof ArrayBuffer?new Uint8Array(value):value instanceof Uint8Array?value:null;
 if(!bytes||bytes.byteLength===0||bytes.byteLength>SETTINGS_MAX_BYTES)throw invalid();
 return bytes;
}
export function decodeSettings(value){
 try{
  const bytes=checkedBytes(value),doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!exactKeys(doc,['format','version','settings'])||doc.format!==FORMAT||![1,2,3,SETTINGS_VERSION].includes(doc.version))throw invalid();
  return validateSettings(doc.settings,doc.version);
 }catch{throw invalid()}
}
export function settingsCaption(description){
 if(typeof description!=='string')throw invalid();
 const text=description.trim();
 if(!text||text.length>500||!text.toLowerCase().includes('x32gram')||/[\u0000-\u001f\u007f]/u.test(text))throw invalid();
 return SETTINGS_MARKER+'\n'+text;
}
function exactCaption(value){
 if(typeof value!=='string'||!value.startsWith(SETTINGS_MARKER+'\n'))return false;
 try{return settingsCaption(value.slice(SETTINGS_MARKER.length+1))===value}catch{return false}
}
function isSelfPeer(peer,selfId){return /^[1-9]\d*$/.test(String(selfId))&&peer?.className==='PeerUser'&&String(peer.userId)===String(selfId)}
function documentOf(m){return m?.document||m?.media?.document}
function documentName(m){
 const names=documentOf(m)?.attributes?.filter(a=>a?.className==='DocumentAttributeFilename');
 return names?.length===1?names[0].fileName:null;
}
// Saved Messages can encode own messages without fromId; Teleproto derives
// senderId from PeerUser for incoming-style self messages. A known explicit
// sender mismatch is always rejected, as is any forwarding/bot metadata.
export function isSettingsBackupMessage(m,selfId){
 if(!m||!Number.isSafeInteger(m.id)||m.id<=0||!isSelfPeer(m.peerId,selfId)||
    m.fwdFrom||m.forward||m.viaBotId||m.viaBusinessBotId||m.post||m.action||
    m.noforwards||m.ttlPeriod||m.media?.ttlSeconds||
    (m.savedPeerId&&!isSelfPeer(m.savedPeerId,selfId)))return false;
 if(m.fromId&&!isSelfPeer(m.fromId,selfId))return false;
 if(m.senderId!=null&&String(m.senderId)!==String(selfId))return false;
 if(!m.fromId&&m.senderId==null&&m.out!==true)return false;
 let doc=documentOf(m);
 return m.media?.className==='MessageMediaDocument'&&doc?.className==='Document'&&documentName(m)===SETTINGS_FILENAME&&exactCaption(m.message);
}
function newestDate(m){
 const date=m?.date instanceof Date?Math.floor(m.date.getTime()/1000):Number(m?.date);
 return Number.isSafeInteger(date)&&date>0&&date<=8640000000000?date:null;
}
function documentSize(m){
 const doc=documentOf(m);
 // Telegram reports Document.size as a long; conversion is safe only after
 // bounding. No other types/files are downloaded.
 const size=Number(doc?.size);
 if(!Number.isSafeInteger(size)||size<=0||size>SETTINGS_MAX_BYTES)throw invalid();
 if(!['application/json','application/octet-stream'].includes(doc?.mimeType))throw invalid();
 return size;
}
// Adapter dependencies are intentionally peer-less: only the factory's fixed
// InputPeerSelf closures can act. Search is targeted, bounded, and never scans
// other chat histories. Return only settings and date, not message contents.
export function createSettingsSync({selfId,upload,search,download}){
 return {
  async backupSettings(encoded,description){
   const bytes=encodeSettings(decodeSettings(encoded)),caption=settingsCaption(description);
   const sent=await upload(bytes,caption);
   if(!Number.isSafeInteger(sent?.id)||sent.id<=0)throw Error('SETTINGS_BACKUP_UNCONFIRMED');
   return {id:sent.id,date:newestDate(sent)};
  },
  async listSettingsBackups({offsetId=0}={}){
   if(!Number.isSafeInteger(offsetId)||offsetId<0)throw invalid();
   const found=await search({marker:SETTINGS_MARKER,limit:SETTINGS_SEARCH_LIMIT,offsetId});
   const list=[];for(const message of found||[]){list.push(message);if(list.length===SETTINGS_SEARCH_LIMIT)break;}
   const ids=list.map(m=>m?.id).filter(id=>Number.isSafeInteger(id)&&id>0&&(!offsetId||id<offsetId));
   const nextOffset=list.length===SETTINGS_SEARCH_LIMIT&&ids.length?Math.min(...ids):null;
   const entries=[],seen=new Set();let skipped=0;
   for(const message of list.sort((a,b)=>(b?.id||0)-(a?.id||0))){
    if(!isSettingsBackupMessage(message,selfId)||offsetId&&message.id>=offsetId||seen.has(message.id))continue;
    seen.add(message.id);
    let expected;try{expected=documentSize(message)}catch{skipped++;continue}
    // A network failure is not evidence that the backup is invalid.
    const raw=await download(message);
    try{
     const data=checkedBytes(raw);
     if(data.byteLength!==expected)throw invalid();
     entries.push({settings:decodeSettings(data),date:newestDate(message),id:message.id});
    }catch{skipped++}
   }
   return {entries,nextOffset,skipped};
  }
 };
}
