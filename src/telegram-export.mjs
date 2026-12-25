// Uses Telegram's authorized takeout API, including its security delay. Never
// fall back to ordinary bulk history or download methods on takeout denial.
import {normalizeMessageSpoilers} from './message-spoilers.mjs';
import {normalizeRichMessage,richMessageText} from './rich-message.mjs';
import {Api,utils} from 'teleproto';
import {buildChatExport,exportOptions} from './chat-export.mjs';
import {chatExportLimits} from './export-limits.mjs';
import {abortIfRequested} from './file-transfers.mjs';

function displayName(entity){return entity?.title||[entity?.firstName,entity?.lastName].filter(Boolean).join(' ')||entity?.username||'';}
function peerKey(p){
 if(p?.className==='PeerUser'&&p.userId!=null)return 'user'+String(p.userId);
 if(p?.className==='PeerChat'&&p.chatId!=null)return 'chat'+String(p.chatId);
 if(p?.className==='PeerChannel'&&p.channelId!=null)return 'channel'+String(p.channelId);
 return '';
}
export function describeExportChat(d,selfId){
 const e=d?.entity;
 if(!e||!['User','Chat','Channel'].includes(e.className)||e.id==null||e.min||e.deleted||e.left||e.kicked)return null;
 const isSelf=e.className==='User'&&String(e.id)===String(selfId);
 const publicChat=e.className==='Channel'&&(!!e.username||e.usernames?.some(x=>x.active===true&&!!x.username));
 let exportType;
 if(e.className==='User')exportType=isSelf?'saved_messages':e.bot?'bot_chat':'personal_chat';
 else if(e.className==='Chat')exportType='private_group';
 else if(e.megagroup||e.gigagroup)exportType=publicChat?'public_supergroup':'private_supergroup';
 else exportType=publicChat?'public_channel':'private_channel';
 const bareId=String(e.id),expectedPeer=(e.className==='User'?'user':e.className==='Chat'?'chat':'channel')+bareId;
 return {id:String(d.id),bareId,name:d.name||d.title||displayName(e),isSelf,public:!!publicChat,restricted:!!(e.noforwards||e.restricted||e.restrictionReason?.length),exportType,expectedPeer,
  baseType:e.className,megagroup:!!(e.megagroup||e.gigagroup)};
}
function getEntityNames(result,me){
 const names=new Map([['user'+String(me.id),displayName(me)]]);
 for(const u of result.users||[])if(u?.id!=null)names.set('user'+String(u.id),displayName(u));
 for(const e of result.chats||[])if(e?.id!=null)names.set((e.className==='Chat'||e.className==='ChatForbidden'?'chat':'channel')+String(e.id),displayName(e));
 return names;
}
function mediaOf(m){
 const doc=m.media?.document,photo=m.media?.photo;
 if(!doc?.id&&!photo?.id)return null;
 let kind='file',filename;
 if(photo?.id){kind='photo';filename='photo.jpg';}
 else{
  const attrs=doc.attributes||[],audio=attrs.find(a=>a.className==='DocumentAttributeAudio'),video=attrs.find(a=>a.className==='DocumentAttributeVideo');
  if(attrs.some(a=>a.className==='DocumentAttributeSticker'||a.className==='DocumentAttributeCustomEmoji'))kind='sticker';
  else if(attrs.some(a=>a.className==='DocumentAttributeAnimated'))kind='animation';
  else if(audio?.voice)kind='voice_message';
  else if(video?.roundMessage)kind='video_message';
  else if(video)kind='video_file';
  filename=attrs.find(a=>a.className==='DocumentAttributeFilename')?.fileName||({sticker:doc.mimeType==='application/x-tgsticker'?'sticker.tgs':'sticker.webp',animation:'animation.mp4',voice_message:'voice.ogg',video_message:'video-message.mp4',video_file:'video.mp4',file:'attachment.bin'}[kind]);
 }
 let info=null;
 // getFileInfo chooses a known-size document/photo location. Unknown photo
 // sizes or unsupported media remain metadata only; no unbounded reads.
 try{info=utils.getFileInfo(m)}catch{}
 const size=Number(info?.size||doc?.size||0),downloadable=!!(info?.location&&Number.isInteger(info.dcId)&&Number.isSafeInteger(size)&&size>0);
 return {kind,filename,size,downloadable,location:info?.location,dcId:info?.dcId};
}
function rawDate(value){return value instanceof Date?Math.floor(value.getTime()/1000):Number(value);}
export function projectTakeoutMessage(m,chat,names,selfId){
 if(!m?.id||peerKey(m.peerId)!==chat.expectedPeer)return null; // Never export another peer returned by a malformed response.
 const ownKey='user'+String(selfId);
 // Strongest proof is server search from Self and known sender. Outgoing
 // flags are a secondary indicator for own anonymous/channel messages.
 const from=peerKey(m.fromId);
 const out=!!m.out||from===ownKey||chat.isSelf;
 const senderKey=from||(m.out||chat.isSelf?ownKey:chat.expectedPeer);
 const restricted=!!(chat.restricted||m.noforwards||m.ttlPeriod||m.media?.ttlSeconds||m.media?.className==='MessageMediaPaidMedia'||m.restrictionReason?.length);
 if(restricted)return {id:m.id,date:rawDate(m.date),restricted:true,out};
 const rich=normalizeRichMessage(m.richMessage),safeText=normalizeMessageSpoilers(m.message,m.entities);
 return {id:m.id,date:rawDate(m.date),editedDate:rawDate(m.editDate),text:rich?richMessageText(rich):safeText.text,spoilerRedacted:!!safeText.spoiler,sender:m.postAuthor||names.get(senderKey)||'',senderId:senderKey,out,
  serviceAction:m.action?.className||null,replyTo:m.replyTo?.replyToMsgId,forwardedFrom:m.fwdFrom?.fromName||names.get(peerKey(m.fwdFrom?.fromId))||null,media:mediaOf(m)};
}
function makeTakeoutFlags(chat,options){
 const flags={};
 if(chat.baseType==='User')flags.messageUsers=true;
 else if(chat.baseType==='Chat'){flags.messageChats=true;flags.messageMegagroups=true;}
 else if(chat.megagroup)flags.messageMegagroups=true;
 else flags.messageChannels=true;
 if(options.media.length){flags.files=true;flags.fileMaxSize=options.fileBytes;}
 return flags;
}
function delayed(e){return e?.constructor?.name==='TakeoutInitDelayError'||/TAKEOUT_INIT_DELAY/.test(String(e?.errorMessage||''));}
const callOptions=signal=>({abortSignal:signal,timeout:20000,floodSleepThreshold:0,maxRetryCount:1});
export async function exportTelegramChat({client,me,dialog,options,signal,onProgress,labels,write}){
 const chat=describeExportChat(dialog,String(me.id));
 if(!chat||chat.restricted||!dialog.inputEntity)throw Error('CHAT_EXPORT_RESTRICTED');
 const o=exportOptions(options,chat),limits=chatExportLimits({stream:typeof write==='function',mediaMiB:options.mediaMiB});
 o.fileBytes=Math.min(o.fileBytes,limits.fileBytes);
 abortIfRequested(signal);
 let id,result;
 try{
  // The init RPC is intentionally not locally aborted after dispatch, so if it
  // completes despite Cancel we can still finish its server session.
  const auth=await client.invoke(new Api.account.InitTakeoutSession(makeTakeoutFlags(chat,o)),undefined,callOptions(undefined));
  if(auth?.id==null)throw Error('CHAT_EXPORT_TAKEOUT_FAILED');
  id=auth.id;abortIfRequested(signal);
  const wrap=query=>new Api.InvokeWithTakeout({takeoutId:id,query});
  const invoke=(query,dc)=>client.invoke(wrap(query),dc,callOptions(signal));
  const source={
   partial:false,inspected:0,
   async *messages(){
    const raw=await invoke(new Api.messages.GetSplitRanges());
    if(!Array.isArray(raw)||raw.some(r=>!Number.isInteger(r.minId)||!Number.isInteger(r.maxId)||r.minId>r.maxId))throw Error('CHAT_EXPORT_TAKEOUT_FAILED');
    let ranges=[...raw].sort((a,b)=>b.maxId-a.maxId);
    if(chat.public)ranges=ranges.slice(0,1); // Telegram takeout docs: public groups/channels use last range.
    if(ranges.length>64){source.partial=true;ranges=ranges.slice(0,64);}
    let pages=0;
    for(const range of ranges){
     let offsetId=0;
     for(;;){
      abortIfRequested(signal);
      if(++pages>110||source.inspected>=limits.scanned){source.partial=true;return;}
      const base={peer:dialog.inputEntity,offsetId,addOffset:0,limit:Math.min(100,limits.scanned-source.inspected),maxId:0,minId:0,hash:0};
      const query=o.ownOnly?new Api.messages.Search({...base,q:'',fromId:new Api.InputPeerSelf(),filter:new Api.InputMessagesFilterEmpty(),minDate:o.from??0,maxDate:o.until??0}):
       new Api.messages.GetHistory({...base,offsetDate:offsetId===0?(o.until??0):0});
      const page=await invoke(new Api.InvokeWithMessagesRange({range,query}));
      if(!Array.isArray(page?.messages)||page.messages.length>base.limit)throw Error('CHAT_EXPORT_TAKEOUT_FAILED');
      if(!page.messages.length)break;
      source.inspected+=page.messages.length;
      const ids=page.messages.map(m=>m?.id).filter(x=>Number.isInteger(x)&&x>0&&(offsetId===0||x<offsetId));
      if(!ids.length){source.partial=true;break;}
      const names=getEntityNames(page,me);
      const dates=page.messages.filter(m=>m?.id>0&&Number.isFinite(rawDate(m.date))&&rawDate(m.date)>0).sort((a,b)=>b.id-a.id).map(m=>rawDate(m.date));
      for(const raw of page.messages){
       if(offsetId&&raw?.id>=offsetId)continue;
       const m=projectTakeoutMessage(raw,chat,names,me.id);
       if(m&&(o.from===null||m.date>=o.from)&&(o.until===null||m.date<o.until))yield m;
      }
      const next=Math.min(...ids);
      if(next<=1||(o.from!==null&&dates.length&&dates.every((d,i)=>i===0||d<=dates[i-1])&&dates.at(-1)<o.from))break;
      offsetId=next;
     }
    }
   },
   async *downloadChunks(media){
    if(!media.downloadable||!Number.isSafeInteger(media.size)||media.size<=0||media.size>Math.min(o.fileBytes,limits.fileBytes))throw Error('CHAT_EXPORT_MEDIA_UNAVAILABLE');
    const chunk=128*1024;
    for(let offset=0;offset<media.size;offset+=chunk){
     abortIfRequested(signal);
     const part=await invoke(new Api.upload.GetFile({location:media.location,offset,limit:chunk}),media.dcId);
     const bytes=part?.bytes;
     if(!(bytes instanceof Uint8Array)||bytes.byteLength!==Math.min(chunk,media.size-offset))throw Error('CHAT_EXPORT_MEDIA_UNAVAILABLE');
     yield bytes;
    }
   },
   async download(media){
    const output=new Uint8Array(media.size);let offset=0;
    for await(const bytes of source.downloadChunks(media)){output.set(bytes,offset);offset+=bytes.length;}
    return output;
   }
  };
  result=await buildChatExport({chat,options,source,signal,onProgress,labels,limits,write});
 }catch(e){if(signal?.aborted)abortIfRequested(signal);if(delayed(e))throw Error('CHAT_EXPORT_TAKEOUT_DELAY');throw e;}
 finally{
  if(id!=null){
   // Never log identifiers or raw errors. Finish even if Cancel was pressed.
   try{await client.invoke(new Api.InvokeWithTakeout({takeoutId:id,query:new Api.account.FinishTakeoutSession({success:!!result&&!result.partial||undefined})}),undefined,callOptions(undefined));}
   catch{if(result)result.takeoutFinishFailed=true;}
  }
 }
 return result;
}
