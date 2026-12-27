import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {createSponsorSettings,sponsorRows} from '../src/sponsor-settings.mjs';
import {demoAdapter} from '../src/demo.js';
const read=(premium,sponsoredEnabled)=>createSponsorSettings({Api,invoke:async request=>{
 assert.equal(request.className,'users.GetFullUser');assert.equal(request.id.className,'InputUserSelf');
 return {fullUser:{id:7n,sponsoredEnabled},users:[{id:8n,premium:!premium},{id:7n,premium}]};
}}).sponsorSettings();
test('only a Premium account can hide sponsored messages, and the account setting decides',async()=>{
 assert.deepEqual(await read(false,undefined),{canHide:false,shown:true});
 assert.deepEqual(await read(true,undefined),{canHide:true,shown:false});
 assert.deepEqual(await read(true,true),{canHide:true,shown:true});
});
test('the choice is saved at Telegram, and a refusal is an error',async()=>{
 const sent=[];let answer=true;
 const s=createSponsorSettings({Api,invoke:async r=>{sent.push([r.className,r.enabled]);return answer;}});
 await s.setSponsorsShown(false);await s.setSponsorsShown(true);
 assert.deepEqual(sent,[['account.ToggleSponsoredMessages',false],['account.ToggleSponsoredMessages',true]]);
 answer=false;await assert.rejects(s.setSponsorsShown(false),/SPONSOR_SETTING_NOT_SAVED/);
});
test('demo keeps the choice, and every text has all six languages',async()=>{
 const a=demoAdapter();await a.setSponsorsShown(false);
 assert.deepEqual(await a.sponsorSettings(),{canHide:true,shown:false});
 for(const row of sponsorRows.split('\n'))assert.equal(row.split('|').filter(Boolean).length,6,row);
});
