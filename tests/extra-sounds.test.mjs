import test from 'node:test';
import assert from 'node:assert/strict';
import {typingUpdate,eligibleTypingSound} from '../src/typing-sound.mjs';
import {normalizeSoundSettings,createSoundPlayer,soundPreset,soundPath,SOUND_EVENTS,CONTEXT_SOUND_EVENTS} from '../src/sounds.mjs';
const action={className:'SendMessageTypingAction'};
test('remote typing limited to actual peer action and no self/topic',()=>{
 assert.deepEqual(typingUpdate({className:'UpdateUserTyping',userId:22,action},11),{type:'user',id:'22'});
 assert.equal(typingUpdate({className:'UpdateUserTyping',userId:11,action},11),null);
 assert.equal(typingUpdate({className:'UpdateUserTyping',userId:22,action,topMsgId:2},11),null);
 assert.equal(typingUpdate({className:'UpdateUserTyping',userId:22,action:{className:'SendMessageCancelAction'}},11),null);
 assert.deepEqual(typingUpdate({className:'UpdateChatUserTyping',chatId:33,action,fromId:{className:'PeerUser',userId:22}},11),{type:'chat',id:'33'});
 const base={current:'22',id:'22',visible:true};assert.ok(eligibleTypingSound(base));for(const k of ['muted','background','recording','callActive','modal'])assert.equal(eligibleTypingSound({...base,[k]:true}),false);
});
test('new cues opt-in and typing separate five second throttle',async()=>{
 let now=0,all=[];class FakeAudio{constructor(path){this.path=path;all.push(this)}pause(){}async play(){}}
 const player=createSoundPlayer({AudioClass:FakeAudio,clock:()=>now});
 for(const e of ['typing','voice_start','voice_end','voice_cancel'])assert.equal(normalizeSoundSettings().choices[e],'off');
 player.configure({choices:{typing:'unigramplus',voice_start:'unigramplus',voice_end:'unigramplus',voice_cancel:'unigramplus'}});
 assert.ok(await player.play('typing'));all.at(-1).onended();assert.equal(await player.play('typing'),false);now=5000;assert.ok(await player.play('typing'));
 assert.ok(await player.play('voice_end'));assert.match(all.at(-1).path,/send_voice_message/);assert.ok(await player.play('voice_cancel'));
 assert.equal(await player.play('typing'),false);
});
test('x32 preset covers every event with its own cue; saved Off choices stay off',()=>{
 const preset=soundPreset('x32'),base=SOUND_EVENTS.filter(e=>!Object.hasOwn(CONTEXT_SOUND_EVENTS,e)&&e!=='call_connected'),paths=base.map(e=>soundPath({choices:preset},e));
 assert.ok(base.every(e=>preset[e]==='x32'));assert.equal(new Set(paths).size,base.length);
 assert.ok(Object.keys(CONTEXT_SOUND_EVENTS).every(e=>preset[e]==='inherit'));
 assert.equal(soundPath({choices:preset},'call_error'),'sounds/x32/call_error.wav');
 const saved=normalizeSoundSettings({scheme:'x32',choices:{...preset,typing:'off',voice_start:'off'}});
 assert.equal(saved.choices.typing,'off');assert.equal(saved.choices.voice_start,'off');assert.equal(saved.scheme,'custom');
});
test('pre-capture cue awaits completion or interruption',async()=>{
 let all=[];class FakeAudio{constructor(path){this.path=path;all.push(this)}pause(){this.paused=true}async play(){}}
 const player=createSoundPlayer({AudioClass:FakeAudio});player.configure({choices:{voice_start:'unigramplus'}});
 const task=player.play('voice_start',{wait:true});assert.equal(all.length,1);all[0].onended();assert.equal(await task,true);assert.ok(all[0].paused);
 const interrupted=player.play('voice_start',{wait:true});player.stop();assert.equal(await interrupted,false);
});
