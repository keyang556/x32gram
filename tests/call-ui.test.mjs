import assert from 'node:assert/strict';
import test from 'node:test';
import {callControls,isOngoingCall,demoCallController,callShortcut} from '../src/calls/ui.mjs';
import {CALL_EMOJI_TABLE,callFingerprint} from '../src/calls/emoji-table.mjs';
test('Call UI gates accept/decline, mute, hangup, dismiss by call state',()=>{
 assert.equal(callControls('incoming').incoming,true);assert.equal(callControls('incoming').mute,false);assert.equal(callControls('active').mute,true);assert.equal(callControls('dialing').hangup,true);assert.equal(callControls('error').dismiss,true);assert.equal(isOngoingCall('ended'),false);
});
test('Telegram verification emoji order, exact four symbols and localized names',()=>{
 assert.equal(CALL_EMOJI_TABLE.length,333);assert.equal(CALL_EMOJI_TABLE[0][0],'😉');assert.equal(CALL_EMOJI_TABLE.at(-1)[0],'🔷');
 for(const locale of ['zh-Hant','en','zh-Hans','es','ru','uk'])assert.ok(callFingerprint([0,10,320,332],locale).every(x=>x.name&&x.symbol));
 assert.equal(callFingerprint([0,1,2,333],'en'),null);assert.equal(callFingerprint([0,1,2],'en'),null);
});
test('Offline demo call does not simulate enabled calls until explicit opt-in',async()=>{
 const calls=demoCallController(()=> 'Test contact');let state;calls.subscribe(s=>state=s);
 assert.equal(state.enabled,false);assert.equal(calls.canDial('3'),false);calls.setEnabled(true);assert.equal(calls.canDial('3'),true);assert.equal(calls.canDial('1'),false);
 calls.simulateIncoming();assert.equal(state.phase,'incoming');calls.decline();assert.equal(state.phase,'ended');
 calls.simulateIncoming();calls.accept();assert.equal(state.phase,'connecting');await new Promise(r=>setTimeout(r,400));assert.equal(state.phase,'active');assert.equal(state.remoteStream,null);calls.setMuted(true);assert.equal(state.muted,true);calls.hangup();assert.equal(state.phase,'ended');calls.destroy();
});

test("Call shortcuts match the author NVDA add-on, only when relevant",()=>{assert.equal(callShortcut({key:"y",altKey:true},"incoming"),"accept");assert.equal(callShortcut({key:"n",altKey:true},"incoming"),"decline");assert.equal(callShortcut({key:"n",altKey:true},"active"),"hangup");assert.equal(callShortcut({key:"a",altKey:true},"active"),"mute");assert.equal(callShortcut({key:"y",altKey:true},"idle"),null);assert.equal(callShortcut({key:"y",altKey:true,isComposing:true},"incoming"),null);assert.equal(callShortcut({key:"y",altKey:true},"incoming",{modal:true}),null);});
