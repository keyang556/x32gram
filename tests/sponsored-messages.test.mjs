import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {createSponsoredMessages,SPONSOR_CACHE_MS} from '../src/sponsored-messages.mjs';
const fixture=(answer=()=>({messages:[{randomId:Buffer.from([1])}]}))=>{
 const sent=[],clock={now:0};
 const client={invoke:async r=>{assert.ok(r.getBytes().length);sent.push(r);return answer(r);}};
 const api=createSponsoredMessages({client,Api,peer:id=>new Api.InputPeerChannel({channelId:BigInt(id),accessHash:1n}),now:()=>clock.now});
 return {api,sent,clock,names:()=>sent.map(r=>r.className)};
};
test('sponsored messages are kept for five minutes per chat',async()=>{
 const f=fixture(),first=await f.api.sponsors('5');
 f.clock.now=SPONSOR_CACHE_MS-1;assert.equal(await f.api.sponsors('5'),first);assert.equal(f.sent.length,1);
 await f.api.sponsors('6');assert.equal(f.sent.length,2);
 f.clock.now=SPONSOR_CACHE_MS;assert.notEqual(await f.api.sponsors('5'),first);assert.equal(f.sent.length,3);
});
test('a failed request is not kept, and clearing drops an answer on its way',async()=>{
 let fail=true;const f=fixture(()=>{if(fail)throw Error('offline');return {messages:[]};});
 await assert.rejects(f.api.sponsors('5'),/offline/);fail=false;assert.deepEqual(await f.api.sponsors('5'),[]);
 f.api.clear();const early=f.api.sponsors('5');f.api.clear();await early;await f.api.sponsors('5');assert.equal(f.sent.length,4);
});
test('a view is reported once per ad, again only after a failure',async()=>{
 let fail=true;const f=fixture(()=>{if(fail)throw Error('offline');return true;}),ad={randomId:Buffer.from([1])};
 await assert.rejects(f.api.viewSponsor(ad),/offline/);fail=false;
 await f.api.viewSponsor(ad);await f.api.viewSponsor(ad);await f.api.clickSponsor(ad);
 assert.deepEqual(f.names(),['messages.ViewSponsoredMessage','messages.ViewSponsoredMessage','messages.ClickSponsoredMessage']);
});
