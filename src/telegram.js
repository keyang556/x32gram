import { TelegramClient, Api } from 'teleproto';
import { MemorySession } from 'teleproto/sessions';
import { NewMessage } from 'teleproto/events';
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
  const watermark=dialog?.dialog?.readOutboxMaxId;const read=typeof watermark==='number'&&m.id<=watermark?true:undefined;
  return {id:m.id,silent:!!m.silent,sender:m.out?'我':m.postAuthor|| (m.sender?name(m.sender):'未知傳送者'),forwardedFrom:forward,read,serviceAction:!m.message&&m.action?m.action.className:null,text:m.message|| (m.action?'服務訊息：'+m.action.className:''),date:typeof m.date==='number'?m.date:Math.floor(new Date(m.date).getTime()/1000),out:!!m.out,replyTo:m.replyTo?.replyToMsgId||null,edited:!!m.editDate,file,restricted,raw:m};
}
export async function connectTelegram(credentials,ask,onAuthError) {
  const {apiId,apiHash,phone,langCode='en'}=credentials;
  const client=new TelegramClient(new MemorySession(),apiId,apiHash,{connectionRetries:2,requestRetries:2,autoReconnect:true,deviceModel:'x32gram Web (experimental)',appVersion:'0.1.0',langCode,systemLangCode:langCode});
  // No persistent login state, telemetry, or app-side server.
  try {
    await client.start({phoneNumber:()=>phone,phoneCode:(_viaApp,info)=>ask('Telegram 登入驗證碼（由 Telegram 傳送）','text'),password:()=>ask('Telegram 兩步驟驗證密碼','password'),emailAddress:()=>ask('Telegram 要求的登入電子郵件','email'),emailVerification:()=>ask('電子郵件驗證碼','text'),onError:e=>{onAuthError(e);return true}});
  } catch(e) {await client.disconnect().catch(()=>{});throw e;}
  const me=await client.getMe();
  const map=new Map();
  const peer=id=>{const d=map.get(id);if(!d)throw Error('找不到聊天');return d.inputEntity};
  function formatDialog(d){const id=stringId(d.id);map.set(id,d);return {id,name:d.name||d.title||name(d.entity),unread:d.unreadCount||0,type:d.isChannel&&!d.isGroup?'channel':d.isGroup?'group':'user',restricted:!!d.entity?.noforwards,muted:Number(d.dialog?.notifySettings?.muteUntil||0)>Date.now()/1000}}
  return {demo:false,account:name(me),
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
   dialogs:async(limit)=>Array.from(await client.getDialogs({limit})).map(formatDialog),
   messages:async(id,before=0)=>Array.from(await client.getMessages(peer(id),{limit:30,...(before?{offsetId:before}:{})})).filter(m=>m?.id).map(m=>normalize(m,map.get(id))).sort((a,b)=>a.id-b.id),
   markRead:async(id,mid)=>client.markAsRead(peer(id),mid),
   send:async(id,text,file,replyTo,progress)=>normalize(await (file?client.sendFile(peer(id),{file,caption:text,replyTo,forceDocument:true,formattingEntities:[],progressCallback:progress}):client.sendMessage(peer(id),{message:text,replyTo,formattingEntities:[]})),map.get(id)),
   edit:async(id,mid,text)=>normalize(await client.editMessage(peer(id),{message:mid,text,formattingEntities:[]}),map.get(id)),
   remove:async(id,mid)=>client.deleteMessages(peer(id),[mid],{revoke:false}),
   download:async(m,progress)=>{if(m.restricted)throw Error('此訊息限制儲存');const bytes=await client.downloadMedia(m.raw,{progressCallback:(done,total)=>progress(Number(done)/Number(total||1))});if(!bytes||typeof bytes==='string')throw Error('無法取得附件');return new Blob([bytes]);},
   sponsors:async(id)=>{const res=await client.invoke(new Api.messages.GetSponsoredMessages({peer:peer(id)}));return res.messages||[];},
   viewSponsor:async(ad)=>client.invoke(new Api.messages.ViewSponsoredMessage({randomId:ad.randomId})),
   clickSponsor:async(ad)=>client.invoke(new Api.messages.ClickSponsoredMessage({randomId:ad.randomId})),
   subscribe:onMessage=>{const event=new NewMessage({});const fn=e=>{const id=stringId(e.chatId);if(map.has(id))onMessage(id,normalize(e.message,map.get(id)));};client.addEventHandler(fn,event);return ()=>client.removeEventHandler(fn,event);},
   logout:async()=>{try{await client.invoke(new Api.auth.LogOut());}finally{await client.disconnect();}}
  };
}
