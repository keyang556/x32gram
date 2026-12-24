import test from 'node:test';
import assert from 'node:assert/strict';
import {canSubmitMessage} from '../src/composer.mjs';
test('Send availability follows content, editing mode and busy state',()=>{
 assert.equal(canSubmitMessage(),false);
 assert.equal(canSubmitMessage({text:' \n　'}),false);
 assert.equal(canSubmitMessage({text:'hello'}),true);
 assert.equal(canSubmitMessage({file:{size:2}}),true);
 assert.equal(canSubmitMessage({text:'hello',file:{size:0}}),false);
 assert.equal(canSubmitMessage({text:'hello',busy:true}),false);
 assert.equal(canSubmitMessage({text:'x',ready:false}),false);
 assert.equal(canSubmitMessage({file:{size:1},editing:true}),false);
 assert.equal(canSubmitMessage({text:'edited',editing:true}),true);
});
