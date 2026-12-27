// Telegram's group forum IDs are peer-scoped thread root message IDs; General
// is 1. A dialog unread counter is not a count of newly received messages in
// an individual topic. Never synthesize it from a partial list of topics.
// https://core.telegram.org/api/forum, pinned Teleproto layer 237.
export const FORUM_PAGE_SIZE=40;
export const FORUM_MESSAGE_SIZE=30;
const positiveInt=x=>Number.isSafeInteger(x)&&x>0&&x<2147483647;
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const samePeer=(p,id,peerId)=>{try{return !!p&&String(peerId(p))===String(id)}catch{return false}};
export function forumTopicId(message){
 if(!message||!positiveInt(message.id))return null;
 if(message.className==='MessageService'&&message.action?.className==='MessageActionTopicCreate')return message.id;
 const reply=message.replyTo;
 if(reply?.forumTopic){
  const root=reply.replyToTopId??reply.replyToMsgId;
  return positiveInt(root)?root:null;
 }
 // General is the only topic without the forum-topic reply flag.
 return 1;
}
export function normalizeForumTopic(raw,id,peerId){
 if(raw?.className!=='ForumTopic'||!positiveInt(raw.id)||!samePeer(raw.peer,id,peerId))return null;
 return {id:raw.id,title:typeof raw.title==='string'?raw.title.slice(0,256):'',closed:!!raw.closed,hidden:!!raw.hidden,
  pinned:!!raw.pinned,short:!!raw.short,unread:raw.short?null:count(raw.unreadCount),
  readInboxMaxId:raw.short?null:count(raw.readInboxMaxId)};
}
export function forumTopicPage(response,id,peerId,cursor=null){
 if(response?.className!=='messages.ForumTopics'||!Array.isArray(response.topics)||!Array.isArray(response.messages))throw Error('FORUM_TOPICS_INVALID');
 const raw=response.topics.slice(0,FORUM_PAGE_SIZE),topics=[],seen=new Set();
 for(const row of raw){
  const normalized=normalizeForumTopic(row,id,peerId);
  if(normalized&&!seen.has(normalized.id)){seen.add(normalized.id);topics.push(normalized);}
 }
 const last=raw.at(-1),total=count(response.count);
 // Server ordering is by creation date if flagged, otherwise top-message date.
 const lastMessage=last&&response.messages.find(m=>m?.id===last.topMessage&&samePeer(m.peerId,id,peerId));
 const date=response.orderByCreateDate?last?.date:lastMessage?.date;
 const candidate=last&&normalizeForumTopic(last,id,peerId)&&positiveInt(last.topMessage)&&count(date)!==null
  ?{offsetDate:date,offsetId:last.topMessage,offsetTopic:last.id}:null;
 const next=candidate&&(!cursor||candidate.offsetTopic!==cursor.offsetTopic||candidate.offsetId!==cursor.offsetId)?candidate:null;
 const complete=!cursor&&total!==null&&total===topics.length&&raw.length===topics.length;
 const hasMore=!!raw.length&&!complete&&!!next;
 const allUnreadKnown=topics.every(t=>t.unread!==null);
 return {topics,total,complete,limited:!complete&&(!hasMore||topics.length!==raw.length),next:hasMore?next:null,
  // This count describes this page only, never the parent dialog.
  unreadTopics:allUnreadKnown?topics.filter(t=>t.unread>0).length:null};
}
export function forumMessagePage(response,id,topicId,peerId,before=0){
 if(!positiveInt(topicId)||!Array.isArray(response?.messages))throw Error('FORUM_HISTORY_INVALID');
 const seen=new Set(),messages=[];
 for(const m of response.messages.slice(0,FORUM_MESSAGE_SIZE)){
  if(!['Message','MessageService'].includes(m?.className)||!positiveInt(m.id)||!samePeer(m.peerId,id,peerId)||forumTopicId(m)!==topicId||
      (before&&m.id>=before)||seen.has(m.id))continue;
  seen.add(m.id);messages.push(m);
 }
 messages.sort((a,b)=>a.id-b.id);
 return {messages,next:messages.length&&messages[0].id>1?messages[0].id:0};
}
export function forumTopicLabel(topic,t){
 return [topic.title||t('未命名主題'),topic.pinned?t('已置頂'):'',topic.closed?t('已關閉主題'):'',topic.hidden?t('已隱藏主題'):'',
  topic.unread===null?t('未讀數量未確認'):topic.unread?t('{count} 則未讀',{count:topic.unread}):t('沒有未讀訊息')].filter(Boolean).join('，');
}
export function createForumAdapter({client,Api,peer,peerId,getDialog,normalize,getDialogSnapshot}){
 const forum=id=>{const d=getDialog(id);if(!d?.entity?.forum||!d.isChannel||!d.isGroup||d.entity.monoforum)throw Error('FORUM_NOT_SUPPORTED');return d;};
 const checkedTopic=async(id,topicId)=>{
  forum(id);if(!positiveInt(topicId))throw Error('FORUM_TOPIC_INVALID');
  const result=await client.invoke(new Api.messages.GetForumTopicsByID({peer:peer(id),topics:[topicId]}));
  const topic=(result.topics||[]).map(t=>normalizeForumTopic(t,id,peerId)).find(t=>t?.id===topicId);
  if(!topic)throw Error('FORUM_TOPIC_UNAVAILABLE');return topic;
 };
 return {
  forumTopics:async(id,{query='',cursor=null}={})=>{
   forum(id);if(typeof query!=='string'||query.length>256)throw Error('FORUM_QUERY_INVALID');
   if(cursor&&(!positiveInt(cursor.offsetTopic)||!positiveInt(cursor.offsetId)||count(cursor.offsetDate)===null))throw Error('FORUM_CURSOR_INVALID');
   const response=await client.invoke(new Api.messages.GetForumTopics({peer:peer(id),q:query.trim()||undefined,
    offsetDate:cursor?.offsetDate??0,offsetId:cursor?.offsetId??0,offsetTopic:cursor?.offsetTopic??0,limit:FORUM_PAGE_SIZE}));
   return forumTopicPage(response,id,peerId,cursor);
  },
  forumMessages:async(id,topicId,before=0)=>{
   const d=forum(id);if(before!==0&&!positiveInt(before))throw Error('FORUM_CURSOR_INVALID');
   const topic=await checkedTopic(id,topicId);
   // The request itself is topic scoped. Verify the returned peer/topic
   // independently, even if Telegram supplies additional related messages.
   const result=await client.invoke(new Api.messages.GetReplies({peer:peer(id),msgId:topicId,offsetId:before,
    offsetDate:0,addOffset:0,limit:FORUM_MESSAGE_SIZE,maxId:0,minId:0,hash:0}));
   // Raw invocation doesn't attach high-level Message sender fields, unlike
   // the client helper. Resolve only sender entities in this response.
   const entities=new Map();
   for(const entity of [...(result.users||[]),...(result.chats||[])])try{entities.set(String(peerId(entity)),entity)}catch{}
   const page=forumMessagePage(result,id,topicId,peerId,before);
   return {topic,next:page.next,messages:page.messages.map(m=>{
    const normalized=normalize(m,d);try{const sender=entities.get(String(peerId(m.fromId)));if(!m.out&&!m.postAuthor&&sender)normalized.sender=sender.title||[sender.firstName,sender.lastName].filter(Boolean).join(' ')||sender.username||normalized.sender;}catch{}
    return normalized;
   })};
  },
  markForumRead:async(id,topicId,mid)=>{
   forum(id);if(!positiveInt(mid)||!positiveInt(topicId))throw Error('FORUM_READ_INVALID');
   // Re-read exact row before acknowledging. Do not mark the whole forum
   // read if a message disappears or belongs to another topic.
   const rows=await client.getMessages(peer(id),{ids:[mid]});
   if(!Array.from(rows||[]).some(m=>m?.id===mid&&samePeer(m.peerId,id,peerId)&&forumTopicId(m)===topicId&&['Message','MessageService'].includes(m.className)))throw Error('FORUM_READ_INVALID');
   const result=await client.invoke(new Api.messages.ReadDiscussion({peer:peer(id),msgId:topicId,readMaxId:mid}));
   if(result!==true)throw Error('FORUM_READ_UNCONFIRMED');
   return {dialog:await getDialogSnapshot(id),topic:await checkedTopic(id,topicId)};
  }
 };
}
