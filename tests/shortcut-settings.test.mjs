import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultShortcuts,normalizeShortcuts,shortcutFromEvent} from '../src/shortcut-settings.mjs';
test('navigation rebindings are unique, safe, and respect modal and input focus',()=>{
 const d=defaultShortcuts();
 assert.equal(shortcutFromEvent({key:'0',ctrlKey:true},d),'saved');
 assert.equal(shortcutFromEvent({key:'ArrowUp',ctrlKey:true,shiftKey:true},d),'previousFolder');
 const m=normalizeShortcuts({...d,saved:'Primary+Shift+1',archive:''});
 assert.equal(shortcutFromEvent({key:'1',ctrlKey:true,shiftKey:true},m),'saved');
 assert.equal(shortcutFromEvent({key:'!',code:'Digit1',ctrlKey:true,shiftKey:true},m),'saved');
 assert.equal(shortcutFromEvent({key:'1',ctrlKey:true,shiftKey:true},m,{inInput:true}),null);
 assert.equal(shortcutFromEvent({key:'0',ctrlKey:true},m),null);
 assert.equal(shortcutFromEvent({key:'9',ctrlKey:true},m),null);
 assert.equal(shortcutFromEvent({key:'1',ctrlKey:true,shiftKey:true,isComposing:true},m),null);
 assert.equal(shortcutFromEvent({key:'1',ctrlKey:true,shiftKey:true},m,{inModal:true}),null);
 assert.deepEqual(normalizeShortcuts({...d,saved:d.archive}),d);
 assert.deepEqual(normalizeShortcuts({...d,saved:'x'}),d);
});
