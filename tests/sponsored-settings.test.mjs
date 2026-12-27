import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {createSponsoredAccountAdapter} from '../src/sponsored-settings.mjs';
import {demoAdapter} from '../src/demo.js';
const fake=({premium=true,enabled=false,id='123',apply=true}={})=>{
 let attempts=0;
 const client={invoke:async r=>{
  if(r instanceof Api.users.GetFullUser)return {fullUser:{id,sponsoredEnabled:enabled},users:[{className:'User',id,premium}]};
  if(r instanceof Api.account.ToggleSponsoredMessages){attempts++;if(apply)enabled=r.enabled;return true;}
  throw Error('unexpected');
 }};
 return {api:createSponsoredAccountAdapter({client,Api,selfId:'123'}),attempts:()=>attempts};
};
test('reads actual Premium preference and verifies server-side toggle',async()=>{
 const f=fake();assert.deepEqual(await f.api.getSponsoredSetting(),{eligible:true,enabled:false});
 assert.equal(f.attempts(),0);assert.deepEqual(await f.api.setSponsoredSetting(true),{eligible:true,enabled:true});assert.equal(f.attempts(),1);
 await f.api.setSponsoredSetting(true);assert.equal(f.attempts(),1);
});
test('free account always shows official ads, never invokes toggle',async()=>{
 const f=fake({premium:false});assert.deepEqual(await f.api.getSponsoredSetting(),{eligible:false,enabled:true});
 await assert.rejects(()=>f.api.setSponsoredSetting(false),/PREMIUM_REQUIRED/);assert.equal(f.attempts(),0);
});
test('wrong identity or unconfirmed readback cannot report success',async()=>{
 await assert.rejects(()=>fake({id:'999'}).api.getSponsoredSetting(),/UNVERIFIED/);
 const f=fake({apply:false});await assert.rejects(()=>f.api.setSponsoredSetting(true),/UNVERIFIED/);assert.equal(f.attempts(),1);
});
test('demo preference remains local to each synthetic session',async()=>{
 const a=demoAdapter(),b=demoAdapter();assert.deepEqual(await a.getSponsoredSetting(),{eligible:true,enabled:false});
 await a.setSponsoredSetting(true);assert.equal((await a.getSponsoredSetting()).enabled,true);assert.equal((await b.getSponsoredSetting()).enabled,false);
});
