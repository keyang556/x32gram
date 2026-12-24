import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SOUND_SCHEMES,normalizeSoundSettings,createSoundPlayer} from '../src/sounds.mjs';
test('Audio files exist and sound settings default safely',()=>{
 assert.deepEqual(normalizeSoundSettings({scheme:'bad',volume:9}),{scheme:'telegram',volume:1});
 assert.deepEqual(normalizeSoundSettings(),{scheme:'telegram',volume:.45});
 for(const paths of Object.values(SOUND_SCHEMES))for(const path of Object.values(paths))assert.ok(fs.statSync(new URL('../static/'+path,import.meta.url)).size>44);
});
test('Sound selection, incoming throttle, preview and off behavior',async()=>{
 let now=0,plays=[];
 class FakeAudio{constructor(path){this.path=path;}pause(){this.paused=true;}async play(){plays.push([this.path,this.volume]);}}
 const player=createSoundPlayer({AudioClass:FakeAudio,clock:()=>now});
 assert.ok(await player.play('sent'));assert.match(plays[0][0],/telegram\/sent.wav$/);
 assert.ok(await player.play('received'));assert.equal(await player.play('notification'),false);
 now=600;assert.ok(await player.play('notification'));assert.match(plays.at(-1)[0],/notification.mp3$/);
 player.configure({scheme:'minimal',volume:.2});assert.ok(await player.play('received',{preview:true}));assert.deepEqual(plays.at(-1),['./sounds/minimal/received.wav',.2]);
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
 assert.equal(callCueForTransition('connecting','error'),'end');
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
 p.configure({scheme:'minimal',volume:.25});assert.ok(all[1].paused);assert.match(all[2].path,/minimal\/call_incoming.wav/);assert.equal(all[2].volume,.25);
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
