import test from 'node:test';
import assert from 'node:assert/strict';
import {sponsorLink} from '../src/sponsor-link.mjs';
test('every opening of a sponsored link is reported once, and asks first outside Telegram',t=>{
 globalThis.document={createElement:()=>new EventTarget()};t.after(()=>{delete globalThis.document;});
 const open=(url,type,button=0)=>{
  const log=[],[link]=sponsorLink(x=>x,{url,buttonText:'Visit'},{onClick:()=>log.push('click'),review:({url,label},opener)=>{assert.equal(opener,link);log.push('ask '+label+' '+url);}});
  const event=Object.assign(new Event(type,{cancelable:true}),{button});link.dispatchEvent(event);
  return [...log,event.defaultPrevented?'stopped':'opens'];
 };
 for(const [type,button] of [['click',0],['auxclick',1]]){
  assert.deepEqual(open('https://example.org/',type,button),['click','ask Visit https://example.org/','stopped']);
  assert.deepEqual(open('https://t.me/x',type,button),['click','opens']);
 }
 assert.deepEqual(open('https://example.org/','auxclick',2),['opens']);
 for(const url of ['javascript:alert(1)','https://user:pass@example.org/',''])assert.deepEqual(sponsorLink(x=>x,{url},{}),[]);
});
