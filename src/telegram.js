import {messageLinks} from './message-links.mjs';
import {Buffer} from 'buffer';
import {accountUploadBytes,BIG_FILE_BYTES,uploadParts,writeDownload,abortIfRequested} from './file-transfers.mjs';
import { TelegramClient, Api, utils, helpers } from 'teleproto';
import { MemorySession } from 'teleproto/sessions';
import { NewMessage, Raw } from 'teleproto/events';
import {normalizeDialogStatus,dialogUpdatePatch,applyDialogPatch} from './dialog-status.mjs';
const stringId=x=>x==null?'':String(x);
const name=x=>x?.title || [x?.firstName,x?.lastName].filter(Boolean).join(' ') || x?.username || '未知傳送者';
function normalize(m,dialog) {
  const doc=m.document || m.media?.document;
  const photo=m.photo || m.media?.photo;
  const filename=doc?.attributes?.find(a=>a.className==='DocumentAttributeFilename')?.fileName;
  const audio=doc?.attributes?.find(a=>a.className==='DocumentAttributeAudio');
  const video=doc?.attributes?.find(a=>a.className==='DocumentAttributeVideo');
  let file=null;
  if(doc?.id) file={name:filename|| (audio?.voice?'voice.ogg':audio?'audio':video?'video':'附件'),size:Number(doc.size||0),kind:audio?.voice?'語音訊息':audio?'音訊':video?'影片':'文件'};
  else if(photo?.id) file={name:'photo.jpg',size:0,kind:'相片'};
  const restricted=Boolean(m.noforwards||dialog?.entity?.noforwards||m.ttlPeriod||m.media?.ttlSeconds);
  const forward=m.fwdFrom?.fromName||m.forward?.sender?.title||m.forward?.sender?.firstName||null;
  const watermark=dialog?.dialog?.readOutboxMaxId;const read=dialog?.isUser&&!dialog?.entity?.self&&!dialog?.entity?.bot&&typeof watermark==='number'&&m.id<=watermark?true:undefined;
  return {id:m.id,silent:!!m.silent,sender:m.out?'我':m.postAuthor|| (m.sender?name(m.sender):'未知傳送者'),forwardedFrom:forward,read,serviceAction:!m.message&&m.action?m.action.className:null,links:messageLinks(m.message,m.entities),text:m.message|| (m.action?'服務訊息：'+m.action.className:''),date:typeof m.date==='number'?m.date:Math.floor(new Date(m.date).getTime()/1000),out:!!m.out,replyTo:m.replyTo?.replyToMsgId||null,edited:!!m.editDate,file,restricted,raw:m};
}
export async function connectTelegram(credentials,ask,onAuthError) {
  const {apiId,apiHash,phone,langCode='en'}=credentials;
  const client=new TelegramClient(new MemorySession(),apiId,apiHash,{connectionRetries:2,requestRetries:2,autoReconnect:true,deviceModel:'x32gram Web (experimental)',appVersion:'0.1.0',langCode,systemLangCode:langCode});
  // No persistent login state, telemetry, or app-side server.
  try {
    await client.start({phoneNumber:()=>phone,phoneCode:(_viaApp,info)=>ask('Telegram 登入驗證碼（由 Telegram 傳送）','text'),password:()=>ask('Telegram 兩步驟驗證密碼','password'),emailAddress:()=>ask('Telegram 要求的登入電子郵件','email'),emailVerification:()=>ask('電子郵件驗證碼','text'),onError:e=>{onAuthError(e);return true}});
  } catch(e) {await client.disconnect().catch(()=>{});throw e;}
  const me=await client.getMe();
  const uploadLimit=accountUploadBytes(await client._getAppConfig(),!!me?.premium);
  const selfId=String(await client.getPeerId(me));
  const map=new Map();
  const peer=id=>{const d=map.get(id);if(!d)throw Error('找不到聊天');return d.inputEntity};
  function formatDialog(d){const id=stringId(d.id);map.set(id,d);return {id,isSelf:id===selfId,name:d.name||d.title||name(d.entity),type:d.isChannel&&!d.isGroup?'channel':d.isGroup?'group':'user',restricted:!!d.entity?.noforwards,...normalizeDialogStatus(d)}}
  return {demo:false,account:name(me),uploadLimit,
   langpack:async(langCode,keys)=>{
    if(!Array.isArray(keys)||!keys.length)return [];
    for(const langPack of ['webk','web']){
     try{const result=await client.invoke(new Api.langpack.GetStrings({langPack,langCode,keys}));
      const records=Array.from(result||[]).filter(r=>r.className==='LangPackString'&&typeof r.key==='string'&&typeof r.value==='string').map(r=>({key:r.key,value:r.value}));
      if(records.length)return records;
     }catch{}
    }
    return [];
   },
   savedDialog:async()=>{
    if(map.has(selfId))return formatDialog(map.get(selfId));
    return formatDialog({id:selfId,entity:me,inputEntity:new Api.InputPeerSelf(),name:name(me),isUser:true,unreadCount:0});
   },
   setPinned:async(id,pinned)=>{
    const d=map.get(id);if(!d)throw Error('找不到聊天');
    const result=await client.invoke(new Api.messages.ToggleDialogPin({peer:d.inputDialog||new Api.InputDialogPeer({peer:peer(id)}),pinned:pinned||undefined}));
    if(!result)throw Error('Pin rejected');d.pinned=pinned;if(d.dialog)d.dialog.pinned=pinned;
   },
   setArchived:async(id,archived)=>{
    const d=map.get(id);if(!d)throw Error('找不到聊天');
    await client.editPeerFolders(peer(id),archived?1:0);d.archived=archived;if(d.dialog)d.dialog.folderId=archived?1:undefined;
   },
   forwardToSaved:async(id,mid)=>client.forwardMessages(new Api.InputPeerSelf(),{messages:[mid],fromPeer:peer(id)}),
   dialogs:async(limit,folder=0)=>Array.from(await client.getDialogs({limit,folder,ignoreMigrated:true})).map(formatDialog),
   messages:async(id,before=0)=>Array.from(await client.getMessages(peer(id),{limit:30,...(before?{offsetId:before}:{})})).filter(m=>m?.id).map(m=>normalize(m,map.get(id))).sort((a,b)=>a.id-b.id),
   markRead:async(id,mid)=>client.markAsRead(peer(id),mid),
   send:async(id,text,file,replyTo,progress,signal)=>{
    if(!file)return normalize(await client.sendMessage(peer(id),{message:text,replyTo,formattingEntities:[]}),map.get(id));
    abortIfRequested(signal);
    if(file.size<=0||file.size>uploadLimit)throw Error('FILE_SIZE_INVALID');
    let input=file;
    if(file.size>BIG_FILE_BYTES){
     // Teleproto 1.237.0's browser uploadFile buffers the entire Blob. Its
     // pinned transfer scheduler handles DC sessions, retries and premium
     // flood waits, while our source feeds it bounded 512 KiB slices.
     const fileId=helpers.generateRandomLong(true),dcId=client.session.dcId;
     const parts=await uploadParts(file,(filePart,fileTotalParts,bytes)=>
      client._files.run('upload',dcId,()=>new Api.upload.SaveBigFilePart({fileId,filePart,fileTotalParts,bytes:Buffer.from(bytes)}),signal),
      {maxBytes:uploadLimit,progress,signal});
     input=new Api.InputFileBig({id:fileId,parts,name:file.name});
    }
    abortIfRequested(signal);
    const onProgress=value=>{onProgress.isCanceled=!!signal?.aborted;progress(value);};
    signal?.addEventListener('abort',()=>{onProgress.isCanceled=true},{once:true});
    return normalize(await client.sendFile(peer(id),{file:input,caption:text,replyTo,forceDocument:true,
     formattingEntities:[],progressCallback:onProgress,attributes:[new Api.DocumentAttributeFilename({fileName:file.name})]}),map.get(id));
   },
   edit:async(id,mid,text)=>normalize(await client.editMessage(peer(id),{message:mid,text,formattingEntities:[]}),map.get(id)),
   remove:async(id,mid)=>client.deleteMessages(peer(id),[mid],{revoke:false}),
   download:async(m,progress,{write,signal}={})=>{
    if(m.restricted)throw Error('此訊息限制儲存');
    if(write){
     // The large-file path only applies to documents with a known byte size.
     await writeDownload(client.iterDownload(m.raw,{limit:m.file.size,signal}),write,{size:m.file.size,progress,signal});
     return;
    }
    const bytes=await client.downloadMedia(m.raw,{signal,progressCallback:(done,total)=>progress(Number(done)/Number(total||1))});
    abortIfRequested(signal);if(!bytes||typeof bytes==='string')throw Error('無法取得附件');return new Blob([bytes]);
   },
   sponsors:async(id)=>{const res=await client.invoke(new Api.messages.GetSponsoredMessages({peer:peer(id)}));return res.messages||[];},
   viewSponsor:async(ad)=>client.invoke(new Api.messages.ViewSponsoredMessage({randomId:ad.randomId})),
   clickSponsor:async(ad)=>client.invoke(new Api.messages.ClickSponsoredMessage({randomId:ad.randomId})),
   subscribe:(onMessage,onDialogPatch)=>{const event=new NewMessage({});const fn=e=>{const id=stringId(e.chatId);if(map.has(id))onMessage(id,normalize(e.message,map.get(id)));};
    // Pinned, muted and read states can change on another signed-in client.
    const raw=new Raw({types:[Api.UpdateReadHistoryOutbox,Api.UpdateReadChannelOutbox,Api.UpdateReadHistoryInbox,Api.UpdateReadChannelInbox,Api.UpdateDialogUnreadMark,Api.UpdateDialogPinned,Api.UpdateNotifySettings]});
    const onRaw=u=>{
      const patch=dialogUpdatePatch(u);if(!patch)return;
      try{
       const rawPeer=u.channelId?new Api.PeerChannel({channelId:u.channelId}):u.peer?.peer||u.peer;
       const id=stringId(utils.getPeerId(rawPeer)),dialog=map.get(id);
       if(!dialog)return;
       if(dialog.dialog&&Object.hasOwn(patch,'readOutboxMaxId'))applyDialogPatch(dialog.dialog,{readOutboxMaxId:patch.readOutboxMaxId});
       if(dialog.dialog&&Object.hasOwn(patch,'readInboxMaxId'))applyDialogPatch(dialog.dialog,{readInboxMaxId:patch.readInboxMaxId});
       if(dialog.dialog&&Object.hasOwn(patch,'unreadMark'))dialog.dialog.unreadMark=patch.unreadMark;
       if(Object.hasOwn(patch,'pinned'))dialog.pinned=patch.pinned;
       onDialogPatch?.(id,patch);
      }catch{} // unknown/unloaded peers do not change state
    };
    client.addEventHandler(fn,event);client.addEventHandler(onRaw,raw);
    return ()=>{client.removeEventHandler(fn,event);client.removeEventHandler(onRaw,raw);};
   },
   logout:async()=>{try{await client.invoke(new Api.auth.LogOut());}finally{await client.disconnect();}}
  };
}
