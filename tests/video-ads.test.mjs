import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {createVideoAds} from '../src/video-ads.mjs';
import {createSponsoredMessages} from '../src/sponsored-messages.mjs';
const ad=id=>({id,minDisplayDuration:5,maxDisplayDuration:10});
const play=(ads,seconds)=>{for(let i=0;i<seconds;i++)ads.advance(1);return [ads.current()?.id??null,ads.canHide()];};
test('ads follow the example in the Telegram documentation, in seconds of playback',()=>{
 const ads=createVideoAds({messages:[ad(1),ad(2)],startDelay:5,betweenDelay:10});
 assert.deepEqual(play(ads,4),[null,false]);assert.deepEqual(play(ads,1),[1,false]);
 assert.deepEqual(play(ads,4),[1,false]);assert.deepEqual(play(ads,1),[1,true]);
 assert.deepEqual(play(ads,5),[null,false]);assert.deepEqual(play(ads,9),[null,false]);assert.deepEqual(play(ads,1),[2,false]);
 assert.deepEqual(play(ads,10),[null,false]);assert.deepEqual(play(ads,60),[null,false]);
});
test('hiding by hand starts the next delay, and stopping ends all ads',()=>{
 const ads=createVideoAds({messages:[ad(1),ad(2)],startDelay:0,betweenDelay:3});
 assert.deepEqual(play(ads,1),[1,false]);play(ads,5);ads.hide();
 assert.deepEqual(play(ads,2),[null,false]);assert.deepEqual(play(ads,1),[2,false]);
 ads.stop();assert.deepEqual(play(ads,20),[null,false]);assert.deepEqual(play(createVideoAds(),5),[null,false]);
});
test('video ads are asked for with the message, every time',async()=>{
 const sent=[],api=createSponsoredMessages({Api,peer:()=>new Api.InputPeerSelf(),client:{invoke:async r=>{sent.push(r.msgId);return sent.length===1?{startDelay:5,betweenDelay:10,messages:[ad(1)]}:{className:'messages.SponsoredMessagesEmpty'};}}});
 assert.deepEqual(await api.videoSponsors('5',42),{startDelay:5,betweenDelay:10,messages:[ad(1)]});
 assert.deepEqual(await api.videoSponsors('5',42),{startDelay:undefined,betweenDelay:undefined,messages:undefined});assert.deepEqual(sent,[42,42]);
});
