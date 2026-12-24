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

import {missingFolderPeerIds,scanDialogBatches,folderNeedsScan,FOLDER_SYNC_BATCH_LIMIT} from '../src/chat-folders.mjs';
test('Explicit folder peers outside loaded pagination are requested once, excluding denied peers',()=>{assert.deepEqual(missingFolderPeerIds({pinned:['5','2'],include:['5','3','4'],exclude:['4']},[{id:'2'}]),['5','3'])});

test('A progressive full scan advances through normal and archived folders without restarting the first page',async()=>{
 const calls=[];
 const rows=Array.from({length:270},(_,i)=>({id:String(i+1),archived:i>=180,type:i%4===0?'user':i%4===1?'group':i%4===2?'channel':'user',isContact:i%4===0,bot:i%4===3,lastDate:500-i,unread:i%5===0?1:0}));
 const source=async function*(folder){calls.push(folder);for(const d of rows.filter(d=>!!d.archived===(folder===1)))yield d;};
 const iterator=scanDialogBatches(source,{batchSize:50}),loaded=[];
 const initial=await iterator.next();loaded.push(...initial.value);assert.equal(loaded.length,50);assert.deepEqual(calls,[0]);
 const folder={contacts:true,pinned:['267'],include:['223'],exclude:['1'],excludeArchived:false};
 assert.deepEqual(missingFolderPeerIds(folder,loaded),['267','223']);
 // Resume on the same iterator, not a fresh getDialogs(larger limit).
 for await(const batch of iterator)loaded.push(...batch);
 assert.deepEqual(calls,[0,1]);assert.equal(loaded.length,270);
 const filtered=sortedFolderDialogs(folder,loaded);
 assert.equal(filtered[0].id,'267');assert.ok(filtered.some(d=>d.id==='223'&&d.archived));assert.ok(filtered.some(d=>d.id==='261'));assert.ok(!filtered.some(d=>d.id==='1'));
 assert.equal(filtered.length,69);
 assert.equal(folderNeedsScan(folder),true);assert.equal(folderNeedsScan({shared:true,contacts:true}),false);assert.equal(folderNeedsScan({pinned:['1'],include:['2']}),false);
 assert.ok(FOLDER_SYNC_BATCH_LIMIT>0&&FOLDER_SYNC_BATCH_LIMIT<=30);
});
test('Official Telegram Desktop folder criteria distinguish archived muted mentions, bot/contact/self and read reactions',()=>{
 const f={contacts:true,groups:true,excludeRead:true,excludeMuted:true};
 assert.equal(folderIncludes(f,{id:'1',type:'group',muted:true,unreadMentions:1,archived:false}),true);
 assert.equal(folderIncludes(f,{id:'1',type:'group',muted:true,unreadMentions:1,archived:true}),false);
 assert.equal(folderIncludes(f,{id:'2',type:'group',unread:0,unreadReactions:1}),false);
 assert.equal(folderIncludes(f,{id:'3',type:'user',isSelf:true,unread:1}),false);
 assert.equal(folderIncludes({...f,include:['3']},{id:'3',type:'user',isSelf:true}),true);
 assert.equal(folderIncludes(f,{id:'4',type:'user',isContact:true,bot:true,unread:1}),false);
 assert.equal(folderIncludes(f,{id:'5',type:'group',community:true,unread:1}),false);
});

test("Offline Personal sample includes all private sample chats and no group",async()=>{const a=demoAdapter(),folders=await a.folders(),rows=[];for await(const batch of a.scanDialogs())rows.push(...batch);assert.deepEqual(sortedFolderDialogs(folders[0],rows).map(d=>d.id).sort(),["2","3","5","6"]);});
