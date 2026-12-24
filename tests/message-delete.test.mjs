import test from 'node:test';
import assert from 'node:assert/strict';
import {deletionScopes,deleteShortcut,afterDeletion,verifiedDelete} from '../src/message-delete.mjs';
import {demoAdapter} from '../src/demo.js';
const own={id:1,out:true},other={id:2,out:false};
test('scope depends on peer; channels are never local-only, admin can moderate',()=>{
 assert.deepEqual(deletionScopes(own,{isSelf:true}),['local']);
 assert.deepEqual(deletionScopes(other),['local','everyone']);
 assert.deepEqual(deletionScopes(other,{isGroup:true}),['local']);
 assert.deepEqual(deletionScopes(other,{isGroup:true,canModerate:true}),['local','everyone']);
 assert.deepEqual(deletionScopes(other,{isChannel:true}),[]);
 assert.deepEqual(deletionScopes(own,{isChannel:true}),['everyone']);
 assert.deepEqual(deletionScopes(other,{isChannel:true,canModerate:true}),['everyone']);
 assert.deepEqual(deletionScopes({...own,serviceAction:'MessageActionChatCreate'}),[]);
 assert.deepEqual(deletionScopes({id:-1}),[]);
});
test('only an unmodified initial Delete key activates',()=>{
 assert.equal(deleteShortcut({key:'Delete'}),true);
 for(const key of ['repeat','defaultPrevented','altKey','ctrlKey','metaKey','shiftKey','isComposing'])assert.equal(deleteShortcut({key:'Delete',[key]:true}),false);
 assert.equal(deleteShortcut({key:'Backspace'}),false);assert.equal(deleteShortcut({key:'Delete',keyCode:229}),false);
});
test('focus nearest next or previous message, or no selection',()=>{
 const rows=[{id:1},{id:2},{id:3}];
 assert.equal(afterDeletion(rows,2,'2').selected,'3');
 assert.equal(afterDeletion(rows,3,'3').selected,'2');
 assert.equal(afterDeletion(rows,2,'1').selected,'1');
 assert.equal(afterDeletion([{id:1}],1,'1').selected,null);
});
test('delete validates fresh message, selected scope and read-back',async()=>{
 let stored=own,calls=[];
 const input={message:own,dialog:{isChannel:true},scope:'everyone',getMessage:async()=>stored,remove:async(id,revoke)=>{calls.push([id,revoke]);stored=null;return [{className:'messages.AffectedMessages'}]}};
 await assert.rejects(verifiedDelete({...input,scope:'local'}));assert.deepEqual(calls,[]);
 assert.equal(await verifiedDelete(input),true);assert.deepEqual(calls,[[1,true]]);
 stored=own;await assert.rejects(verifiedDelete({...input,remove:async()=>[{className:'messages.AffectedMessages'}]}));
});
test('offline deletion does not affect other chats and rejects unsupported scopes',async()=>{
 const a=demoAdapter(),group=await a.messages('1'),m=group.find(x=>!x.out);
 await assert.rejects(a.remove('1',m,'everyone'));
 assert.equal(await a.remove('1',m,'local'),true);assert.ok(!(await a.messages('1')).some(x=>x.id===m.id));
 assert.equal((await a.messages('3')).length,1);
});
import {isDeletionForChat,validDeletedIds} from '../src/message-delete.mjs';
test('remote deletions cannot cross channel ID spaces',()=>{
 const non={channelId:null},channel={channelId:'-10012'};
 const legacy={id:'1',channelBacked:false},megagroup={id:'-10012',channelBacked:true},otherChannel={id:'-10013',channelBacked:true};
 assert.ok(isDeletionForChat(non,legacy));assert.ok(!isDeletionForChat(non,megagroup));assert.ok(!isDeletionForChat(channel,legacy));
 assert.ok(isDeletionForChat(channel,megagroup));assert.ok(!isDeletionForChat(channel,otherChannel));assert.ok(!isDeletionForChat(non,{id:'1'}));
 assert.deepEqual(validDeletedIds([1,1,2,0,-1,2147483647,'2']),[1,2]);
});
test('deleting a pinned message also removes it from search and pinned results; new demo IDs are not reused',async()=>{
 const a=demoAdapter(),m=(await a.messages('1')).find(x=>x.id===35);
 assert.ok((await a.pinnedMessages('1')).messages.some(x=>x.id===35));
 await a.remove('1',m,'local');
 assert.ok(!(await a.pinnedMessages('1')).messages.some(x=>x.id===35));
 assert.ok(!(await a.searchMessages('1','35')).matches.some(x=>x.id===35));
 const last=(await a.messages('1')).at(-1);
 await a.remove('1',last,'local');
 const sent=await a.send('1','new',null,null,()=>{});
 assert.ok(sent.id>last.id);
});
