import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {forumTopicId,forumTopicPage,forumMessagePage,createForumAdapter} from '../src/forum-topics.mjs';
import {noteDialogMessage,noteDialogRead,dialogBadges,normalizeDialogStatus} from '../src/dialog-status.mjs';
import {folderIncludes} from '../src/chat-folders.mjs';
const peer={className:'PeerChannel',id:'-100123'},other={className:'PeerChannel',id:'-100999'},pid=p=>p.id;
const topic=(id,unreadCount=0,extra={})=>({className:'ForumTopic',id,peer,title:'topic '+id,date:10,topMessage:id+10,unreadCount,readInboxMaxId:id,...extra});
const msg=(id,topicId=1,extra={})=>({className:'Message',id,peerId:peer,date:10,...(topicId===1?{}:{replyTo:{forumTopic:true,replyToTopId:topicId}}),...extra});
test('Forum thread IDs require explicit header, never read a forum root as the general topic',()=>{
 assert.equal(forumTopicId(msg(20)),1);
 assert.equal(forumTopicId(msg(21,10)),10);
 assert.equal(forumTopicId({className:'MessageService',id:10,action:{className:'MessageActionTopicCreate'}}),10);
 assert.equal(forumTopicId(msg(21,1,{replyTo:{forumTopic:true}})),null);
 assert.equal(forumTopicId(msg(21,1,{replyTo:{replyToTopId:99,forumTopic:false}})),1);
});
test('Forum topic paging validates peer, uses actual ordering cursor and never sums a partial parent count',()=>{
 const response={className:'messages.ForumTopics',count:5,topics:[topic(1,2),topic(10,8),topic(99,9,{peer:other}),topic(20,0)],messages:[msg(30)]};
 const page=forumTopicPage(response,peer.id,pid);
 assert.deepEqual(page.topics.map(t=>t.id),[1,10,20]);
 assert.deepEqual(page.next,{offsetDate:10,offsetId:30,offsetTopic:20});
 assert.equal(page.complete,false);assert.equal(page.unreadTopics,2);
 assert.equal(forumTopicPage(response,peer.id,pid,page.next).next,null);
 assert.equal(forumTopicPage({...response,topics:[topic(1),topic(10)],count:2},peer.id,pid).complete,true);
 assert.equal(forumTopicPage({...response,topics:[topic(1,2,{short:true})],count:1},peer.id,pid).unreadTopics,null);
});
test('Forum history drops foreign peers, mismatched topics and duplicate or stale cursor rows',()=>{
 const p=forumMessagePage({messages:[msg(12,10),msg(11,10),msg(12,10),msg(14,10,{peerId:other}),msg(15,10),msg(13),msg(16,30)]},peer.id,10,pid,14);
 assert.deepEqual(p.messages.map(m=>m.id),[11,12]);assert.equal(p.next,11);
});
test('Forum unread parent badge waits for authoritative refresh and cannot disappear from unread folder',()=>{
 const d={id:'f',forum:true,type:'group',unread:2,latest:{id:10}};
 noteDialogMessage(d,{id:11,out:false});
 assert.equal(d.unread,2);assert.equal(d.forumUnreadUnknown,true);
 noteDialogRead(d,11);assert.equal(d.unread,2);
 assert.ok(dialogBadges(d,x=>x).includes('未讀數量更新中'));
 assert.ok(folderIncludes({groups:true,excludeRead:true},{...d,unread:0}));
});
test('Layer 237 forum calls serialize, use exact peer/topic and guard acknowledgement of other topics',async()=>{
 const input=new Api.InputPeerChannel({channelId:123n,accessHash:456n}),calls=[];
 const client={invoke:async request=>{calls.push(request);
  switch(request.className){
   case 'messages.GetForumTopics':return {className:'messages.ForumTopics',count:1,topics:[topic(10,1)],messages:[]};
   case 'messages.GetForumTopicsByID':return {topics:[topic(10,0)]};
   case 'messages.GetReplies':return {messages:[msg(11,10),msg(12,1)],users:[],chats:[]};
   case 'messages.ReadDiscussion':return true;
   default:throw Error('Unexpected '+request.className);
  }},getMessages:async()=>[msg(11,10),msg(12,1)]};
 const adapter=createForumAdapter({client,Api,peer:()=>input,peerId:pid,getDialog:()=>({isChannel:true,isGroup:true,entity:{forum:true}}),normalize:m=>m,getDialogSnapshot:async()=>({id:peer.id,unread:0})});
 assert.equal((await adapter.forumTopics(peer.id)).topics.length,1);
 const page=await adapter.forumMessages(peer.id,10);
 assert.deepEqual(page.messages.map(m=>m.id),[11]);
 await assert.rejects(adapter.markForumRead(peer.id,10,12),/FORUM_READ_INVALID/);
 const result=await adapter.markForumRead(peer.id,10,11);
 assert.equal(result.dialog.unread,0);
 assert.equal(calls.filter(x=>x.className==='messages.ReadDiscussion').length,1);
 assert.ok(calls.every(req=>req.getBytes().length>0));
 const mark=calls.find(req=>req.className==='messages.ReadDiscussion');
 assert.equal(mark.msgId,10);assert.equal(mark.readMaxId,11);
});
