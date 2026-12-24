import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeFolders,folderIncludes,sortedFolderDialogs,canForwardMessage} from '../src/chat-folders.mjs';
import {demoAdapter} from '../src/demo.js';
test('Telegram custom folders remain separate from built-in archive and support explicit peer rules',()=>{
 const folders=normalizeFolders([{className:'DialogFilterDefault'},{className:'DialogFilter',id:2,title:{text:'Unread'},contacts:true,groups:true,excludeRead:true,excludeMuted:true,excludeArchived:true,pinnedPeers:['5'],includePeers:['3'],excludePeers:['4']},{className:'DialogFilterChatlist',id:3,title:{text:'Shared'},includePeers:['1']}],x=>x);
 assert.equal(folders.length,2);const [custom,shared]=folders;
 const dialogs=[{id:'1',type:'user',isContact:true,unread:1,lastDate:50},{id:'2',type:'group',unread:0},{id:'3',type:'channel',archived:true},{id:'4',type:'group',unread:3},{id:'5',type:'user',unread:0,lastDate:0},{id:'6',type:'group',unread:3,muted:true},{id:'7',type:'group',unread:0,unreadMark:true},{id:'8',type:'group',unread:1,archived:true},{id:'9',type:'user',isContact:true,bot:true,unread:3},{id:'10',type:'group',unreadMentions:1,muted:true,lastDate:100}];
 assert.deepEqual(sortedFolderDialogs(custom,dialogs).map(d=>d.id),['5','10','1','3','7']);
 assert.equal(sortedFolderDialogs(custom,dialogs)[0].pinned,true);
 assert.equal(folderIncludes(shared,dialogs[0]),true);
 assert.equal(folderIncludes(shared,dialogs[1]),false);
});
test('Forwarding supports arbitrary selected destination without modifying source, and rejects protected messages',async()=>{
 const a=demoAdapter();
 const source=await a.messages('1'),m=source.at(-1);
 const before=await a.messages('3');
 assert.equal(canForwardMessage(m,{restricted:true}),false);
 assert.equal(canForwardMessage({...m,serviceAction:'MessageAction'},{}),false);
 assert.equal(canForwardMessage(m,{}),true);
 const result=await a.forwardMessage('1',m,'3');
 assert.equal(result.length,1);
 assert.equal((await a.messages('3')).length,before.length+1);
 assert.equal((await a.messages('1')).at(-1).id,m.id);
 await assert.rejects(a.forwardMessage('1',{...m,restricted:true},'3'));
 assert.ok((await a.dialogs(50,1)).some(d=>d.archived));
 assert.equal((await a.folders()).length,2);
});

import {missingFolderPeerIds} from '../src/chat-folders.mjs';
test('Explicit folder peers outside loaded pagination are requested once, excluding denied peers',()=>{assert.deepEqual(missingFolderPeerIds({pinned:['5','2'],include:['5','3','4'],exclude:['4']},[{id:'2'}]),['5','3'])});
