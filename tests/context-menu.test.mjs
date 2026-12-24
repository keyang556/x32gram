import test from 'node:test';
import assert from 'node:assert/strict';
import {contextMenuShortcut,keyboardContextMenuEvent} from '../src/context-menu.mjs';
test('only keyboard context commands are intercepted, without IME or extra modifiers',()=>{
 assert.equal(contextMenuShortcut({key:'F10',shiftKey:true}),true);
 assert.equal(contextMenuShortcut({key:'ContextMenu'}),true);
 assert.equal(contextMenuShortcut({key:'F10'}),false);
 for(const patch of [{ctrlKey:true},{altKey:true},{metaKey:true},{isComposing:true},{keyCode:229}]){
  assert.equal(contextMenuShortcut({key:'F10',shiftKey:true,...patch}),false);
 }
 assert.equal(keyboardContextMenuEvent({pointerType:''}),true);
 assert.equal(keyboardContextMenuEvent({detail:0,button:0}),true);
 assert.equal(keyboardContextMenuEvent({pointerType:'mouse',button:2}),false);
 assert.equal(keyboardContextMenuEvent({detail:0,button:2}),false);
});
