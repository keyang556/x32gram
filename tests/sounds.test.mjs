import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SOUND_SCHEMES,SOUND_OPTIONS,SOUND_EVENTS,soundPreset,validSoundChoice,normalizeSoundSettings,createSoundPlayer} from '../src/sounds.mjs';
test('Audio files exist and sound settings default safely',()=>{
 assert.deepEqual(normalizeSoundSettings({scheme:'bad',volume:9}),{scheme:'telegram',volume:1,choices:soundPreset('telegram')});
 assert.deepEqual(normalizeSoundSettings(),{scheme:'telegram',volume:.45,choices:soundPreset('telegram')});
 for(const paths of Object.values(SOUND_OPTIONS))for(const path of Object.values(paths))assert.ok(fs.statSync(new URL('../static/'+path,import.meta.url)).size>44);
});
test('Sound selection, incoming throttle, preview and off behavior',async()=>{
 let now=0,plays=[];
 class FakeAudio{constructor(path){this.path=path;}pause(){this.paused=true;}async play(){plays.push([this.path,this.volume]);}}
 const player=createSoundPlayer({AudioClass:FakeAudio,clock:()=>now});
 assert.ok(await player.play('sent'));assert.match(plays[0][0],/telegram\/sent.wav$/);
 assert.ok(await player.play('received'));assert.equal(await player.play('notification'),false);
 now=600;assert.ok(await player.play('notification'));assert.match(plays.at(-1)[0],/notification.mp3$/);
 player.configure({scheme:'minimal',volume:.2});assert.ok(await player.play('received',{preview:true}));assert.deepEqual(plays.at(-1),['./sounds/x32/received.wav',.2]);
 player.configure({scheme:'off'});assert.equal(await player.play('sent'),false);
});

test('Call cues match official states, preserve connection cue, ignore duplicate updates',async()=>{
 const {callCueForTransition}=await import('../src/sounds.mjs');
 assert.equal(callCueForTransition('idle','incoming'),'incoming');
 assert.equal(callCueForTransition('idle','dialing'),'outgoing');
 assert.equal(callCueForTransition('dialing','ringing'),'outgoing');
 assert.equal(callCueForTransition('ringing','connecting'),'connecting');
 assert.equal(callCueForTransition('connecting','active'),undefined);
 assert.equal(callCueForTransition('active','active'),undefined);
 assert.equal(callCueForTransition('active','ended'),'end');
 assert.equal(callCueForTransition('ringing','ended','busy'),'busy');
 assert.equal(callCueForTransition('connecting','error'),'error');
 assert.equal(callCueForTransition('ended','idle'),null);
});
test('Call loops do not restart or overlap messages, stop on transition or preference changes',async()=>{
 const all=[],watches=new Map();let seq=0;
 class FakeAudio{constructor(path){this.path=path;all.push(this)}pause(){this.paused=true}async play(){this.played=true}}
 const p=createSoundPlayer({AudioClass:FakeAudio,setIntervalFn:fn=>{watches.set(++seq,fn);return seq},clearIntervalFn:id=>watches.delete(id)});
 let allowed=true;
 p.setCallCue('incoming',{allowed:()=>allowed});assert.equal(all.length,1);assert.equal(all[0].loop,true);
 p.setCallCue('incoming');assert.equal(all.length,1);
 assert.equal(await p.play('notification'),false);
 allowed=false;[...watches.values()][0]();assert.ok(all[0].paused);
 allowed=true;[...watches.values()][0]();assert.equal(all.length,2);
 p.configure({scheme:'minimal',volume:.25});assert.ok(all[1].paused);assert.match(all[2].path,/x32\/call_incoming.wav/);assert.equal(all[2].volume,.25);
 p.setCallCue('connecting');assert.ok(all[2].paused);assert.equal(watches.size,0);assert.equal(all[3].loop,false);
 all[3].onended();p.setCallCue('end');assert.match(all[4].path,/call_end.wav/);
 p.configure({scheme:'off'});assert.ok(all[4].paused);p.setCallCue('outgoing');assert.equal(all.length,5);p.stopCall();assert.equal(watches.size,0);
});
test('Autoplay rejection does not retry continuously; explicit retry and teardown',async()=>{
 let tries=0,watch,blocked=[];
 class FakeAudio{pause(){}async play(){if(++tries===1)throw Error('NotAllowedError')}}
 const p=createSoundPlayer({AudioClass:FakeAudio,setIntervalFn:fn=>{watch=fn;return 1},clearIntervalFn:()=>{watch=null}});
 p.setCallCue('incoming',{onBlocked:b=>blocked.push(b)});await new Promise(r=>setImmediate(r));
 assert.equal(tries,1);assert.equal(blocked.at(-1),true);
 watch();watch();assert.equal(tries,1);assert.equal(await p.retryCall(),true);assert.equal(tries,2);
 p.stopCall();assert.equal(watch,null);assert.equal(blocked.at(-1),false);
});
test('Event choices list real platform assets only and migrate older profiles',()=>{
 const choices=soundPreset('telegram');
 assert.equal(choices.sent,'android');assert.equal(choices.notification,'desktop');
 assert.equal(choices.call_outgoing,'desktop');assert.equal(choices.call_error,'desktop');
 assert.equal(validSoundChoice('sent','desktop'),false);
 assert.equal(validSoundChoice('call_incoming','android'),false);
 assert.equal(validSoundChoice('notification','android'),false);
 assert.equal(validSoundChoice('call_outgoing',['android']),false);
 assert.equal(normalizeSoundSettings({scheme:'minimal'}).scheme,'x32');
 assert.ok(SOUND_EVENTS.every(e=>normalizeSoundSettings({scheme:'minimal'}).choices[e]===(validSoundChoice(e,'x32')?'x32':e==='call_connected'?'off':'inherit')));
 const mixed=normalizeSoundSettings({choices:{...choices,call_busy:'android',sent:'off',received:'x32'}});
 assert.equal(mixed.scheme,'custom');assert.equal(mixed.choices.call_busy,'android');
 const repaired=normalizeSoundSettings({scheme:'x32',choices:{...mixed.choices,call_busy:'removed-id',received:'minimal',call_incoming:'android'}});assert.equal(repaired.choices.call_busy,'desktop');assert.equal(repaired.choices.received,'x32');assert.equal(repaired.choices.call_incoming,'desktop');assert.equal(repaired.choices.sent,'off');
 assert.equal(mixed.choices.sent,'off');assert.equal(mixed.choices.received,'x32');
});
test('Mixed messages, Android connecting loop and busy cadence, independent Off',async()=>{
 const all=[];let stopBusy,seq=0;
 class FakeAudio {constructor(path){this.path=path;all.push(this)}pause(){this.paused=true}async play(){}}
 const p=createSoundPlayer({AudioClass:FakeAudio,setIntervalFn:()=>++seq,clearIntervalFn:()=>{},setTimeoutFn:(fn,ms)=>{assert.equal(ms,1500);stopBusy=fn;return 1},clearTimeoutFn:()=>{}});
 p.configure({choices:{...soundPreset('telegram'),sent:'off',received:'x32',call_connecting:'android',call_busy:'android'}});
 assert.equal(await p.play('sent'),false);
 await p.play('received',{preview:true});assert.match(all.at(-1).path,/x32\/received.wav/);
 p.setCallCue('connecting');assert.equal(all.at(-1).loop,true);assert.match(all.at(-1).path,/android\/voip_connecting.mp3/);
 const connecting=all.at(-1);p.finishConnecting();assert.equal(connecting.paused,true);
 p.setCallCue('busy');await new Promise(r=>setImmediate(r));const busy=all.at(-1);
 assert.equal(busy.loop,true);assert.match(busy.path,/android\/voip_busy.mp3/);stopBusy();assert.ok(busy.paused);
 p.stopCall();
});
test('Per-event source aliases deduplicate identical official sound files',async()=>{
 const {resolveSoundChoice,soundOptionLabel,canonicalSoundId}=await import('../src/sounds.mjs');
 assert.equal(canonicalSoundId('old',{old:'older',older:'x32'}),'x32');assert.equal(canonicalSoundId('a',{a:'b',b:'a'}),undefined);
 assert.equal(resolveSoundChoice('sent','unigram'),'webk');assert.equal(resolveSoundChoice('sent','tgx'),'android');
 assert.equal(resolveSoundChoice('call_incoming','unigram'),'desktop');
 assert.equal(resolveSoundChoice('call_connecting','ios'),'android');
 assert.equal(resolveSoundChoice('call_outgoing','ios'),'ios');
 assert.match(soundOptionLabel('sent','webk'),/Unigram/);
 const crypto=await import('node:crypto');
 for(const options of Object.values(SOUND_OPTIONS)){
  const hashes=Object.values(options).map(path=>crypto.createHash('sha256').update(fs.readFileSync(new URL('../static/'+path,import.meta.url))).digest('hex'));
  assert.equal(new Set(hashes).size,hashes.length);
 }
});

test('x32 remains the canonical author scheme and label; legacy minimal resolves without resetting',async()=>{
 const {soundOptionLabel,canonicalSoundId}=await import('../src/sounds.mjs');
 assert.deepEqual(Object.keys(SOUND_SCHEMES),['telegram','x32','teepee','off','signal','nvgram','sona','element']);
 for(const event of SOUND_EVENTS.filter(e=>validSoundChoice(e,'x32'))){
  assert.equal(soundOptionLabel(event,'x32'),'x32');
  assert.match(SOUND_OPTIONS[event].x32,/^sounds\/x32\//);
 }
 assert.equal(canonicalSoundId('minimal'),'x32');
 assert.deepEqual(normalizeSoundSettings({scheme:'minimal',volume:.23}),normalizeSoundSettings({scheme:'x32',volume:.23}));
 assert.equal(fs.existsSync(new URL('../static/sounds/minimal',import.meta.url)),false);
});

test('Teepee preset has all ten original functional cues and explicit contextual inheritance',async()=>{
 const {CONTEXT_SOUND_EVENTS,soundPath,incomingSoundEvent,outgoingSoundEvent,soundChoiceIds}=await import('../src/sounds.mjs');
 const preset=normalizeSoundSettings({scheme:'teepee'});
 assert.equal(preset.scheme,'teepee');
 const used=new Set(SOUND_EVENTS.filter(e=>preset.choices[e]==='teepee').map(e=>soundPath(preset,e)));
 assert.equal(used.size,10);
 assert.equal(preset.choices.call_busy,'desktop');assert.equal(preset.choices.typing,'off');
 assert.equal(incomingSoundEvent(preset,{type:'group',reply:true,foreground:false}),'group_received');
 assert.equal(incomingSoundEvent(preset,{type:'channel',reply:true,foreground:true}),'channel_received');
 assert.equal(incomingSoundEvent(preset,{type:'user',reply:true,foreground:false}),'reply_received');
 assert.equal(outgoingSoundEvent(preset,true),'reply_sent');
 const legacyChoices=Object.fromEntries(Object.entries(soundPreset('telegram')).filter(([k])=>!Object.hasOwn(CONTEXT_SOUND_EVENTS,k)));
 const old=normalizeSoundSettings({choices:legacyChoices});
 assert.equal(old.scheme,'telegram');assert.equal(old.choices.group_received,'inherit');
 assert.equal(incomingSoundEvent(old,{type:'group',foreground:false}),'notification');
 assert.equal(incomingSoundEvent(old,{type:'group',foreground:true}),'received');
 assert.equal(outgoingSoundEvent(old,true),'sent');
 assert.equal(soundPath(old,'group_received'),soundPath(old,'received'));
 const mixed=normalizeSoundSettings({choices:{...preset.choices,reply_sent:'inherit',group_received:'off'}});
 assert.equal(outgoingSoundEvent(mixed,true),'sent');assert.equal(soundPath(mixed,incomingSoundEvent(mixed,{type:'group'})),undefined);
 assert.deepEqual(soundChoiceIds('reply_sent'),['teepee','inherit','off']);
 const legacyOff=Object.fromEntries(Object.keys(legacyChoices).map(k=>[k,'off']));
 assert.equal(normalizeSoundSettings({choices:legacyOff}).scheme,'off');
 const {encodeSettings,decodeSettings}=await import('../src/settings-sync.mjs');
 const roundtrip=decodeSettings(encodeSettings({language:'en',layout:'mobile',entryFocus:'composer',sounds:{volume:.32,choices:mixed.choices}}));
 assert.deepEqual(roundtrip.sounds.choices,mixed.choices);
});

test('Signal / Element presets deduplicate equivalent cross-client source options and preserve old configurations',async()=>{
 const {soundPath,soundOptionLabel,resolveSoundChoice}=await import('../src/sounds.mjs');
 const signal=normalizeSoundSettings({scheme:'signal'}),element=normalizeSoundSettings({scheme:'element'});
 assert.equal(signal.scheme,'signal');assert.equal(element.scheme,'element');
 assert.equal(signal.choices.call_connected,'signal-android');
 assert.equal(element.choices.call_connected,'off');
 assert.equal(soundPath(signal,'call_outgoing'),'sounds/ios/voip_ringback.mp3');
 assert.equal(soundPath(signal,'call_connecting'),'sounds/ios/voip_ringback.mp3');
 assert.equal(soundPath(element,'notification'),'sounds/element/web_message.mp3');
 assert.equal(element.choices.call_end,'desktop');
 assert.equal(resolveSoundChoice('call_busy','signal-ios'),'ios');
 assert.equal(resolveSoundChoice('call_end','tgx'),'ios');
 assert.equal(resolveSoundChoice('voice_start','signal-android'),'signal-desktop');
 assert.equal(resolveSoundChoice('notification','element-ios-fade'),'element-mobile-fade');
 assert.match(soundOptionLabel('call_outgoing','ios'),/Signal iOS/);
 assert.match(soundOptionLabel('notification','element-mobile'),/Android \/ iOS/);
 assert.notEqual(SOUND_OPTIONS.notification['element-mobile'],SOUND_OPTIONS.notification['element-web']);
 assert.equal(normalizeSoundSettings({scheme:'x32'}).choices.call_connected,'off');
 for(const p of ['telegram','x32','teepee','off']){const old=soundPreset(p);delete old.call_connected;assert.equal(normalizeSoundSettings({choices:old}).scheme,p)}
 const {encodeSettings,decodeSettings}=await import('../src/settings-sync.mjs');
 const mixed={...signal.choices,notification:'element-mobile-fade',call_end:'signal-android'};
 assert.deepEqual(decodeSettings(encodeSettings({language:'en',layout:'auto',entryFocus:'composer',sounds:{volume:.3,choices:mixed}})).sounds.choices,mixed);
});
test('Signal active-state connected cue stops ringback, is opt-in, and stays one-shot',async()=>{
 const played=[];class FakeAudio{constructor(path){this.path=path;played.push(this)}pause(){this.paused=true}async play(){}}
 const p=createSoundPlayer({AudioClass:FakeAudio,setIntervalFn:()=>1,clearIntervalFn:()=>{}});
 p.configure({scheme:'signal'});
 p.setCallCue('connecting');assert.equal(played.at(-1).loop,true);
 const ringback=played.at(-1);
 p.finishConnecting({connected:true});assert.equal(ringback.paused,true);
 assert.match(played.at(-1).path,/android_connected.mp3$/);assert.equal(played.at(-1).loop,false);
 const n=played.length;p.finishConnecting({connected:false});assert.equal(played.length,n);
 p.setCallCue('end');assert.match(played.at(-1).path,/signal\/hangup.mp3$/);
 p.stopCall();p.configure({scheme:'x32'});p.setCallCue('connecting');const old=played.length;
 p.finishConnecting({connected:true});assert.equal(played.length,old);
 p.stopCall();
});

test('NVGram and Sona presets reuse equal assets, preserve existing defaults and round-trip portable preferences',async()=>{
 const {soundPath,soundOptionLabel,resolveSoundChoice}=await import('../src/sounds.mjs');
 const nv=normalizeSoundSettings({scheme:'nvgram'}),sona=normalizeSoundSettings({scheme:'sona'});
 assert.equal(nv.scheme,'nvgram');assert.equal(sona.scheme,'sona');
 assert.equal(nv.choices.call_connecting,'off');assert.equal(sona.choices.call_connecting,'off');
 assert.equal(soundPath(nv,'received'),soundPath(nv,'notification'));
 assert.equal(soundPath(nv,'call_connected'),SOUND_OPTIONS.call_connecting.desktop);
 assert.equal(soundPath(nv,'call_incoming'),SOUND_OPTIONS.call_incoming.desktop);
 assert.equal(resolveSoundChoice('notification','nvgram'),'desktop');
 assert.match(soundOptionLabel('notification','desktop'),/NVGram/);
 assert.equal(soundPath(sona,'call_connected'),'sounds/sona/connected.wav');
 assert.equal(soundPath(sona,'notification'),soundPath(normalizeSoundSettings(),'notification'));
 for(const event of ['sent','voice_start','voice_cancel'])assert.match(soundPath(nv,event),/sounds\/nvgram\//);
 assert.equal(normalizeSoundSettings().choices.received,'android');
 assert.equal(normalizeSoundSettings().choices.call_connected,'off');
 const {encodeSettings,decodeSettings}=await import('../src/settings-sync.mjs');
 for(const settings of [nv,sona]){
  const restored=decodeSettings(encodeSettings({sounds:{volume:.31,choices:settings.choices}}));
  assert.equal(normalizeSoundSettings(restored.sounds).scheme,settings.scheme);
  assert.deepEqual(restored.sounds.choices,settings.choices);
 }
});
