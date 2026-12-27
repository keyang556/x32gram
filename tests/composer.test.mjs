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

import {createComposerDrafts} from '../src/composer-draft.mjs';
import {clearComposeStyles,applyComposeFormat,buildTelegramEntities,deriveEditedEntities,remapComposeEntities,snapshotEntities,getEditEntities} from '../src/composer-entities.mjs';
import {demoAdapter} from '../src/demo.js';
import {Api} from 'teleproto';
const bold=(offset,length)=>({className:'MessageEntityBold',offset,length});
const spoiler=(offset,length)=>({className:'MessageEntitySpoiler',offset,length});
const link=(offset,length)=>({className:'MessageEntityTextUrl',offset,length,url:'https://example.invalid/link'});
test('ordinary draft/reply and edit stay independent per peer',()=>{
 const drafts=createComposerDrafts();drafts.save('a',{text:'unsent draft',replyTo:23,replyTarget:{id:23},entities:[bold(0,6)]});
 drafts.saveEdit('a',{text:'edited secret',id:80,entities:[spoiler(0,13)],baseText:'before'});
 drafts.save('b',{text:'other conversation'});
 assert.equal(drafts.read('a').text,'unsent draft');assert.equal(drafts.read('a').replyTo,23);
 drafts.save('a',{text:'remote draft updated'});assert.equal(drafts.readEdit('a').text,'edited secret');
 drafts.removeEdit('a');assert.equal(drafts.read('a').text,'remote draft updated');assert.equal(drafts.readEdit('a'),null);
 assert.equal(drafts.read('b').text,'other conversation');drafts.clear();assert.equal(drafts.read('a').text,'');
});
test('sequential text edits preserve style and remap untouched link, not changed hidden link target',()=>{
 const original='bold link end',first='😀 bold link end',second='😀 bold LINK end';
 const list=[bold(0,4),link(5,4)];
 assert.deepEqual(remapComposeEntities(original,first,list),[bold(3,4),link(8,4)]);
 assert.deepEqual(remapComposeEntities(first,second,remapComposeEntities(original,first,list)),[bold(3,4)]);
 assert.deepEqual(remapComposeEntities(original,'bOLD link end',list),list);
 assert.deepEqual(remapComposeEntities('linked','linXYZked',[link(0,6)]),[link(0,9)]);
});
test('edited formatting preserves exact original metadata and protects changed spoiler text',()=>{
 const base='bold link secret',raw=[bold(0,4),link(5,4),spoiler(10,6)];
 assert.deepEqual(deriveEditedEntities({originalText:base,originalEntities:raw,newText:base}),raw);
 const changed=deriveEditedEntities({originalText:base,originalEntities:raw,newText:base+'!',expectedText:base,expectedEntities:raw});
 assert.ok(changed.some(x=>x.className==='MessageEntitySpoiler'&&x.offset===0&&x.length===base.length+1));
 assert.ok(changed.some(x=>x.className==='MessageEntityTextUrl'&&x.url===raw[1].url));
 assert.throws(()=>deriveEditedEntities({originalText:base,originalEntities:raw,newText:base,expectedText:'stale text',expectedEntities:[]}),/COMPOSER_EDIT_CHANGED/);
 assert.throws(()=>deriveEditedEntities({originalText:base,originalEntities:raw,newText:base,expectedText:base,expectedEntities:[]}),/COMPOSER_EDIT_CHANGED/);
 assert.ok(deriveEditedEntities({originalText:base,originalEntities:raw,newText:base,entities:[]}).some(x=>x.className==='MessageEntitySpoiler'&&x.length===base.length));
});
test('apply formatting to selection uses exact UTF-16 ranges, merges overlaps and refuses split surrogate',()=>{
 const text='😀 abc';assert.equal(applyComposeFormat(text,[],'MessageEntityBold',0,1),null);
 assert.deepEqual(applyComposeFormat(text,[bold(3,2)],'MessageEntityBold',4,6),[bold(3,3)]);
 assert.throws(()=>snapshotEntities(text,[{className:'Anything',offset:0,length:2}]),/COMPOSER_FORMAT_UNSUPPORTED/);
 assert.throws(()=>snapshotEntities(text,[bold(1,1)]),/COMPOSER_FORMAT_UNSUPPORTED/);
 for(const e of buildTelegramEntities(Api,text,[bold(0,2),{className:'MessageEntityCustomEmoji',offset:0,length:2,documentId:'123'}]))assert.ok(e.getBytes().length>0);
});
test('demo sends and edits formatting while hiding spoiler URLs and data from read models',async()=>{
 const demo=demoAdapter(),text='bold concealed';
 const sent=await demo.send('2',text,null,null,undefined,undefined,{entities:[bold(0,4),spoiler(5,9)]});
 assert.ok(!sent.text.includes('concealed'));assert.ok(!JSON.stringify(sent).includes('concealed'));
 assert.deepEqual(getEditEntities(sent,text),[bold(0,4),spoiler(5,9)]);
 const updated=await demo.edit('2',sent.id,text+'!',{expectedText:text,expectedEntities:[bold(0,4),spoiler(5,9)],keepSpoiler:true});
 assert.equal(updated.text,'[spoiler]');assert.ok(getEditEntities(updated,text+'!').some(e=>e.className==='MessageEntityBold'));
});

test('clearing selected ordinary styles never removes spoiler or hidden URL',()=>{
 const entities=[bold(0,8),spoiler(1,5),link(3,3)];
 assert.deepEqual(clearComposeStyles('abcdefgh',entities,2,6),[bold(0,2),spoiler(1,5),link(3,3),bold(6,2)]);
});
