import test from 'node:test';
import assert from 'node:assert/strict';
import {audioType,audioTime,clampSeek,isAudioMessage,MAX_AUDIO_BUFFER_BYTES,AUDIO_RATES} from '../src/audio-player.mjs';
import {demoAdapter} from '../src/demo.js';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';
const message=(kind='音訊',name='file.mp3',size=50*1024*1024,mimeType='audio/mpeg')=>({file:{kind,name,size},raw:{media:{document:{mimeType}}}});
test('Voice and audio documents are identified without a whole-file buffer size ceiling; MIME is restricted',()=>{
 assert.equal(MAX_AUDIO_BUFFER_BYTES,32*1024*1024);
 assert.equal(isAudioMessage(message()),true);
 assert.equal(audioType(message()),'audio/mpeg');
 assert.equal(audioType(message('語音訊息','voice.ogg',2000,'audio/ogg; codecs=opus')),'audio/ogg');
 assert.equal(audioType(message('音訊','foo.FLAC',2000,'application/octet-stream')),'audio/flac');
 assert.equal(audioType(message('音訊','file.mp3',2000,'text/html')),null);
 assert.equal(audioType(message('音訊','x.__proto__',2000,'application/octet-stream')),null);
 assert.equal(audioType({...message(),restricted:true}),null);
 for(const size of [0,-1,Infinity,NaN,1.5])assert.equal(isAudioMessage(message('音訊','file.mp3',size)),false);
 assert.equal(isAudioMessage(message('文件')),false);
});
test('Audio timeline labels and seek clamping handle long files and missing metadata',()=>{
 assert.equal(audioTime(75.7),'1:15');assert.equal(audioTime(3601),'1:00:01');assert.equal(audioTime(Infinity),'');
 assert.equal(clampSeek(73,100),73);assert.equal(clampSeek(101,100),100);assert.equal(clampSeek(-8,100),0);assert.equal(clampSeek(3,NaN),null);
 assert.deepEqual(AUDIO_RATES,[0.5,0.75,1,1.25,1.5,1.75,2,2.5,3]);
});
test('Offline Saved Messages offers synthetic playable audio spanning the second range',async()=>{
 const a=demoAdapter(),m=(await a.messages('2')).find(row=>row.file?.name==='demo-audio.wav');
 assert.ok(m&&m.file.size>1024*1024&&audioType(m)==='audio/wav');assert.equal(m.file.blob.size,m.file.size);
 const header=new Uint8Array(await m.file.blob.slice(0,44).arrayBuffer()),view=new DataView(header.buffer);
 assert.equal(new TextDecoder().decode(header.slice(0,4)),'RIFF');
 assert.equal(view.getUint32(40,true),m.file.size-44);assert.equal(view.getUint32(24,true),8000);
});
test('Pause/resume and custom accessible audio controls are translated into all six locales',()=>{
 for(const {code} of LANGUAGES){setLocale(code);for(const key of ['暫停錄音','繼續錄音','播放音訊','播放位置','播放速度','音訊播放音量','快轉 10 秒','倒轉 10 秒','關閉音訊播放器'])if(code!=='zh-Hant'&&!(code==='zh-Hans'&&['播放位置','播放速度'].includes(key)))assert.notEqual(t(key),key);}
 setLocale('zh-Hant');
});
