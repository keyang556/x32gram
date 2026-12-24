import {CHAT_ENTRY_CHOICES} from './chat-entry.mjs';
import {SOUND_EVENTS,SOUND_ID_PATTERN,resolveSoundChoice,canonicalSoundId} from './sounds.mjs';
// A portable settings backup deliberately excludes account/session material,
// notification permissions, microphone/call opt-ins, messages and device data.
export const SETTINGS_FILENAME='x32gram-settings.json';
export const SETTINGS_MARKER='X32GRAM_SETTINGS_V1';
export const SETTINGS_MAX_BYTES=4096;
export const SETTINGS_SEARCH_LIMIT=20;
const FORMAT='x32gram-settings';
const languages=new Set(['auto','en','zh-Hant','zh-Hans','es','ru','uk']);
const layouts=new Set(['auto','desktop','mobile']);
const schemes=new Set(['telegram','minimal','off']);
const invalid=()=>Error('SETTINGS_BACKUP_INVALID');
function exactKeys(value,keys){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const actual=Object.keys(value);
 return actual.length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}
export function validateSettings(value,version){
 const hasEntry=!!value&&Object.hasOwn(value,'entryFocus');
 if(!exactKeys(value,hasEntry?['language','layout','entryFocus','sounds']:['language','layout','sounds'])||(hasEntry?![undefined,3].includes(version)||!CHAT_ENTRY_CHOICES.includes(value.entryFocus):version===3)||
    !languages.has(value.language)||!layouts.has(value.layout)||
    !Number.isFinite(value.sounds?.volume)||value.sounds.volume<0||value.sounds.volume>1)throw invalid();
 const root={language:value.language,layout:value.layout,...(hasEntry?{entryFocus:value.entryFocus}:{})};
 if(!hasEntry&&(version===undefined||version===1)&&exactKeys(value.sounds,['scheme','volume'])&&typeof value.sounds.scheme==='string'&&SOUND_ID_PATTERN.test(value.sounds.scheme)){
  return {...root,sounds:{scheme:schemes.has(value.sounds.scheme)?value.sounds.scheme:canonicalSoundId(value.sounds.scheme)==='x32'?'minimal':'telegram',volume:value.sounds.volume}};
 }
 if((version===undefined||version===2||version===3)&&exactKeys(value.sounds,['choices','volume'])&&value.sounds.choices&&typeof value.sounds.choices==='object'&&!Array.isArray(value.sounds.choices)&&Object.keys(value.sounds.choices).every(e=>SOUND_EVENTS.includes(e)&&typeof value.sounds.choices[e]==='string'&&SOUND_ID_PATTERN.test(value.sounds.choices[e]))){
  return {...root,sounds:{volume:value.sounds.volume,choices:Object.fromEntries(SOUND_EVENTS.map(e=>[e,resolveSoundChoice(e,Object.hasOwn(value.sounds.choices,e)?value.sounds.choices[e]:undefined)]))}};
 }
 throw invalid();
}
export function encodeSettings(value){
 const settings=validateSettings(value),version=settings.entryFocus?3:settings.sounds.choices?2:1;
 return new TextEncoder().encode(JSON.stringify({format:FORMAT,version,settings},null,2)+'\n');
}
function checkedBytes(value){
 const bytes=value instanceof ArrayBuffer?new Uint8Array(value):value instanceof Uint8Array?value:null;
 if(!bytes||bytes.byteLength===0||bytes.byteLength>SETTINGS_MAX_BYTES)throw invalid();
 return bytes;
}
export function decodeSettings(value){
 try{
  const bytes=checkedBytes(value),doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!exactKeys(doc,['format','version','settings'])||doc.format!==FORMAT||![1,2,3].includes(doc.version))throw invalid();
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
 return Number.isSafeInteger(date)&&date>0?date:null;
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
  async restoreSettingsBackup(){
   const found=await search({marker:SETTINGS_MARKER,limit:SETTINGS_SEARCH_LIMIT});
   const list=[];for(const message of found||[]){list.push(message);if(list.length===SETTINGS_SEARCH_LIMIT)break;}
   const latest=list.filter(m=>isSettingsBackupMessage(m,selfId)).sort((a,b)=>b.id-a.id)[0];
   if(!latest)return null;
   // Never silently roll back to an older backup if the newest exact match
   // is corrupt, oversized or unsupported.
   const expected=documentSize(latest);
   const data=checkedBytes(await download(latest));
   if(data.byteLength!==expected)throw invalid();
   return {settings:decodeSettings(data),date:newestDate(latest),id:latest.id};
  }
 };
}
