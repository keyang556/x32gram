import test from 'node:test';
import assert from 'node:assert/strict';
import {messageTabIndex,applyMessageTabStops,orderMessageControls} from '../src/message-focus.mjs';
test('Desktop roving selected message; mobile retains controls',()=>{
 assert.equal(messageTabIndex(),-1);assert.equal(messageTabIndex({selected:true}),0);assert.equal(messageTabIndex({mobile:true}),0);
 const controls=[{},{},{}],row={querySelectorAll:()=>controls};applyMessageTabStops(row,{selected:false});assert.ok(controls.every(x=>x.tabIndex===-1));applyMessageTabStops(row,{selected:true});assert.ok(controls.every(x=>x.tabIndex===0));applyMessageTabStops(row,{mobile:true});assert.ok(controls.every(x=>x.tabIndex===0));
});
test('Options follow all independent controls',()=>{
 const primary={},options={},download={},link={};const items=[primary,options,download,link];Object.defineProperty(options,'nextElementSibling',{get:()=>items[items.indexOf(options)+1]});const row={querySelector:()=>options,insertBefore(x,b){items.splice(items.indexOf(x),1);items.splice(items.indexOf(b),0,x)}};orderMessageControls(row);assert.deepEqual(items,[primary,download,link,options]);orderMessageControls(row);assert.deepEqual(items,[primary,download,link,options]);
});

test('chat navigation does not declare repeated key shortcuts or long shortcut descriptions',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../static/index.html',import.meta.url),'utf8');
 const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 assert.ok(!html.includes('aria-keyshortcuts'));
 assert.ok(!app.includes('aria-keyshortcuts'));
 assert.doesNotMatch(html,/<(?:ul|ol)[^>]+id="(?:chatList|history)"[^>]+aria-describedby/);
 assert.match(html,/<dialog id="helpDialog"[\s\S]*Delete 鍵/);
 assert.match(app,/deleteShortcut\(e\)/);
});
