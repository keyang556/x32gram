import test from 'node:test';
import assert from 'node:assert/strict';
import {shortcutCommand,adjacentChat} from '../src/shortcuts.mjs';
import {demoAdapter} from '../src/demo.js';
test('Telegram shortcuts respect IME/modal/inputs and leave browser tab commands alone',()=>{
 assert.equal(shortcutCommand({key:'0',ctrlKey:true}),'saved');
 assert.equal(shortcutCommand({key:'0',metaKey:true}),'saved');
 assert.equal(shortcutCommand({key:'9',ctrlKey:true}),'archive');
 assert.equal(shortcutCommand({key:'F',ctrlKey:true}),'filter');
 assert.equal(shortcutCommand({key:'ArrowUp',altKey:true}),'previousChat');
 assert.equal(shortcutCommand({key:'ArrowUp',altKey:true},{inInput:true}),null);
 assert.equal(shortcutCommand({key:'0',ctrlKey:true,isComposing:true}),null);
 assert.equal(shortcutCommand({key:'0',ctrlKey:true},{inModal:true}),null);
 assert.equal(shortcutCommand({key:'1',ctrlKey:true}),null);
 assert.equal(shortcutCommand({key:'Tab',ctrlKey:true}),null);
 assert.equal(shortcutCommand({key:'ArrowDown'}),null);
});
test('chat navigation stays within list; simulated forwarding opens Saved Messages',async()=>{
 assert.equal(adjacentChat([{id:'1'},{id:'2'}],'1',1),'2');
 assert.equal(adjacentChat([{id:'1'},{id:'2'}],'1',-1),'1');
 const a=demoAdapter(),saved=await a.savedDialog();assert.equal(saved.isSelf,true);
 assert.equal((await a.dialogs(50,1))[0].id,'4');
 assert.equal((await a.dialogs(50,0)).length,3);
 await a.setPinned('1',true);assert.equal((await a.dialogs())[0].pinned,true);
 await a.setArchived('1',true);assert.equal((await a.dialogs(50,1)).some(d=>d.id==='1'),true);await a.setArchived('1',false);
 const list=await a.messages('1');await a.forwardToSaved('1',list.at(-1).id);
 assert.equal((await a.messages(saved.id)).at(-1).text,list.at(-1).text);
});
