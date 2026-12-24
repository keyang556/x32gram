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
