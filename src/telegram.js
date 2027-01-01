import {createSponsoredAccountAdapter} from './sponsored-settings.mjs';
import {createSponsoredMessages} from './sponsored-messages.mjs';
import {normalizeDraft,apiDraft} from './draft-sync.mjs';
import {createForumAdapter,forumTopicId} from './forum-topics.mjs';
import {normalizeReactions,createReactionAdapter} from './message-reactions.mjs';
import {normalizePoll,createPollAdapter} from './polls.mjs';
import {acknowledgedSendId} from './reliable-send.mjs';
import {createDiscoveryAdapter} from './discovery.mjs';
import {normalizeMessageSpoilers} from './message-spoilers.mjs';
import {buildTelegramEntities,deriveEditedEntities} from './composer-entities.mjs';
import {createBatchAdapter} from './batch-adapter.mjs';
import {canonicalPeerId,exactDialogWrapper,boundedPeerLookup,newMessageDeduper,checkedReadback,MAX_RECONCILE_MESSAGES} from './live-sync.mjs';
import {attachmentError,groupedAttachmentId} from './attachment-batch.mjs';
import {normalizeRichMessage,richMessageText} from './rich-message.mjs';
import {pinPermission,pinScopes,pinRequestOptions,pinnedPage,validPinId} from './message-pin.mjs';
import {searchTelegramChat} from './chat-search.mjs';
import {deletionScopes,verifiedDelete,validDeletedIds} from './message-delete.mjs';
import {describeExportChat,exportTelegramChat} from './telegram-export.mjs';
import {MAX_BUFFER_ARCHIVE_BYTES} from './export-limits.mjs';
import {FOREVER_MUTE_UNTIL,boundedReplyContext} from './chat-actions.mjs';
import {typingUpdate} from './typing-sound.mjs';
import {createSettingsSync,SETTINGS_FILENAME} from './settings-sync.mjs';
import {createCallController} from './calls/controller.mjs';
import {authorizeSession} from './remember-session.mjs';
import {normalizeFolders,canForwardMessage,missingFolderPeerIds,scanDialogBatches} from './chat-folders.mjs';
import {messageLinks} from './message-links.mjs';
import {Buffer} from 'buffer';
import {createVideoParts} from './video-stream.mjs';
import {accountUploadBytes,BIG_FILE_BYTES,uploadParts,writeDownload,abortIfRequested} from './file-transfers.mjs';
import { TelegramClient, Api, utils, helpers, Logger } from 'teleproto';
import { StringSession } from 'teleproto/sessions';
import { NewMessage, EditedMessage, Raw } from 'teleproto/events';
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
  let replyOutsideChat=false;try{if(m.replyTo?.replyToPeerId)replyOutsideChat=String(utils.getPeerId(m.replyTo.replyToPeerId))!==String(dialog?.id);}catch{replyOutsideChat=true;}
  const watermark=dialog?.dialog?.readOutboxMaxId;const read=dialog?.isUser&&!dialog?.entity?.self&&!dialog?.entity?.bot&&typeof watermark==='number'&&m.id<=watermark?true:undefined;
  const poll=normalizePoll(m.media);
  const rich=normalizeRichMessage(m.richMessage);
  const concealed=normalizeMessageSpoilers(m.message|| (m.action?'服務訊息：'+m.action.className:''),m.entities);
  const text=rich?richMessageText(rich):concealed.text;
  return {reactions:normalizeReactions(m.reactions),forumTopic:dialog?.entity?.forum?forumTopicId(m):null,rich,poll,spoiler:rich?null:concealed.spoiler,id:m.id,groupedId:groupedAttachmentId(m.groupedId),pinned:!!m.pinned,silent:!!m.silent,sender:m.out?'我':m.postAuthor|| (m.sender?name(m.sender):'未知傳送者'),forwardedFrom:forward,read,serviceAction:!m.message&&m.action?m.action.className:null,links:rich?rich.links:messageLinks(m.message,m.entities),text,date:typeof m.date==='number'?m.date:Math.floor(new Date(m.date).getTime()/1000),out:!!m.out,replyTo:m.replyTo?.replyToMsgId||null,replyOutsideChat,edited:!!m.editDate,file,restricted,raw:m};
}
export async function connectTelegram(credentials,ask,onAuthError,{shouldLoadSponsors=()=>true}={}) {
  const {apiId,apiHash,phone,session,langCode='en'}=credentials;
  const client=new TelegramClient(new StringSession(session||''),apiId,apiHash,{connectionRetries:2,requestRetries:2,autoReconnect:true,baseLogger:new Logger('none'),deviceModel:'x32gram Web (experimental)',appVersion:'0.1.0',langCode,systemLangCode:langCode});
  // StringSession is stored only by the caller after explicit opt-in; no telemetry or app-side server.
  try {
    await authorizeSession(client,!!session,{phoneNumber:()=>phone,phoneCode:(_viaApp,info)=>ask('Telegram 登入驗證碼（由 Telegram 傳送）','text'),password:()=>ask('Telegram 兩步驟驗證密碼','password'),emailAddress:()=>ask('Telegram 要求的登入電子郵件','email'),emailVerification:()=>ask('電子郵件驗證碼','text'),onError:e=>{onAuthError(e);return true}});
    const me=await client.getMe();
    if(!me?.id)throw Error('SESSION_NOT_AUTHORIZED');
    return await connectedAdapter(client,me,{shouldLoadSponsors,apiId,apiHash});
  } catch(e) {try{await client.disconnect();}catch{throw Error('TAB_SESSION_DISCONNECT_FAILED');}throw e;}
}
async function connectedAdapter(client,me,{shouldLoadSponsors=()=>true,apiId,apiHash}={}){
  const uploadLimit=accountUploadBytes(await client._getAppConfig(),!!me?.premium);
  const selfId=String(await client.getPeerId(me));
  const map=new Map(),folderInputPeers=new Map();
  const peer=id=>{const d=map.get(id);if(!d)throw Error('找不到聊天');return d.inputEntity};
  function formatDialog(d){const id=stringId(d.id);map.set(id,d);return {id,canPinMessages:pinPermission(d),channelBacked:!!d.isChannel,isSelf:id===selfId,isContact:!!(d.entity?.contact||d.entity?.mutualContact),username:d.entity?.username||'',lastDate:d.message?.date instanceof Date?Math.floor(d.message.date.getTime()/1000):Number(d.message?.date||0),canPost:d.isChannel&&!d.isGroup?!!(d.entity?.creator||d.entity?.adminRights?.postMessages):!d.entity?.left&&!d.entity?.kicked&&!d.entity?.deleted,name:d.name||d.title||name(d.entity),type:d.isChannel&&!d.isGroup?'channel':d.isGroup?'group':'user',restricted:!!d.entity?.noforwards,...normalizeDialogStatus(d)}}
  const getDialogSnapshot=boundedPeerLookup(async(id,inputSource)=>{
   const input=typeof inputSource==='function'?await inputSource():inputSource||map.get(id)?.inputEntity;
   if(!input||canonicalPeerId(input,utils.getPeerId,selfId)!==id)return null;
   const result=await client.invoke(new Api.messages.GetPeerDialogs({peers:[new Api.InputDialogPeer({peer:input})]}));
   const d=exactDialogWrapper(result,input,id,utils.getPeerId,selfId);
   return d?formatDialog(d):null;
  });
  const deletionDialog=id=>{const d=map.get(id),e=d?.entity;
   return d?{isSelf:String(id)===selfId,isChannel:!!d.isChannel,isGroup:!!d.isGroup,isBot:!!e?.bot,canModerate:!!(e?.creator||e?.adminRights?.deleteMessages)}:null;
  };
  const calls=createCallController({client,selfId:String(me.id),
   getDialog:id=>{const d=map.get(id),u=d?.entity;if(!d||!d.isUser||!u||u.bot||u.self||u.deleted||!u.id)return undefined;
    try{return {userId:String(u.id),inputUser:utils.getInputUser(d.inputEntity),name:d.name||name(u),allowed:String(u.id)!==String(me.id)}}catch{return undefined}},
   getIncomingName:id=>{const d=map.get(id);return d?.name||d?.entity&&name(d.entity)||''}});
  const settingsSync=createSettingsSync({selfId,
   upload:(bytes,caption)=>client.sendFile(new Api.InputPeerSelf(),{
    file:new File([bytes],SETTINGS_FILENAME,{type:'application/json'}),caption,forceDocument:true,mimeType:'application/json',
    formattingEntities:[],attributes:[new Api.DocumentAttributeFilename({fileName:SETTINGS_FILENAME})]}),
   search:({marker,limit,offsetId})=>client.getMessages(new Api.InputPeerSelf(),{search:marker,filter:new Api.InputMessagesFilterDocument(),limit,offsetId}),
   download:message=>client.downloadMedia(message)
  });
  // For browser Files above 10 MiB, feed Teleproto its native bounded sliced
  // InputFileBig, rather than loading the whole File into an ArrayBuffer.
  async function uploadAttachment(file,progress,signal){
   if(attachmentError([file],uploadLimit))throw Error('FILE_SIZE_INVALID');
   abortIfRequested(signal);
   if(file.size>BIG_FILE_BYTES){
    const fileId=helpers.generateRandomLong(true),dcId=client.session.dcId;
    const parts=await uploadParts(file,(filePart,fileTotalParts,bytes)=>
     client._files.run('upload',dcId,()=>new Api.upload.SaveBigFilePart({fileId,filePart,fileTotalParts,bytes:Buffer.from(bytes)}),signal),
     {maxBytes:uploadLimit,progress,signal});
    return new Api.InputFileBig({id:fileId,parts,name:file.name});
   }
   const callback=v=>{callback.isCanceled=!!signal?.aborted;progress(v);};
   const cancel=()=>{callback.isCanceled=true};signal?.addEventListener('abort',cancel,{once:true});
   try{const input=await client.uploadFile({file,onProgress:callback,workers:2});abortIfRequested(signal);return input;}
   finally{signal?.removeEventListener('abort',cancel);}
  }
  const uploadedDocument=(file,input)=>new Api.InputMediaUploadedDocument({
   file:input,forceFile:true,mimeType:file.type||'application/octet-stream',
   attributes:[new Api.DocumentAttributeFilename({fileName:file.name})]
  });
  function verifyAttachment(id,row){
   if(!Number.isSafeInteger(row?.id)||row.id<=0||!row.peerId||String(utils.getPeerId(row.peerId))!==String(id)||!row.media?.document)throw Error('ATTACHMENT_SEND_UNCONFIRMED');
   return normalize(row,map.get(id));
  }
  async function verifyForumReply(id,replyTo){
   if(!replyTo||!map.get(id)?.entity?.forum)return;
   const result=await client.getMessages(peer(id),{ids:[replyTo]});
   if(!Array.from(result||[]).some(m=>m?.id===replyTo&&m.className!=='MessageEmpty'&&canonicalPeerId(m.peerId,utils.getPeerId,selfId)===String(id)&&forumTopicId(m)===1))throw Error('FORUM_REPLY_NOT_SUPPORTED');
  }
  function attachmentReply(replyTo){return replyTo?new Api.InputReplyToMessage({replyToMsgId:replyTo}):undefined;}
  function sameSendPeer(id,row){return Number.isSafeInteger(row?.id)&&row.id>0&&row.peerId&&String(utils.getPeerId(row.peerId))===String(id);}
  async function readExactSend(id,mid){
   const rows=Array.from(await client.getMessages(peer(id),{ids:[mid]}));
   const row=rows.find(m=>m?.id===mid&&m.className==='Message'&&sameSendPeer(id,m));
   if(!row)throw Error('SEND_UNCONFIRMED');return row;
  }
  async function committedSend(id,target,request,commit,acknowledge,kind){
   commit();const result=await client.invoke(request);
   const ack=acknowledgedSendId(result,request.randomId);if(ack)acknowledge(ack);
   // Teleproto's response mapper handles UpdateMessageID but excludes
   // UpdateShortSentMessage. For either format, fetch the *exact* acknowledged
   // message ID when the response lacks the row; never guess from history.
   let row=client._getResponseMessage(request,result,target);
   if(!sameSendPeer(id,row)||ack&&row.id!==ack)row=ack?await readExactSend(id,ack):null;
   if(!sameSendPeer(id,row)||kind==='voice'&&!row.media?.document?.attributes?.some(a=>a.className==='DocumentAttributeAudio'&&a.voice))throw Error('SEND_UNCONFIRMED');
   return normalize(row,map.get(id));
  }

  const {clear:clearSponsors,...sponsored}=createSponsoredMessages({client,Api,peer,shouldLoad:shouldLoadSponsors});
  const videoParts=createVideoParts({client,Api,peer,allowed:id=>!!map.get(String(id))&&!map.get(String(id)).entity?.noforwards});
  const sponsoredAccount=createSponsoredAccountAdapter({client,Api,selfId:me.id});
  return {demo:false,account:name(me),uploadLimit,calls,...settingsSync,
   secretContext:()=>({accountId:Number(me.id),apiId,apiHash}),
   ...sponsored,...videoParts,...sponsoredAccount,
   setSponsoredSetting:async enabled=>{try{return await sponsoredAccount.setSponsoredSetting(enabled);}finally{clearSponsors();}},
   ...createForumAdapter({client,Api,peer,peerId:x=>utils.getPeerId(x),getDialog:id=>map.get(id),normalize,getDialogSnapshot}),
   ...createDiscoveryAdapter({client,Api,utils,map,formatDialog,normalize,name,selfId,loadSponsored:shouldLoadSponsors}),
   ...createReactionAdapter({client,Api,utils,getDialog:id=>map.get(id),peer,selfId,premium:!!me.premium}),
   ...createPollAdapter({client,Api,utils,getDialog:id=>map.get(id),peer,normalize,randomId:()=>helpers.generateRandomLong(true),buffer:bytes=>Buffer.from(bytes)}),
   ...createBatchAdapter({client,peer,getDialog:id=>map.get(id),normalize,peerId:x=>utils.getPeerId(x)}),
   // Read the exact Dialog.draft field before each write. A missing peer or
   // unsupported reply is not an empty draft and can never be overwritten.
   getDraft:async(id)=>{
    if(map.get(id)?.entity?.forum)throw Error('DRAFT_UNSUPPORTED');
    const input=peer(id),result=await client.invoke(new Api.messages.GetPeerDialogs({peers:[new Api.InputDialogPeer({peer:input})]}));
    const d=exactDialogWrapper(result,input,id,utils.getPeerId,selfId);
    if(!d)throw Error('DRAFT_READ_FAILED');
    const value=normalizeDraft(d.dialog.draft);
    if(value.replyTo){
     const rows=Array.from(await client.getMessages(input,{ids:[value.replyTo]}));
     const original=rows.find(m=>m?.className==='Message'&&m.id===value.replyTo&&canonicalPeerId(m.peerId,utils.getPeerId,selfId)===id);
     if(!original)throw Error('DRAFT_UNSUPPORTED');
     value.replyTarget=normalize(original,d);
    }
    return value;
   },
   saveCloudDraft:async(id,draft)=>{
    if(map.get(id)?.entity?.forum)throw Error('DRAFT_UNSUPPORTED');
    const input=peer(id);
    if(draft.replyTo){
     const rows=Array.from(await client.getMessages(input,{ids:[draft.replyTo]}));
     if(!rows.some(m=>m?.className==='Message'&&m.id===draft.replyTo&&canonicalPeerId(m.peerId,utils.getPeerId,selfId)===id))throw Error('DRAFT_UNSUPPORTED');
    }
    return await client.invoke(apiDraft(Api,input,draft))===true;
   },
   sessionSnapshot:()=>client.session.save(),disconnect:async()=>{try{await calls.destroy();}finally{await client.disconnect();}},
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
   exportChatInfo:id=>describeExportChat(map.get(id),me.id),
   exportChat:(id,options,signal,onProgress,labels,write)=>exportTelegramChat({client,me,dialog:map.get(id),options,signal,onProgress,labels,write}),
   saveChatExport:async(artifact,caption,signal,onProgress=()=>{})=>{
    abortIfRequested(signal);
    if(!(artifact?.blob instanceof Blob)||artifact.blob.size<=0||artifact.blob.size>Math.min(uploadLimit,MAX_BUFFER_ARCHIVE_BYTES)||
       !/^x32gram-chat-export-\d{4}-\d{2}-\d{2}(?:-partial)?\.(?:json|html|zip)$/.test(artifact.filename))throw Error('CHAT_EXPORT_INVALID');
    const file=new File([artifact.blob],artifact.filename,{type:artifact.blob.type}),progress=value=>{progress.isCanceled=!!signal?.aborted;onProgress(value);};
    const cancel=()=>{progress.isCanceled=true};signal?.addEventListener('abort',cancel,{once:true});
    try{
     const sent=await client.sendFile(new Api.InputPeerSelf(),{file,caption:String(caption||'x32gram chat export').slice(0,400),forceDocument:true,formattingEntities:[],progressCallback:progress,attributes:[new Api.DocumentAttributeFilename({fileName:artifact.filename})]});
     if(!sent?.id)throw Error('CHAT_EXPORT_UPLOAD_UNCONFIRMED');
     return {id:sent.id};
    }finally{signal?.removeEventListener('abort',cancel);}
   },
   savedDialog:async()=>{
    if(map.has(selfId))return formatDialog(map.get(selfId));
    return formatDialog({id:selfId,entity:me,inputEntity:new Api.InputPeerSelf(),name:name(me),isUser:true,unreadCount:0});
   },
   setMuted:async(id,muted)=>{
    const d=map.get(id);if(!d)throw Error('找不到聊天');
    const muteUntil=muted?FOREVER_MUTE_UNTIL:0;
    const result=await client.invoke(new Api.account.UpdateNotifySettings({peer:new Api.InputNotifyPeer({peer:peer(id)}),settings:new Api.InputPeerNotifySettings({muteUntil})}));
    if(!result)throw Error('MUTE_REJECTED');
    if(d.dialog?.notifySettings)d.dialog.notifySettings.muteUntil=muteUntil;
    return {muted};
   },
   setUnread:async(id,unread)=>{
    const d=map.get(id);if(!d)throw Error('找不到聊天');
    if(d.entity?.forum)throw Error('FORUM_READ_USE_TOPIC');
    if(!unread&&await client.markAsRead(peer(id))===false)throw Error('READ_REJECTED');
    const result=await client.invoke(new Api.messages.MarkDialogUnread({peer:d.inputDialog||new Api.InputDialogPeer({peer:peer(id)}),unread:unread||undefined}));
    if(!result)throw Error('UNREAD_REJECTED');
    if(d.dialog){d.dialog.unreadMark=unread;if(!unread){d.dialog.unreadCount=0;d.unreadCount=0;d.dialog.readInboxMaxId=Math.max(d.dialog.readInboxMaxId||0,d.dialog.topMessage||0);}}
    return unread?{unreadMark:true}:{unreadMark:false,unread:0};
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
   forwardMessage:async(id,m,targetId)=>{
    if(!canForwardMessage(m,{restricted:map.get(id)?.entity?.noforwards}))throw Error('CHAT_FORWARDS_RESTRICTED');
    const result=await client.forwardMessages(peer(targetId),{messages:[m.id],fromPeer:peer(id)});
    const messages=Array.from(result||[]).filter(x=>x?.id).map(x=>normalize(x,map.get(targetId)));if(!messages.length)throw Error('FORWARD_RESULT_UNCONFIRMED');return messages;
   },
   folders:async()=>{
    const result=await client.invoke(new Api.messages.GetDialogFilters());folderInputPeers.clear();
    return normalizeFolders(result.filters,p=>{const id=String(p.className==='InputPeerSelf'?selfId:utils.getPeerId(p));folderInputPeers.set(id,p);return id;});
   },
   folderPeers:async(folder,loaded)=>{
    const missing=missingFolderPeerIds(folder,loaded).filter(id=>folderInputPeers.has(id)),extra=[];let incomplete=false;
    for(let i=0;i<missing.length;i+=50){
     const peers=missing.slice(i,i+50).map(id=>new Api.InputDialogPeer({peer:folderInputPeers.get(id)}));
     // A peer's permissions remain authoritative; unavailable/missing dialogs
     // do not get fabricated into the folder.
     try{
      const result=await client.invoke(new Api.messages.GetPeerDialogs({peers}));
      const entities=new Map([...result.users,...result.chats].map(e=>[String(utils.getPeerId(e)),e]));
      for(const d of result.dialogs||[]){
       if(d.className!=='Dialog')continue;
       const id=String(utils.getPeerId(d.peer)),entity=entities.get(id),inputEntity=folderInputPeers.get(id);
       if(!entity||!inputEntity||entity.className==='UserEmpty'||entity.className==='ChatEmpty')continue;
       const message=(result.messages||[]).find(m=>m.id===d.topMessage&&m.peerId&&String(utils.getPeerId(m.peerId))===id);
       const isChannel=['Channel','ChannelForbidden'].includes(entity.className);
       extra.push(formatDialog({id,entity,inputEntity,dialog:d,pinned:!!d.pinned,unreadCount:d.unreadCount,message,isUser:entity.className==='User',isChannel,isGroup:entity.className==='Chat'||entity.className==='ChatForbidden'||isChannel&&!!entity.megagroup}));
      }
     }catch{incomplete=true;} // don't advertise complete when an explicit lookup fails
    }
    extra.incomplete=incomplete;return extra;
   },
   scanDialogs:()=>scanDialogBatches(async function*(folder){
    // Teleproto's RequestIter advances its MTProto offset and deduplicates.
    // Pace its sequential GetDialogs requests; do not restart the prefix.
    const iterator=client.iterDialogs({folder,ignoreMigrated:true});iterator.waitTime=0.35;
    for await(const d of iterator)yield formatDialog(d);
   }),
   dialogs:async(limit,folder=0)=>Array.from(await client.getDialogs({limit,folder,ignoreMigrated:true})).map(formatDialog),
   messages:async(id,before=0)=>Array.from(await client.getMessages(peer(id),{limit:30,...(before?{offsetId:before}:{})})).filter(m=>m?.id).map(m=>normalize(m,map.get(id))).sort((a,b)=>a.id-b.id),
   searchMessages:(id,query,before=0)=>searchTelegramChat({client,inputPeer:peer(id),id,peerId:p=>utils.getPeerId(p),normalize:m=>normalize(m,map.get(id)),query,before}),
   pinnedMessages:async id=>{
    const d=map.get(id),input=peer(id);
    const rows=Array.from(await client.getMessages(input,{filter:new Api.InputMessagesFilterPinned(),limit:51}));
    return pinnedPage(rows.filter(m=>m?.className==='Message'&&m.peerId&&String(utils.getPeerId(m.peerId))===String(id)).map(m=>normalize(m,d)));
   },
   setMessagePinned:async(id,message,pinned,scope)=>{
    const d=map.get(id),chat={canPinMessages:pinPermission(d),isSelf:String(id)===selfId,type:d?.isUser?'user':d?.isGroup?'group':'channel'};
    if(!validPinId(message?.id)||!pinScopes(message,chat).includes(scope))throw Error('PIN_NOT_ALLOWED');
    const input=peer(id);
    const get=async()=>Array.from(await client.getMessages(input,{ids:[message.id]})).find(m=>m?.className==='Message'&&m.id===message.id&&m.peerId&&String(utils.getPeerId(m.peerId))===String(id));
    const fresh=await get();if(!fresh)throw Error('PIN_NOT_FOUND');
    await client.invoke(new Api.messages.UpdatePinnedMessage({peer:input,id:message.id,...pinRequestOptions(scope,pinned,chat)}));
    const result=await get();if(!result||!!result.pinned!==pinned)throw Error('PIN_UNCONFIRMED');
    return {id:result.id,pinned:!!result.pinned};
   },
   replyContext:async(id,mid)=>{
    if(!Number.isInteger(mid)||mid<1||mid>=2147483647)throw Error('MESSAGE_ID_INVALID');
    const samePeer=m=>{try{return m?.className!=='MessageEmpty'&&m?.peerId&&String(utils.getPeerId(m.peerId))===String(id)}catch{return false}};
    const d=map.get(id),target=Array.from(await client.getMessages(peer(id),{ids:[mid]})).find(m=>m?.id===mid&&samePeer(m));
    if(!target)throw Error('MESSAGE_NOT_AVAILABLE');
    const rows=Array.from(await client.getMessages(peer(id),{offsetId:mid+1,limit:30})).filter(m=>m?.id&&samePeer(m)).map(m=>normalize(m,d));
    const window=boundedReplyContext(rows,mid);if(!window)throw Error('MESSAGE_NOT_AVAILABLE');return window;
   },
   markRead:async(id,mid)=>{
    if(!Number.isInteger(mid)||mid<=0)throw Error('READ_TARGET_INVALID');
    if(map.get(id)?.entity?.forum)throw Error('FORUM_READ_USE_TOPIC');
    if(await client.markAsRead(peer(id),mid)===false)return false;
    // Fetch the authoritative unread count when possible; never assume that
    // focusing an older message acknowledges the entire unread backlog.
    return {dialog:await getDialogSnapshot(id)};
   },
   reconcileMessages:async(id,ids)=>{
    const d=map.get(id),requested=[...new Set(ids)].filter(m=>Number.isInteger(m)&&m>0).slice(-MAX_RECONCILE_MESSAGES);
    if(!d||!requested.length)return {updated:[],deleted:[]};
    // The high-level iterator converts MessageEmpty to undefined, losing the
    // ID. Use bounded raw calls so only explicit empties are treated as deleted.
    const input=peer(id),updated=[],deleted=[];
    for(let i=0;i<requested.length;i+=100){
     const batch=requested.slice(i,i+100),inputIds=batch.map(id=>new Api.InputMessageID({id}));
     const result=await client.invoke(d.isChannel?new Api.channels.GetMessages({channel:utils.getInputChannel(input),id:inputIds}):new Api.messages.GetMessages({id:inputIds}));
     const checked=checkedReadback(result.messages,batch,id,utils.getPeerId,selfId);
     const entities=new Map([...(result.users||[]),...(result.chats||[])].map(e=>[utils.getPeerId(e),e]));
     for(const m of checked.updated){m._finishInit?.(client,entities,input);m._entities=entities;updated.push(normalize(m,d));}
     deleted.push(...checked.deleted);
    }
    return {updated,deleted};
   },
   sendAttachment:async(id,file,text,replyTo,progress,signal,commit,{entities=[]}={})=>{
    await verifyForumReply(id,replyTo);
    const target=peer(id),input=await uploadAttachment(file,progress,signal);
    const request=new Api.messages.SendMedia({peer:target,media:uploadedDocument(file,input),
     message:text,entities:buildTelegramEntities(Api,text,entities),replyTo:attachmentReply(replyTo),randomId:helpers.generateRandomLong(true)});
    abortIfRequested(signal);commit();
    const result=await client.invoke(request);
    return verifyAttachment(id,client._getResponseMessage(request,result,target));
   },
   sendAttachmentGroup:async(id,files,text,replyTo,progress,signal,commit,{entities=[]}={})=>{
    await verifyForumReply(id,replyTo);
    if(attachmentError(files,uploadLimit)||files.length<2)throw Error('FILE_GROUP_INVALID');
    const target=peer(id),size=files.reduce((n,f)=>n+f.size,0),multiMedia=[];
    let completed=0;
    // Each UploadMedia converts a temporary file into a server-side document.
    // It does not send a chat message. Only SendMultiMedia commits the album.
    for(const [i,file] of files.entries()){
     const upload=await uploadAttachment(file,v=>progress((completed+v*file.size)/size),signal);
     abortIfRequested(signal);
     const media=await client.invoke(new Api.messages.UploadMedia({peer:target,media:uploadedDocument(file,upload)}));
     abortIfRequested(signal);
     if(media?.className!=='MessageMediaDocument'||media.document?.className!=='Document')throw Error('FILE_GROUP_MEDIA_INVALID');
     multiMedia.push(new Api.InputSingleMedia({
      media:new Api.InputMediaDocument({id:utils.getInputDocument(media.document)}),
      randomId:helpers.generateRandomLong(true),message:i===0?text:'',entities:i===0?buildTelegramEntities(Api,text,entities):[]
     }));
     completed+=file.size;progress(completed/size);
    }
    const request=new Api.messages.SendMultiMedia({peer:target,multiMedia,replyTo:attachmentReply(replyTo)});
    abortIfRequested(signal);commit();
    const result=await client.invoke(request),rows=client._getResponseMessage(multiMedia.map(m=>m.randomId),result,target);
    if(!Array.isArray(rows)||rows.length!==files.length)throw Error('FILE_GROUP_UNCONFIRMED');
    return rows.map(row=>verifyAttachment(id,row));
   },
   newSendId:()=>helpers.generateRandomLong(true),
   readConfirmedSend:async(id,mid)=>normalize(await readExactSend(id,mid),map.get(id)),
   sendTextReliable:async(id,text,replyTo,randomId,commit,acknowledge,formatOptions={})=>{
    await verifyForumReply(id,replyTo);
    const target=peer(id);
    // The composer entity support is merged separately. Build entity objects
    // from its validated descriptors here; never reparse text as Markdown.
    const request=new Api.messages.SendMessage({peer:target,message:text,entities:buildTelegramEntities(Api,text,formatOptions.entities||[]),replyTo:attachmentReply(replyTo),randomId});
    return committedSend(id,target,request,commit,acknowledge,'text');
   },
   send:async(id,text,file,replyTo,progress,signal,{entities=[]}={})=>{
    await verifyForumReply(id,replyTo);
    if(!file)return normalize(await client.sendMessage(peer(id),{message:text,replyTo,formattingEntities:buildTelegramEntities(Api,text,entities)}),map.get(id));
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
     formattingEntities:buildTelegramEntities(Api,text,entities),progressCallback:onProgress,attributes:[new Api.DocumentAttributeFilename({fileName:file.name})]}),map.get(id));
   },
   sendVoice:async(id,prepared,replyTo,progress,signal,randomId=helpers.generateRandomLong(true),commit=()=>{},acknowledge=()=>{})=>{
    await verifyForumReply(id,replyTo);
    abortIfRequested(signal);
    if(!prepared?.blob?.size||prepared.blob.size>Math.min(uploadLimit,16*1024*1024)||prepared.blob.type!=='audio/ogg'||!Number.isInteger(prepared.duration)||prepared.duration<1||prepared.duration>602)throw Error('VOICE_FILE_INVALID');
    const target=peer(id),file=new File([prepared.blob],'voice.ogg',{type:'audio/ogg'});
    const input=await uploadAttachment(file,progress,signal);
    const request=new Api.messages.SendMedia({peer:target,media:new Api.InputMediaUploadedDocument({file:input,mimeType:'audio/ogg',forceFile:false,attributes:[new Api.DocumentAttributeAudio({duration:prepared.duration,voice:true})]}),message:'',replyTo:attachmentReply(replyTo),randomId});
    abortIfRequested(signal);
    return committedSend(id,target,request,commit,acknowledge,'voice');
   },
   edit:async(id,mid,text,{keepSpoiler=false,expectedText,expectedEntities,entities}={})=>{
    const input=peer(id),original=Array.from(await client.getMessages(input,{ids:[mid]})).find(m=>m?.className==='Message'&&m.id===mid&&m.peerId&&String(utils.getPeerId(m.peerId))===String(id));
    if(!original?.out||original.richMessage)throw Error('MESSAGE_EDIT_NOT_ALLOWED');
    const formattingEntities=buildTelegramEntities(Api,text,deriveEditedEntities({originalText:original.message,originalEntities:original.entities||[],newText:text,keepSpoiler,expectedText,expectedEntities,entities}));
    return normalize(await client.editMessage(input,{message:mid,text,formattingEntities}),map.get(id));
   },
   deleteOptions:(id,m)=>{const d=deletionDialog(id);return d?deletionScopes(m,d):[];},
   remove:async(id,message,scope)=>{
    const dialog=deletionDialog(id);if(!dialog||!deletionScopes(message,dialog).includes(scope))throw Error('MESSAGE_DELETE_NOT_ALLOWED');
    const target=peer(id);
    const getMessage=async mid=>{
     const rows=Array.from(await client.getMessages(target,{ids:[mid]}));
     for(const row of rows){if(!row||row.className==='MessageEmpty')continue;
      if(row.id!==mid||!row.peerId||String(utils.getPeerId(row.peerId))!==String(id))throw Error('MESSAGE_DELETE_WRONG_PEER');
      return normalize(row,map.get(id));
     }return null;
    };
    return verifiedDelete({dialog,message,scope,getMessage,remove:(mid,revoke)=>client.deleteMessages(target,[mid],{revoke})});
   },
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
   subscribe:(onMessage,onDialogPatch,onTyping,onDeleted,{onEdit,onPinned,onPoll,onReaction,onReconcile,onDraft}={})=>{
    let active=true,disconnected=false;
    const isFresh=newMessageDeduper();
    const forumRefresh=new Map(),forumVersions=new Map();let forumTimer=null,forumVersion=0;
    async function refreshForumCounts(){
     forumTimer=null;
     const ids=[...forumRefresh].slice(0,32);forumRefresh.clear();
     for(const [id,version] of ids){
      if(!active)return;
      let row;try{row=await getDialogSnapshot(id)}catch{}
      if(!active)return;
      if(row?.forum&&forumVersions.get(id)===version){onDialogPatch?.(id,{forumUnreadUnknown:false,unread:row.unread,unreadMentions:row.unreadMentions,unreadReactions:row.unreadReactions});forumVersions.delete(id);}
     }
    }
    function requestForumCount(id){
     if(!id||!map.get(id)?.entity?.forum)return;
     map.get(id).forumUnreadUnknown=true;
     onDialogPatch?.(id,{forumUnreadUnknown:true});
     if(forumRefresh.size<32||forumRefresh.has(id)){const version=++forumVersion;forumRefresh.set(id,version);forumVersions.set(id,version);while(forumVersions.size>64)forumVersions.delete(forumVersions.keys().next().value);}
     if(!forumTimer)forumTimer=setTimeout(refreshForumCounts,650);
    }
    const event=new NewMessage({}),editEvent=new EditedMessage({});
    const fn=async e=>{
     const id=stringId(e.chatId),m=e.message;
     if(!id||!m?.id||canonicalPeerId(m.peerId,utils.getPeerId,selfId)!==id)return;
     let d=map.get(id),freshSnapshot=null;
     if(!d?.dialog){
      freshSnapshot=await getDialogSnapshot(id,()=>d?.inputEntity||e.inputChat||e.getInputChat());
      if(!active)return;
      d=map.get(id);
      if(!freshSnapshot||!d){onReconcile?.('dialogs');return;}
     }
     if(!active||!isFresh(id,m.id))return;
     const normalized=normalize(m,d);
     // Keep the adapter's known dialog top current independently of the UI.
     // When server lookup already included this message, do not recount it.
     const oldTop=d.dialog?.topMessage||d.message?.id||0;
     if(m.id>oldTop){
      d.message=m;
      if(d.dialog){d.dialog.topMessage=m.id;
       if(!m.out&&!d.entity?.forum&&m.id>(d.dialog.readInboxMaxId||0))d.dialog.unreadCount=(d.dialog.unreadCount||0)+1;}
     }
     onMessage?.(id,normalized,{dialog:freshSnapshot||formatDialog(d),authoritative:!!freshSnapshot});
     if(!m.out&&d.entity?.forum)requestForumCount(id);
    };
    const onEdited=e=>{
     const id=stringId(e.chatId),d=map.get(id),m=e.message;
     if(!active||!d||!m?.id||canonicalPeerId(m.peerId,utils.getPeerId,selfId)!==id)return;
     if(d.message?.id===m.id)d.message=m;
     onEdit?.(id,normalize(m,d));
    };
    const raw=new Raw({types:[Api.UpdateDeleteMessages,Api.UpdateDeleteChannelMessages,Api.UpdateReadHistoryOutbox,Api.UpdateReadChannelOutbox,Api.UpdateReadHistoryInbox,Api.UpdateReadChannelInbox,Api.UpdateReadChannelDiscussionInbox,Api.UpdateReadChannelDiscussionOutbox,Api.UpdateDialogUnreadMark,Api.UpdateDialogPinned,Api.UpdateNotifySettings,Api.UpdateUserTyping,Api.UpdateChatUserTyping,Api.UpdateChannelUserTyping,Api.UpdatePinnedDialogs,Api.UpdateFolderPeers,Api.UpdateDialogFilter,Api.UpdateDialogFilters,Api.UpdateDialogFilterOrder,Api.UpdatePinnedMessages,Api.UpdatePinnedChannelMessages,Api.UpdateDraftMessage,Api.UpdateMessagePoll,Api.UpdateMessageReactions]});
    const onRaw=u=>{
      if(!active)return;
      if(u.className==='UpdateDraftMessage'){
       // Forum topic and cross-peer drafts are not supported by this UI.
       if(u.topMsgId||u.savedPeerId)return;
       const id=canonicalPeerId(u.peer,utils.getPeerId,selfId);
       if(id&&map.has(id))onDraft?.(id);
       return;
      }
      if(u.className==='UpdateMessageReactions'){
       const id=canonicalPeerId(u.peer,utils.getPeerId,selfId);
       if(id&&!u.savedPeerId&&Number.isSafeInteger(u.msgId)&&u.msgId>0)onReaction?.(id,u.msgId,normalizeReactions(u.reactions));
       return;
      }
      if(u.className==='UpdateMessagePoll'){
       const id=u.peer?canonicalPeerId(u.peer,utils.getPeerId,selfId):null;
       if(!u.peer||id)onPoll?.(id,u.msgId,String(u.pollId));return;
      }
      if(u.className==='UpdateDeleteMessages'||u.className==='UpdateDeleteChannelMessages'){
       const channelId=u.className==='UpdateDeleteChannelMessages'?stringId(utils.getPeerId(new Api.PeerChannel({channelId:u.channelId}))):null;
       if(channelId!=='')onDeleted?.({channelId,ids:validDeletedIds(u.messages)});if(channelId)requestForumCount(channelId);return;
      }
      if(['UpdateDialogFilter','UpdateDialogFilters','UpdateDialogFilterOrder'].includes(u.className)){onReconcile?.('folders');return;}
      if(u.className==='UpdateFolderPeers'){
       for(const f of (u.folderPeers||[]).slice(0,100)){
        const id=canonicalPeerId(f.peer,utils.getPeerId,selfId),d=map.get(id);
        if(!d||![0,1].includes(f.folderId))continue;
        d.archived=f.folderId===1;if(d.dialog)d.dialog.folderId=f.folderId||undefined;
        onDialogPatch?.(id,{archived:d.archived});
       }
       onReconcile?.('dialogs');return;
      }
      if(u.className==='UpdatePinnedDialogs'){onReconcile?.('dialogs');return;}
      if(u.className==='UpdatePinnedMessages'||u.className==='UpdatePinnedChannelMessages'){
       const rawPeer=u.channelId?new Api.PeerChannel({channelId:u.channelId}):u.peer;
       const id=canonicalPeerId(rawPeer,utils.getPeerId,selfId);
       if(id)onPinned?.(id,validDeletedIds(u.messages),!!u.pinned);
       return;
      }
      const typing=typingUpdate(u,selfId);
      if(typing){try{const peer=typing.type==='user'?new Api.PeerUser({userId:typing.userId}):typing.type==='chat'?new Api.PeerChat({chatId:typing.chatId}):new Api.PeerChannel({channelId:typing.channelId});const id=stringId(utils.getPeerId(peer));if(map.has(id))onTyping?.(id);}catch{}return;}
      // Topic reads change a forum's aggregate unread count. A topic-local
      // max ID or count is not the parent dialog watermark.
      if(['UpdateReadChannelDiscussionInbox','UpdateReadChannelDiscussionOutbox','UpdateReadChannelInbox'].includes(u.className)&&u.channelId){
       const id=canonicalPeerId(new Api.PeerChannel({channelId:u.channelId}),utils.getPeerId,selfId);
       if(map.get(id)?.entity?.forum){requestForumCount(id);return;}
      }
      const patch=dialogUpdatePatch(u);if(!patch)return;
      try{
       const rawPeer=u.channelId?new Api.PeerChannel({channelId:u.channelId}):u.peer?.peer||u.peer;
       const id=canonicalPeerId(rawPeer,utils.getPeerId,selfId),dialog=map.get(id);
       if(!dialog){onReconcile?.('dialogs');return;}
       if(dialog.dialog&&Object.hasOwn(patch,'readOutboxMaxId'))applyDialogPatch(dialog.dialog,{readOutboxMaxId:patch.readOutboxMaxId});
       if(dialog.dialog&&Object.hasOwn(patch,'readInboxMaxId')){
        if(applyDialogPatch(dialog.dialog,{readInboxMaxId:patch.readInboxMaxId})||dialog.dialog.readInboxMaxId===patch.readInboxMaxId){
         if(Number.isInteger(patch.unread))dialog.dialog.unreadCount=patch.unread;
        }
       }
       if(dialog.dialog&&u.className==='UpdateNotifySettings')dialog.dialog.notifySettings=u.notifySettings;
       if(dialog.dialog&&Object.hasOwn(patch,'unreadMark'))dialog.dialog.unreadMark=patch.unreadMark;
       if(Object.hasOwn(patch,'pinned')){dialog.pinned=patch.pinned;if(dialog.dialog)dialog.dialog.pinned=patch.pinned;}
       onDialogPatch?.(id,patch);
       if(u.className==='UpdateDialogPinned')onReconcile?.('dialogs');
      }catch{}
    };
    client.addEventHandler(fn,event);client.addEventHandler(onEdited,editEvent);client.addEventHandler(onRaw,raw);
    // Teleproto's update manager emits a gap when some edits or deletes cannot
    // be recovered. Reconnection also triggers a bounded no-focus reconciliation.
    const stopConnection=client.updates.on('connectionState',u=>{
     if(u.state!==1)disconnected=true;
     else if(disconnected){disconnected=false;onReconcile?.('all');}
    },{independent:true});
    const stopGap=client.updates.on('gap',()=>onReconcile?.('all'),{independent:true});
    return ()=>{active=false;clearTimeout(forumTimer);forumRefresh.clear();forumVersions.clear();client.removeEventHandler(fn,event);client.removeEventHandler(onEdited,editEvent);client.removeEventHandler(onRaw,raw);stopConnection();stopGap();};
   },
   logout:async()=>{try{await calls.destroy();await client.invoke(new Api.auth.LogOut());}finally{await client.disconnect();}}
  };
}
