import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {normalizeMessageSpoilers,spoilerRanges,publicMessageText,revealMessageText,ownEditText,editedSpoilerRanges} from '../src/message-spoilers.mjs';
import {messageLinks} from '../src/message-links.mjs';
import {messageSummary} from '../src/message-summary.mjs';
import {normalizeRichMessage,richMessageText} from '../src/rich-message.mjs';
import {projectTakeoutMessage} from '../src/telegram-export.mjs';
import {demoAdapter} from '../src/demo.js';
import {setLocale,t} from '../src/i18n.mjs';
const entity=(offset,length)=>new Api.MessageEntitySpoiler({offset,length});

test('overlapping UTF-16 spoiler entities redact text and keep model serialization safe',()=>{
 const raw='A😀 beautiful ending Z',entities=[entity(2,4),entity(5,6),entity(11,5)];
 const m=normalizeMessageSpoilers(raw,entities);
 assert.deepEqual(m.spoiler.ranges,[[1,16]]);
 assert.equal(m.text,'A[spoiler]ding Z');
 assert.equal(revealMessageText(m.spoiler),raw);
 assert.ok(!JSON.stringify(m).includes('beautiful'));
 setLocale('en');
 assert.equal(publicMessageText(m,t),'A[Hidden spoiler text]ding Z');
 assert.ok(!messageSummary({...m,date:0},{type:'user'}).includes('beautiful'));
 setLocale('zh-Hant');
});

test('malformed ranges fail closed rather than revealing a secret',()=>{
 for(const invalid of [entity(-1,2),entity(0,999),entity(2,0),{className:'MessageEntitySpoiler',offset:NaN,length:3}]){
  assert.deepEqual(spoilerRanges('secret',[invalid]),[[0,6]]);
  assert.equal(normalizeMessageSpoilers('secret',[invalid]).text,'[spoiler]');
 }
});

test('links entirely or partially within a spoiler are not exposed even as hidden URLs',()=>{
 const raw='😀 visible.example secret.example disguised other.example';
 const visible={className:'MessageEntityUrl',offset:raw.indexOf('visible'),length:'visible.example'.length};
 const secret={className:'MessageEntityUrl',offset:raw.indexOf('secret'),length:'secret.example'.length};
 const disguised={className:'MessageEntityTextUrl',offset:raw.indexOf('disguised'),length:'disguised'.length,url:'https://secret-target.example/'};
 const hidden=entity(raw.indexOf('secret')+3,raw.indexOf('disguised')+3-(raw.indexOf('secret')+3));
 const links=messageLinks(raw,[visible,secret,disguised,hidden]);
 assert.deepEqual(links,[{label:'visible.example',url:'https://visible.example/',host:'visible.example'}]);
 assert.ok(!JSON.stringify(links).includes('secret-target'));
});

test('reply preview, exports and the own edit helper do not confuse hidden and original text',async()=>{
 const raw='safe SECRET',entities=[entity(5,6)],p=normalizeMessageSpoilers(raw,entities);
 const m={...p,id:1,sender:'Alice',date:0,out:false},reply={text:'reply',id:2,replyTo:1,date:0};
 assert.ok(!messageSummary(reply,{type:'group'},[m]).includes('SECRET'));
 assert.equal(ownEditText(m),null);
 assert.equal(ownEditText({...m,out:true}),raw);
 const projected=projectTakeoutMessage({className:'Message',id:1,peerId:{className:'PeerUser',userId:7},message:raw,entities,date:1},{expectedPeer:'user7'},new Map(),1);
 assert.equal(projected.text,'safe [spoiler]');assert.equal(projected.spoilerRedacted,true);
 assert.ok(!JSON.stringify(projected).includes('SECRET'));
 assert.deepEqual(editedSpoilerRanges({originalText:raw,entities,newText:raw}),[[5,11]]);
 assert.deepEqual(editedSpoilerRanges({originalText:raw,entities,newText:'other SECRET changed'}),[[0,20]]);
 assert.deepEqual(editedSpoilerRanges({originalText:'other',newText:'changed secret',keepSpoiler:true}),[[0,14]]);
 const demo=demoAdapter(),original=(await demo.messages('3'))[0];
 assert.ok(original.spoiler);assert.ok(!original.text.includes('Secret ending'));
 const updated=await demo.edit('3',original.id,'new secret',{keepSpoiler:true});
 assert.equal(updated.text,'[spoiler]');assert.equal(revealMessageText(updated.spoiler),'new secret');
});

test('a Rich Message URL surrounding a hidden spoiler is never exposed',()=>{
 const rich=normalizeRichMessage({className:'RichMessage',blocks:[{className:'PageBlockParagraph',text:{className:'TextUrl',url:'https://sensitive.example/hidden',text:{className:'TextConcat',texts:[{className:'TextPlain',text:'Visible '},{className:'TextSpoiler',text:{className:'TextPlain',text:'secret'}}]}}}]});
 assert.equal(rich.links.length,0);assert.ok(!JSON.stringify(rich).includes('sensitive.example'));assert.ok(!richMessageText(rich).includes('secret'));
});
