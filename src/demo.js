import {normalizeRichMessage,richMessageText} from './rich-message.mjs';
import {pinnedPage,pinScopes} from './message-pin.mjs';
import {searchRequest,searchPage} from './chat-search.mjs';
import {deletionScopes} from './message-delete.mjs';
import {buildChatExport,EXPORT_LIMITS} from './chat-export.mjs';
import {createSettingsSync,SETTINGS_FILENAME} from './settings-sync.mjs';
import {scanDialogBatches} from './chat-folders.mjs';
import {accountUploadBytes,writeDownload} from './file-transfers.mjs';
export function demoAdapter() {
 const dialogs=[{id:'1',name:'測試群組',unread:2,readInboxMaxId:33,type:'group',pinned:true,muted:true,unreadMentions:1},{id:'2',isSelf:true,name:'我的收藏',unread:0,type:'user'},{id:'3',name:'測試好友',isContact:true,unread:0,type:'user',verified:true,premium:true,latest:{id:200,out:true},readOutboxMaxId:200},{id:'4',name:'測試封存聊天室',unread:0,type:'group',archived:true,scam:true},{id:'5',name:'測試聯絡人',isContact:true,unread:0,type:'user'},{id:'6',name:'測試陌生人',isContact:false,unread:1,readInboxMaxId:0,type:'user'}];
 const now=Math.floor(Date.now()/1000);
 const histories={'1':Array.from({length:36},(_,i)=>({id:i+1,sender:i%3===0?'我':i%2?'小美':'小明',links:i===30?[{label:'Telegram',url:'https://telegram.org/',host:'telegram.org'}]:[],text:i===31?'請看附件，這是測試檔案。':i===32?'回覆測試檔案':`這是第 ${i+1} 則測試訊息`,date:now-(36-i)*60,out:i%3===0,replyTo:i===32?32:i===34?5:null,file:i===31?{name:'report.txt',size:22,kind:'文件'}:null})), '2':[{id:101,sender:'我',text:'自己的筆記',date:now,out:true}],'3':[{id:200,sender:'我',text:'你好！',date:now,out:true,read:true}],'4':[{id:301,sender:'小美',text:'你好！',date:now,out:false}],'5':[{id:401,sender:'測試聯絡人',text:'你好！',date:now,out:false}],'6':[{id:501,sender:'測試陌生人',text:'你好！',date:now,out:false}]};
 const richExample=normalizeRichMessage({className:'RichMessage',blocks:[
 ...[1,2,3,4,5,6].map(level=>({className:'PageBlockHeading'+level,text:{className:'TextPlain',text:'Rich heading '+level}})),
 {className:'PageBlockParagraph',text:{className:'TextPlain',text:'<script>Not HTML</script>'}},
 {className:'PageBlockList',items:[{className:'PageListItemText',text:{className:'TextPlain',text:'List item'}}]},
 {className:'PageBlockBlockquote',text:{className:'TextPlain',text:'Quote'}},
 {className:'PageBlockPhoto',caption:{text:{className:'TextPlain',text:'Photo caption'}}}
 ]});
 histories['5'][0].rich=richExample;histories['5'][0].text=richMessageText(richExample);
 for(const dialog of dialogs){dialog.channelBacked=dialog.type==='channel';dialog.canPinMessages=true;}
 histories['1'][4].pinned=true;histories['1'][34].pinned=true;
 const list=id=>histories[id] ||= [];
 const lastIds=new Map(Object.entries(histories).map(([id,rows])=>[id,Math.max(0,...rows.map(m=>m.id))]));
 const nextId=id=>{const next=(lastIds.get(id)||0)+1;lastIds.set(id,next);return next;};
 const exportInfo=id=>{const d=dialogs.find(x=>x.id===id);return d?{id:d.id,bareId:d.id,name:d.name,isSelf:!!d.isSelf,public:false,restricted:!!d.restricted,exportType:d.isSelf?'saved_messages':d.type==='group'?'private_group':'personal_chat'}:null;};
 const exportChat=(id,options,signal,onProgress,labels)=>{
  const chat=exportInfo(id);if(!chat)throw Error('CHAT_EXPORT_RESTRICTED');
  return buildChatExport({chat,options,signal,onProgress,labels,source:{
   async *messages(){for(const m of [...list(id)].reverse()){
    const blob=m.file?.blob||(m.file?.name==='report.txt'?new Blob(['OpenChat demo file\n']):null);
    const media=m.file?{kind:'file',filename:m.file.name,size:blob?.size||m.file.size,downloadable:!!blob,blob}:null;
    yield {...m,media};
   }},
   async download(media){if(!media.blob)throw Error('CHAT_EXPORT_MEDIA_UNAVAILABLE');return new Uint8Array(await media.blob.arrayBuffer());}
  }});
 };
 const saveChatExport=async(artifact,caption,signal,onProgress=()=>{})=>{
  if(signal?.aborted||!artifact?.blob?.size||artifact.blob.size>EXPORT_LIMITS.archiveBytes)throw Error('CHAT_EXPORT_INVALID');
  const target=list('2'),message={id:nextId('2'),sender:'我',text:caption,date:Math.floor(Date.now()/1000),out:true,file:{name:artifact.filename,size:artifact.blob.size,kind:'文件',blob:artifact.blob}};
  target.push(message);dialogs.find(d=>d.isSelf).latest={id:message.id,out:true};onProgress(1);return {id:message.id};
 };

 // The demo keeps synthetic backups only in its own Saved Messages history.
 const settingsSync=createSettingsSync({selfId:'2',
  upload:async(bytes,caption)=>{
   const target=list('2'),blob=new Blob([bytes],{type:'application/json'});
   const message={id:nextId('2'),sender:'我',text:caption,date:Math.floor(Date.now()/1000),out:true,file:{name:SETTINGS_FILENAME,size:blob.size,kind:'文件',blob}};
   target.push(message);dialogs.find(d=>d.isSelf).latest={id:message.id,out:true};return message;
  },
  search:async({marker,limit})=>list('2').filter(m=>m.text?.includes(marker)&&m.file).slice(-limit).map(m=>({
   id:m.id,date:m.date,out:m.out,peerId:{className:'PeerUser',userId:'2'},fwdFrom:m.forwardedFrom,message:m.text,noforwards:m.restricted,
   media:{className:'MessageMediaDocument',document:{className:'Document',size:m.file.size,mimeType:m.file.blob?.type||'application/octet-stream',attributes:[{className:'DocumentAttributeFilename',fileName:m.file.name}]}}
  })),
  download:async m=>list('2').find(x=>x.id===m.id)?.file?.blob?.arrayBuffer()
 });
 return {demo:true,pinnedMessages:async id=>pinnedPage(list(id)),setMessagePinned:async(id,message,pinned,scope)=>{const d=dialogs.find(x=>x.id===id),m=list(id).find(m=>m.id===message.id);if(!m||!pinScopes(m,d).includes(scope))throw Error('PIN_NOT_ALLOWED');m.pinned=pinned;return {id:m.id,pinned:m.pinned}},searchMessages:async(id,query,before=0)=>{
  const request=searchRequest(query,before),needle=request.q.toLocaleLowerCase();
  const matches=list(id).filter(m=>(!before||m.id<before)&&[m.text,m.file?.name].some(v=>v?.toLocaleLowerCase().includes(needle))).sort((a,b)=>b.id-a.id).slice(0,request.limit);
  return searchPage(matches,{before});
 },exportChatInfo:exportInfo,exportChat,saveChatExport,...settingsSync,setMuted:async(id,muted)=>{dialogs.find(d=>d.id===id).muted=muted;return {muted}},setUnread:async(id,unread)=>{const d=dialogs.find(d=>d.id===id);d.unreadMark=unread;if(!unread)d.unread=0;return unread?{unreadMark:true}:{unreadMark:false,unread:0}},replyContext:async(id,mid)=>{const messages=list(id);if(!messages.some(m=>m.id===mid))throw Error('MESSAGE_NOT_AVAILABLE');return messages.filter(m=>m.id<=mid).slice(-30)},scanDialogs:()=>scanDialogBatches(async function*(folder){for(const d of dialogs.filter(x=>!!x.archived===(folder===1)))yield {...d}}),uploadLimit:accountUploadBytes(),account:'離線示範（無網路）',setPinned:async(id,pinned)=>{dialogs.find(d=>d.id===id).pinned=pinned},setArchived:async(id,archived)=>{dialogs.find(d=>d.id===id).archived=archived},savedDialog:async()=>({...dialogs.find(d=>d.isSelf)}),folders:async()=>[{id:'2',title:'Personal',contacts:true,nonContacts:true,include:['2'],exclude:[],pinned:['2']},{id:'3',title:'Groups',groups:true,excludeArchived:true,include:[],exclude:[],pinned:['1']}],
 forwardMessage:async(id,m,targetId)=>{const original=list(id).find(x=>x.id===m.id);if(!original||original.restricted||m.restricted||original.serviceAction)throw Error('Restricted message');const next={...original,id:nextId(targetId),replyTo:null,out:true,sender:'我',forwardedFrom:original.sender};list(targetId).push(next);dialogs.find(d=>d.id===targetId).latest={id:next.id,out:true};return [next];},
 forwardToSaved:async(id,mid)=>{const m=list(id).find(x=>x.id===mid);if(!m||m.restricted)throw Error('Restricted message');list('2').push({...m,id:nextId('2'),replyTo:null,out:true,forwardedFrom:m.sender});},dialogs:async(_limit,folder=0)=>dialogs.filter(x=>!!x.archived===(folder===1)).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)).map(x=>({...x})),messages:async(id,before=0)=>list(id).filter(m=>!before||m.id<before).slice(-20),markRead:async(id)=>{dialogs.find(d=>d.id===id).unread=0},send:async(id,text,file,replyTo,progress)=>{if(file)progress(1);const m={id:nextId(id),sender:'我',text,date:Math.floor(Date.now()/1000),out:true,replyTo,file:file?{name:file.name,size:file.size,kind:'文件',blob:file}:null};list(id).push(m);dialogs.find(d=>d.id===id).latest={id:m.id,out:true};return m},sendVoice:async(id,prepared,replyTo,progress)=>{progress(1);const m={id:nextId(id),sender:'我',text:'',date:Math.floor(Date.now()/1000),out:true,replyTo,file:{name:'voice.ogg',size:prepared.blob.size,kind:'語音訊息',blob:prepared.blob,duration:prepared.duration}};list(id).push(m);dialogs.find(d=>d.id===id).latest={id:m.id,out:true};return m},edit:async(id,mid,text)=>{const m=list(id).find(x=>x.id===mid);m.text=text;return {...m}},deleteOptions:(id,m)=>{const d=dialogs.find(d=>d.id===id);return d?deletionScopes(m,{isSelf:d.isSelf,isGroup:d.type==='group',isChannel:d.type==='channel'}):[]},remove:async(id,message,scope)=>{const d=dialogs.find(d=>d.id===id),original=list(id).find(m=>m.id===message.id);if(!d||!deletionScopes(original,{isSelf:d.isSelf,isGroup:d.type==='group',isChannel:d.type==='channel'}).includes(scope))throw Error('MESSAGE_DELETE_NOT_ALLOWED');histories[id]=list(id).filter(m=>m.id!==message.id);const last=list(id).at(-1);d.latest=last?{id:last.id,out:!!last.out}:null;return true},download:async(m,progress,{write,signal}={})=>{const blob=m.file.blob||new Blob(['OpenChat demo file\n']);if(write){await writeDownload(blob.stream(),write,{size:blob.size,progress,signal});return;}progress(1);return blob},logout:async()=>{},subscribe:()=>()=>{}};
}
