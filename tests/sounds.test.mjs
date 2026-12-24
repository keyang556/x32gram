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
