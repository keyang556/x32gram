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

import {composerFieldName} from '../src/composer-name.mjs';
import {t,setLocale,LANGUAGES} from '../src/i18n.mjs';
test('composer name announces chat recipient, reply AUTHOR only, editing state and fallback',()=>{
 setLocale('zh-Hant');
 assert.equal(composerFieldName({chatName:'群組'},t),'傳訊息給 群組');
 assert.equal(composerFieldName({chatName:'群組',replying:true,replySender:'小明'},t),'回覆 小明');
 assert.equal(composerFieldName({chatName:'群組',replying:true},t),'回覆');
 assert.equal(composerFieldName({chatName:'群組',editing:true},t),'正在編輯，傳訊息給 群組');
 for(const {code} of LANGUAGES){setLocale(code);const normal=composerFieldName({chatName:'Alice'},t),reply=composerFieldName({chatName:'Team',replying:true,replySender:'Bob'},t);assert.ok(normal.includes('Alice'));assert.ok(reply.includes('Bob')&&!reply.includes('Team'));assert.ok(!normal.includes('{name}'))}
 setLocale('zh-Hant');
});
