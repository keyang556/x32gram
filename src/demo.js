import {snapshotEntities,getEditEntities,setEditEntities,deriveEditedEntities} from './composer-entities.mjs';
import {createDemoReactionAdapter} from './demo-reactions.mjs';
import {normalizePollDraft,pollSelection} from './polls.mjs';
import {DISCOVERY_LIMIT,discoveryQuery,DISCOVERY_KINDS,validGlobalCursor} from './discovery.mjs';
import {normalizeMessageSpoilers,revealMessageText} from './message-spoilers.mjs';
import {messageLinks} from './message-links.mjs';
import {validateBatchRows,batchCanForward} from './batch-actions.mjs';
import {normalizeRichMessage,richMessageText} from './rich-message.mjs';
import {pinnedPage,pinScopes} from './message-pin.mjs';
import {searchRequest,searchPage} from './chat-search.mjs';
import {deletionScopes} from './message-delete.mjs';
import {buildChatExport} from './chat-export.mjs';
import {MAX_BUFFER_ARCHIVE_BYTES} from './export-limits.mjs';
import {createSettingsSync,SETTINGS_FILENAME} from './settings-sync.mjs';
import {scanDialogBatches} from './chat-folders.mjs';
import {accountUploadBytes,writeDownload} from './file-transfers.mjs';
export function demoAdapter() {
 const dialogs=[{id:'1',name:'測試群組',unread:2,readInboxMaxId:33,type:'group',pinned:true,muted:true,unreadMentions:1},{id:'2',isSelf:true,name:'我的收藏',unread:0,type:'user'},{id:'3',name:'測試好友',isContact:true,unread:0,type:'user',verified:true,premium:true,latest:{id:200,out:true},readOutboxMaxId:200},{id:'4',name:'測試封存聊天室',unread:0,type:'group',archived:true,scam:true},{id:'5',name:'測試聯絡人',isContact:true,unread:0,type:'user'},{id:'6',name:'測試陌生人',isContact:false,unread:1,readInboxMaxId:0,type:'user'}];
 const now=Math.floor(Date.now()/1000);
 // Use an isolated forum demo: existing test-group IDs and history remain stable.
 dialogs.push({id:'8',name:'測試論壇',type:'group',forum:true,channelBacked:true,unread:2});
 const demoTopics=[{id:1,title:'General',unread:0,readInboxMaxId:601},{id:610,title:'Accessibility',pinned:true,unread:2,readInboxMaxId:610}];

 const histories={'1':Array.from({length:36},(_,i)=>({id:i+1,sender:i%3===0?'我':i%2?'小美':'小明',links:i===30?[{label:'Telegram',url:'https://telegram.org/',host:'telegram.org'}]:[],text:i===31?'請看附件，這是測試檔案。':i===32?'回覆測試檔案':`這是第 ${i+1} 則測試訊息`,date:now-(36-i)*60,out:i%3===0,replyTo:i===32?32:i===34?5:null,file:i===31?{name:'report.txt',size:22,kind:'文件'}:null})), '2':[{id:101,sender:'我',text:'自己的筆記',date:now,out:true}],'3':[{id:200,sender:'我',text:'你好！',date:now,out:true,read:true}],'4':[{id:301,sender:'小美',text:'你好！',date:now,out:false}],'5':[{id:401,sender:'測試聯絡人',text:'你好！',date:now,out:false}],'6':[{id:501,sender:'測試陌生人',text:'你好！',date:now,out:false}]};
 histories['8']=[{id:601,sender:'小美',text:'一般主題測試訊息',forumTopic:1,date:now-90,out:false},
 {id:611,sender:'小明',text:'無障礙主題測試訊息',forumTopic:610,date:now-60,out:false},
 {id:612,sender:'小美',text:'無障礙主題測試回覆',forumTopic:610,date:now-30,out:false}];
 const spoilerDemoText='Spoiler demo: Secret ending https://example.invalid/spoiler. Safe text.';
 const spoilerStart=spoilerDemoText.indexOf('Secret'),spoilerEnd=spoilerDemoText.indexOf('. Safe');
 const spoilerEntities=[{className:'MessageEntitySpoiler',offset:spoilerStart,length:spoilerEnd-spoilerStart},{className:'MessageEntityUrl',offset:spoilerDemoText.indexOf('https:'),length:'https://example.invalid/spoiler'.length}];
 Object.assign(histories['3'][0],normalizeMessageSpoilers(spoilerDemoText,spoilerEntities),{links:messageLinks(spoilerDemoText,spoilerEntities)});setEditEntities(histories['3'][0],spoilerEntities);
 const richExample=normalizeRichMessage({className:'RichMessage',blocks:[
 ...[1,2,3,4,5,6].map(level=>({className:'PageBlockHeading'+level,text:{className:'TextPlain',text:'Rich heading '+level}})),
 {className:'PageBlockParagraph',text:{className:'TextPlain',text:'<script>Not HTML</script>'}},
 {className:'PageBlockList',items:[{className:'PageListItemText',text:{className:'TextPlain',text:'List item'}}]},
 {className:'PageBlockBlockquote',text:{className:'TextPlain',text:'Quote'}},
 {className:'PageBlockPhoto',caption:{text:{className:'TextPlain',text:'Photo caption'}}}
 ]});
 histories['5'][0].rich=richExample;histories['5'][0].text=richMessageText(richExample);
 // Synthetic PCM silence, not a recording or third-party music. Long
 // enough to exercise a second 1 MiB streaming range.
 const sampleRate=8000,seconds=80,dataBytes=sampleRate*seconds*2,waveHeader=new Uint8Array(44),view=new DataView(waveHeader.buffer);
 for(const [offset,text] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])waveHeader.set(new TextEncoder().encode(text),offset);
 view.setUint32(4,36+dataBytes,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
 view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,dataBytes,true);
 const sampleAudio=new Blob([waveHeader,new Uint8Array(dataBytes)],{type:'audio/wav'});
 histories['2'].push({id:102,sender:'我',text:'Demo audio (digital silence)',date:now,out:true,file:{name:'demo-audio.wav',size:sampleAudio.size,kind:'音訊',blob:sampleAudio,duration:seconds}});
 for(const dialog of dialogs){dialog.channelBacked=dialog.type==='channel';dialog.canPinMessages=true;const last=histories[dialog.id]?.at(-1);if(last)dialog.latest={id:last.id,out:!!last.out};}
 histories['1'][4].pinned=true;histories['1'][34].pinned=true;
 const demoPoll=(spec,id)=>({id:String(id),question:spec.question,options:spec.answers.map((text,i)=>({key:i.toString(16).padStart(2,'0'),text,count:0,chosen:false,hasMedia:false})),multiple:spec.multiple,publicVoters:false,quiz:false,closed:false,selectionKnown:true,unsupported:false,revotingDisabled:false,hiddenResults:false,total:0});
 const demoPollDraft={question:'Demo poll: Which accessibility improvement is most important?',answers:['Keyboard navigation','Screen reader labels','Focus restoration'],multiple:true};
 Object.assign(histories['1'][33],{text:'',poll:demoPoll(demoPollDraft,34)});
 const pollOps={
  canCreatePoll:id=>dialogs.some(d=>d.id===id&&d.type==='group'&&!d.forum&&d.canPost!==false),
  getPoll:async(id,mid,pollId)=>{const m=list(id).find(x=>x.id===mid&&x.poll?.id===String(pollId));if(!m)throw Error('POLL_NOT_AVAILABLE');return structuredClone(m);},
  votePoll:async(id,mid,pollId,keys,expected)=>{const m=list(id).find(x=>x.id===mid&&x.poll?.id===String(pollId));if(!m)throw Error('POLL_NOT_AVAILABLE');
   if(expected?.id!==m.poll.id||expected?.question!==m.poll.question)throw Error('POLL_CONTENT_CHANGED');pollSelection(m.poll,keys);
   for(const a of m.poll.options)if(keys.includes(a.key)){a.chosen=true;a.count=(a.count||0)+1;}m.poll.total=(m.poll.total||0)+1;return structuredClone(m);
  },
  createPoll:async(id,input)=>{
   if(!pollOps.canCreatePoll(id))throw Error('POLL_CREATE_NOT_ALLOWED');const spec=normalizePollDraft(input),mid=nextId(id);
   const m={id:mid,sender:'我',out:true,date:Math.floor(Date.now()/1000),text:'',poll:demoPoll(spec,mid)};list(id).push(m);dialogs.find(d=>d.id===id).latest={id:mid,out:true};return structuredClone(m);
  },
 };

 const list=id=>histories[id] ||= [];
 const reactionOps=createDemoReactionAdapter(dialogs,list);
 const formatted=(m,text,entities=[])=>{const safe=snapshotEntities(text,entities);return setEditEntities(Object.assign(m,normalizeMessageSpoilers(text,safe),{links:messageLinks(text,safe)}),safe);};
 const lastIds=new Map(Object.entries(histories).map(([id,rows])=>[id,Math.max(0,...rows.map(m=>m.id))]));
 const nextId=id=>{const next=(lastIds.get(id)||0)+1;lastIds.set(id,next);return next;};
 const exportInfo=id=>{const d=dialogs.find(x=>x.id===id);return d?{id:d.id,bareId:d.id,name:d.name,isSelf:!!d.isSelf,public:false,restricted:!!d.restricted,exportType:d.isSelf?'saved_messages':d.type==='group'?'private_group':'personal_chat'}:null;};
 const exportChat=(id,options,signal,onProgress,labels,write)=>{
  const chat=exportInfo(id);if(!chat)throw Error('CHAT_EXPORT_RESTRICTED');
  return buildChatExport({chat,options,signal,onProgress,labels,write,source:{
   async *messages(){for(const m of [...list(id)].reverse()){
    const blob=m.file?.blob||(m.file?.name==='report.txt'?new Blob(['OpenChat demo file\n']):null);
    const media=m.file?{kind:'file',filename:m.file.name,size:blob?.size||m.file.size,downloadable:!!blob,blob}:null;
    yield {...m,media};
   }},
   async *downloadChunks(media){if(!media.blob)throw Error('CHAT_EXPORT_MEDIA_UNAVAILABLE');for(let i=0;i<media.blob.size;i+=128*1024)yield new Uint8Array(await media.blob.slice(i,i+128*1024).arrayBuffer());},
   async download(media){if(!media.blob)throw Error('CHAT_EXPORT_MEDIA_UNAVAILABLE');return new Uint8Array(await media.blob.arrayBuffer());}
  }});
 };
 const saveChatExport=async(artifact,caption,signal,onProgress=()=>{})=>{
  if(signal?.aborted||!artifact?.blob?.size||artifact.blob.size>MAX_BUFFER_ARCHIVE_BYTES)throw Error('CHAT_EXPORT_INVALID');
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
  search:async({marker,limit,offsetId})=>list('2').filter(m=>m.text?.includes(marker)&&m.file&&(!offsetId||m.id<offsetId)).sort((a,b)=>b.id-a.id).slice(0,limit).map(m=>({
   id:m.id,date:m.date,out:m.out,peerId:{className:'PeerUser',userId:'2'},fwdFrom:m.forwardedFrom,message:m.text,noforwards:m.restricted,
   media:{className:'MessageMediaDocument',document:{className:'Document',size:m.file.size,mimeType:m.file.blob?.type||'application/octet-stream',attributes:[{className:'DocumentAttributeFilename',fileName:m.file.name}]}}
  })),
  download:async m=>list('2').find(x=>x.id===m.id)?.file?.blob?.arrayBuffer()
 });
 const directory=[...dialogs,{id:'7',name:'Demo new contact',username:'demo_contact',isContact:true,type:'user',unread:0,canPinMessages:true,channelBacked:false}];
 const known=id=>directory.find(d=>d.id===id);
 const matchKind=(m,kind)=>kind==='all'||kind==='files'&&!!m.file&&m.file.kind==='文件'||kind==='media'&&['相片','影片'].includes(m.file?.kind)||kind==='links'&&!!m.links?.length||kind==='audio'&&m.file?.kind==='音訊'||kind==='voice'&&m.file?.kind==='語音訊息';
 const discovery={
  globalSearch:async(query,kind='all',cursor=null)=>{
   const q=discoveryQuery(query).toLocaleLowerCase();if(!DISCOVERY_KINDS.includes(kind)||!validGlobalCursor(cursor))throw Error('DISCOVERY_QUERY_INVALID');
   const all=dialogs.flatMap(dialog=>list(dialog.id).filter(m=>matchKind(m,kind)&&[m.text,m.file?.name,...(m.links||[]).map(l=>l.label)].some(v=>v?.toLocaleLowerCase().includes(q))).map(message=>({dialog:{...dialog},message}))).sort((a,b)=>b.message.date-a.message.date||Number(a.dialog.id)-Number(b.dialog.id)||b.message.id-a.message.id);
   const start=cursor?all.findIndex(r=>r.dialog.id===cursor.peer&&r.message.id===cursor.id)+1:0;
   if(cursor&&start===0)throw Error('DISCOVERY_CURSOR_INVALID');const matches=all.slice(start,start+DISCOVERY_LIMIT),end=matches.at(-1);
   return {matches,next:end&&start+matches.length<all.length?{peer:end.dialog.id,id:end.message.id,rate:start+matches.length}:null};
  },
  findPeers:async(query)=>{const q=discoveryQuery(query).replace(/^@/,'').toLocaleLowerCase();const rows=directory.filter(d=>[d.name,d.username].some(v=>v?.toLocaleLowerCase().includes(q))).slice(0,DISCOVERY_LIMIT).map(d=>({...d}));return {rows,limited:false}},
  contacts:async(before=0)=>{const rows=directory.filter(d=>d.isContact).slice(before,before+DISCOVERY_LIMIT).map(d=>({...d}));return {rows,next:0,limited:false}},
  sharedMessages:async(id,kind,before=0)=>searchPage(list(id).filter(m=>matchKind(m,kind)&&(!before||m.id<before)).sort((a,b)=>b.id-a.id).slice(0,DISCOVERY_LIMIT),{before}),
 };
 // Synthetic demonstration has the same explicit commit and duplicate-id semantics.
 const sentAttempts=new Map();let attemptNumber=0;
 const demoSendAttempt=(id,randomId,commit,acknowledge,make)=>{
  if(!dialogs.some(d=>d.id===id))throw Error('SEND_NOT_AVAILABLE');
  const key=randomId==null?null:String(randomId),existing=key&&sentAttempts.get(key);
  if(existing&&existing.id!==id)throw Error('SEND_WRONG_PEER');
  commit();
  if(existing){acknowledge(existing.message.id);return existing.message;}
  const m=make();list(id).push(m);dialogs.find(d=>d.id===id).latest={id:m.id,out:true};
  if(key)sentAttempts.set(key,{id,message:m});acknowledge(m.id);return m;
 };
 const reliableDemo={newSendId:()=>String(++attemptNumber),readConfirmedSend:async(id,mid)=>{const m=list(id).find(m=>m.id===mid);if(!m)throw Error('SEND_UNCONFIRMED');return m;},
  sendTextReliable:async(id,text,replyTo,randomId,commit,acknowledge,formatOptions={})=>demoSendAttempt(id,randomId,commit,acknowledge,()=>formatted({id:nextId(id),sender:'我',text,date:Math.floor(Date.now()/1000),out:true,replyTo,...(id==='8'?{forumTopic:1}:{}),file:null},text,formatOptions.entities||[])),
  sendVoice:async(id,prepared,replyTo,progress,signal,randomId,commit=()=>{},acknowledge=()=>{})=>{
   if(signal?.aborted)throw new DOMException('Aborted','AbortError');progress(1);if(signal?.aborted)throw new DOMException('Aborted','AbortError');
   return demoSendAttempt(id,randomId,commit,acknowledge,()=>({id:nextId(id),sender:'我',text:'',date:Math.floor(Date.now()/1000),out:true,replyTo,file:{name:'voice.ogg',size:prepared.blob.size,kind:'語音訊息',blob:prepared.blob,duration:prepared.duration}}));
  }};
 let demoSponsoredEnabled=false;
 return {demo:true,getSponsoredSetting:async()=>({eligible:true,enabled:demoSponsoredEnabled}),setSponsoredSetting:async enabled=>({eligible:true,enabled:demoSponsoredEnabled=!!enabled}),...discovery,...pollOps,...reactionOps,...reliableDemo,
  forumTopics:async(id,{query='',cursor=null}={})=>{if(id!=='8'||cursor)throw Error('FORUM_NOT_SUPPORTED');const topics=demoTopics.filter(t=>t.title.toLowerCase().includes(query.toLowerCase())).map(t=>({...t}));return {topics,total:topics.length,complete:true,limited:false,next:null};},
  forumMessages:async(id,topicId,before=0)=>{const topic=demoTopics.find(t=>t.id===topicId);if(id!=='8'||!topic)throw Error('FORUM_TOPIC_UNAVAILABLE');return {topic:{...topic},next:0,messages:list(id).filter(m=>m.forumTopic===topicId&&(!before||m.id<before))};},
  markForumRead:async(id,topicId,mid)=>{const topic=demoTopics.find(t=>t.id===topicId);if(id!=='8'||!topic||!list(id).some(m=>m.id===mid&&m.forumTopic===topicId))throw Error('FORUM_READ_INVALID');topic.readInboxMaxId=Math.max(topic.readInboxMaxId,mid);topic.unread=list(id).filter(m=>m.forumTopic===topicId&&!m.out&&m.id>topic.readInboxMaxId).length;const dialog=dialogs.find(d=>d.id===id);dialog.unread=demoTopics.reduce((n,t)=>n+t.unread,0);return {dialog:{...dialog},topic:{...topic}};},
batchMessages:async(id,ids)=>validateBatchRows(ids,list(id).filter(m=>ids.includes(m.id))),forwardBatch:async(id,ids,targetId)=>{const originals=validateBatchRows(ids,list(id).filter(m=>ids.includes(m.id))),source=dialogs.find(d=>d.id===id),target=dialogs.find(d=>d.id===targetId);if(!source||!target||!batchCanForward(originals,source))throw Error('BATCH_FORWARD_NOT_ALLOWED');const messages=originals.map(m=>({...m,reactions:undefined,id:nextId(targetId),replyTo:null,out:true,sender:'我',forwardedFrom:m.sender}));list(targetId).push(...messages);target.latest={id:messages.at(-1).id,out:true};return {messages,total:originals.length};},pinnedMessages:async id=>pinnedPage(list(id)),setMessagePinned:async(id,message,pinned,scope)=>{const d=dialogs.find(x=>x.id===id),m=list(id).find(m=>m.id===message.id);if(!m||!pinScopes(m,d).includes(scope))throw Error('PIN_NOT_ALLOWED');m.pinned=pinned;return {id:m.id,pinned:m.pinned}},searchMessages:async(id,query,before=0)=>{
  const request=searchRequest(query,before),needle=request.q.toLocaleLowerCase();
  const matches=list(id).filter(m=>(!before||m.id<before)&&[m.text,m.file?.name].some(v=>v?.toLocaleLowerCase().includes(needle))).sort((a,b)=>b.id-a.id).slice(0,request.limit);
  return searchPage(matches,{before});
 },exportChatInfo:exportInfo,exportChat,saveChatExport,...settingsSync,setMuted:async(id,muted)=>{dialogs.find(d=>d.id===id).muted=muted;return {muted}},setUnread:async(id,unread)=>{const d=dialogs.find(d=>d.id===id);d.unreadMark=unread;if(!unread)d.unread=0;return unread?{unreadMark:true}:{unreadMark:false,unread:0}},replyContext:async(id,mid)=>{const messages=list(id);if(!messages.some(m=>m.id===mid))throw Error('MESSAGE_NOT_AVAILABLE');return messages.filter(m=>m.id<=mid).slice(-30)},scanDialogs:()=>scanDialogBatches(async function*(folder){for(const d of dialogs.filter(x=>!!x.archived===(folder===1)))yield {...d}}),uploadLimit:accountUploadBytes(),account:'離線示範（無網路）',setPinned:async(id,pinned)=>{dialogs.find(d=>d.id===id).pinned=pinned},setArchived:async(id,archived)=>{dialogs.find(d=>d.id===id).archived=archived},savedDialog:async()=>({...dialogs.find(d=>d.isSelf)}),folders:async()=>[{id:'2',title:'Personal',contacts:true,nonContacts:true,include:['2'],exclude:[],pinned:['2']},{id:'3',title:'Groups',groups:true,excludeArchived:true,include:[],exclude:[],pinned:['1']}],
 forwardMessage:async(id,m,targetId)=>{const original=list(id).find(x=>x.id===m.id);if(!original||original.restricted||m.restricted||original.serviceAction)throw Error('Restricted message');const next={...original,reactions:undefined,id:nextId(targetId),replyTo:null,out:true,sender:'我',forwardedFrom:original.sender};list(targetId).push(next);dialogs.find(d=>d.id===targetId).latest={id:next.id,out:true};return [next];},
 forwardToSaved:async(id,mid)=>{const m=list(id).find(x=>x.id===mid);if(!m||m.restricted)throw Error('Restricted message');list('2').push({...m,reactions:undefined,id:nextId('2'),replyTo:null,out:true,forwardedFrom:m.sender});},dialogs:async(_limit,folder=0)=>dialogs.filter(x=>!!x.archived===(folder===1)).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)).map(x=>({...x})),messages:async(id,before=0)=>{if(!dialogs.some(d=>d.id===id)){const d=known(id);if(!d)throw Error('MESSAGE_NOT_AVAILABLE');dialogs.push({...d});}return list(id).filter(m=>!before||m.id<before).slice(-20)},markRead:async(id,mid)=>{const d=dialogs.find(d=>d.id===id);if(!d)return false;d.readInboxMaxId=Math.max(d.readInboxMaxId||0,mid);d.unread=list(id).filter(m=>!m.out&&m.id>d.readInboxMaxId).length;return {dialog:{...d}}},sendAttachment:async(id,file,text,replyTo,progress,signal,commit,{entities=[]}={})=>{if(signal?.aborted)throw new DOMException('Aborted','AbortError');progress(1);commit();const m={id:nextId(id),sender:'我',text,date:Math.floor(Date.now()/1000),out:true,replyTo,file:{name:file.name,size:file.size,kind:'文件',blob:file}};formatted(m,text,entities);list(id).push(m);dialogs.find(d=>d.id===id).latest={id:m.id,out:true};return m},sendAttachmentGroup:async(id,files,text,replyTo,progress,signal,commit,{entities=[]}={})=>{if(signal?.aborted)throw new DOMException('Aborted','AbortError');progress(1);commit();const group=String(nextId(id));const rows=[];for(const [i,file] of files.entries()){const m={id:nextId(id),groupedId:group,sender:'我',text:i===0?text:'',date:Math.floor(Date.now()/1000),out:true,replyTo,file:{name:file.name,size:file.size,kind:'文件',blob:file}};formatted(m,i===0?text:'',i===0?entities:[]);list(id).push(m);rows.push(m);}dialogs.find(d=>d.id===id).latest={id:rows.at(-1).id,out:true};return rows},send:async(id,text,file,replyTo,progress,_signal,{entities=[]}={})=>{if(file)progress(1);const m={id:nextId(id),sender:'我',text,date:Math.floor(Date.now()/1000),out:true,replyTo,...(id==='8'?{forumTopic:1}:{}),file:file?{name:file.name,size:file.size,kind:'文件',blob:file}:null};formatted(m,text,entities);list(id).push(m);dialogs.find(d=>d.id===id).latest={id:m.id,out:true};return m},edit:async(id,mid,text,{keepSpoiler=false,expectedText,expectedEntities,entities}={})=>{const m=list(id).find(x=>x.id===mid);if(!m?.out||m.rich)throw Error('MESSAGE_EDIT_NOT_ALLOWED');const original=m.spoiler?revealMessageText(m.spoiler):m.text,originalEntities=getEditEntities(m,original);const next=deriveEditedEntities({originalText:original,originalEntities,newText:text,keepSpoiler,expectedText,expectedEntities,entities});formatted(m,text,next);m.edited=true;return setEditEntities({...m},next)},deleteOptions:(id,m)=>{const d=dialogs.find(d=>d.id===id);return d?deletionScopes(m,{isSelf:d.isSelf,isGroup:d.type==='group',isChannel:d.type==='channel'}):[]},remove:async(id,message,scope)=>{const d=dialogs.find(d=>d.id===id),original=list(id).find(m=>m.id===message.id);if(!d||!deletionScopes(original,{isSelf:d.isSelf,isGroup:d.type==='group',isChannel:d.type==='channel'}).includes(scope))throw Error('MESSAGE_DELETE_NOT_ALLOWED');histories[id]=list(id).filter(m=>m.id!==message.id);const last=list(id).at(-1);d.latest=last?{id:last.id,out:!!last.out}:null;return true},download:async(m,progress,{write,signal}={})=>{const blob=m.file.blob||new Blob(['OpenChat demo file\n']);if(write){await writeDownload(blob.stream(),write,{size:blob.size,progress,signal});return;}progress(1);return blob},logout:async()=>{},subscribe:()=>()=>{}};
}
