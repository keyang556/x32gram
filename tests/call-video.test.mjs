import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {callControls,callShortcut,demoCallController,videoStatusKeys} from '../src/calls/ui.mjs';
import {MediaController} from '../src/calls/weba/p2p/mediaController.ts';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';
test('Camera control and Alt+V exist only in an answered or outgoing call',()=>{
 for(const phase of ['dialing','ringing','connecting','active']){assert.equal(callControls(phase).camera,true);assert.equal(callShortcut({key:'v',altKey:true},phase),'camera');}
 for(const phase of ['idle','incoming','ended','error']){assert.equal(callControls(phase).camera,false);assert.equal(callShortcut({key:'v',altKey:true},phase),null);}
});
test('Video status stays silent in voice calls and names each camera change',()=>{
 const on='{name} 的鏡頭已開啟。',off='{name} 的鏡頭已關閉。';
 assert.deepEqual(videoStatusKeys({phase:'active'},false),[]);assert.deepEqual(videoStatusKeys({phase:'incoming'},false),[]);
 assert.equal(videoStatusKeys({phase:'incoming',videoCall:true},true).length,1);
 assert.deepEqual(videoStatusKeys({phase:'ringing',camera:true},true),['通話接通後會開啟你的鏡頭。']);
 assert.deepEqual(videoStatusKeys({phase:'active',camera:true},true),['正在開啟你的鏡頭。',off]);
 assert.deepEqual(videoStatusKeys({phase:'active',camera:true,cameraLive:true,remoteCamera:true},true),['你的鏡頭已開啟。',on]);
 assert.deepEqual(videoStatusKeys({phase:'active',cameraError:true},true),['無法使用你的鏡頭，通話會繼續。',off]);
 assert.deepEqual(videoStatusKeys({phase:'ended'},true),[]);
});
test('Every video call text in the page and in the code is translated into all languages',()=>{
 const code=fs.readFileSync(new URL('../src/calls/ui.mjs',import.meta.url),'utf8')+fs.readFileSync(new URL('../static/index.html',import.meta.url),'utf8');
 const keys=[...new Set(code.match(/[^'"<>]*(?:鏡頭|視訊)[^'"<>]*/g))].map(key=>key.trim()).filter(key=>key&&!key.startsWith('//')).concat('通話','通話已啟用','通話已停用','此瀏覽器不支援通話。');
 assert.ok(keys.length>=15,String(keys.length));
 for(const {code:language} of LANGUAGES){if(language==='zh-Hant')continue;setLocale(language);for(const key of keys)assert.notEqual(t(key),key,language+': '+key);}
 setLocale('zh-Hant');
});
test('Offline demo offers video calls without any camera',async()=>{
 const calls=demoCallController(()=>'Test contact');let state;calls.subscribe(s=>state=s);calls.setEnabled(true);
 calls.simulateIncoming(true);assert.equal(state.videoCall,true);calls.setCamera(true);assert.equal(state.camera,false);
 calls.accept(true);await new Promise(r=>setTimeout(r,400));assert.equal(state.cameraLive,true);assert.equal(state.ownVideo,undefined);
 calls.setCamera(false);assert.equal(state.cameraLive,false);calls.hangup();calls.destroy();
});
test('Media engine captures the camera only: never the screen, and nothing before it is asked',async()=>{
 const asked=[],original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'test',mediaDevices:{getUserMedia:async constraints=>{asked.push(constraints);throw Object.assign(Error('denied'),{name:'NotAllowedError'});}}}});
 try{
  const media=new MediaController({},()=>{},()=>{},undefined);
  await assert.rejects(media.setVideoSource('screen'),/CAMERA_ONLY/);assert.equal(asked.length,0);
  await assert.rejects(media.setVideoSource('camera'),/denied/);assert.equal(asked.length,1);assert.ok(asked[0].video);assert.equal(asked[0].audio,undefined);
  assert.equal(media.getVideoSource(),'none');
 }finally{Object.defineProperty(globalThis,'navigator',original);}
});
