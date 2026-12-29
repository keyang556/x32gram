import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createVoiceRecorder,isRecordingCapturePhase} from '../src/voice-recorder.mjs';
import {prepareVoiceNote,inspectOggOpus,voiceMimeType} from '../src/voice-format.mjs';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';
import {demoAdapter} from '../src/demo.js';
import {createSoundPlayer} from '../src/sounds.mjs';
// 1.2 s digital silence encoded by FFmpeg (anullsrc, mono 48 kHz Opus).
// No actual microphone capture or user recording is used in these tests.
const ogg=Buffer.from('T2dnUwACAAAAAAAAAADokIMtAAAAAKLsFx8BE09wdXNIZWFkAQE4AYC7AAAAAABPZ2dTAAAAAAAAAAAAAOiQgy0BAAAAA4jn8AE9T3B1c1RhZ3MMAAAATGF2ZjYxLjcuMTAzAQAAAB0AAABlbmNvZGVyPUxhdmM2MS4xOS4xMDEgbGlib3B1c09nZ1MAAIC7AAAAAAAA6JCDLQIAAABQMZ0pMgMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMD+P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/++P/+T2dnUwAEOOIAAAAAAADokIMtAwAAAKgc3ZkLAwMDAwMDAwMDAwP4//74//74//74//74//74//74//74//74//74//74//4=','base64');
const webm=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAQOEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggFATbuMU6uEHFO7a1OsggP47AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAkuAAAAAAABZUrmvlrgEAAAAAAABc14EBc8WIC9/jTYq4qrqcgQAitZyDdW5kiIEAhoZBX09QVVNWqoNjLqBWu4QExLQAg4EC4ZGfgQG1iEDncAAAAAAAYmSBEGOik09wdXNIZWFkAQE4AYC7AAAAAAASVMNn/HNzn2PAgGfImUWjh0VOQ09ERVJEh4xMYXZmNjEuNy4xMDNzc9djwItjxYgL3+NNiriqumfIokWjh0VOQ09ERVJEh5VMYXZjNjEuMTkuMTAxIGxpYm9wdXNnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjIwODAwMDAwMAAfQ7Z1QjHngQCjh4EAAID4//6jh4EAFYD4//6jh4EAKYD4//6jh4EAPYD4//6jh4EAUYD4//6jh4EAZYD4//6jh4EAeYD4//6jh4EAjYD4//6jh4EAoYD4//6jh4EAtYD4//6jh4EAyYD4//6jh4EA3YD4//6jh4EA8YD4//6jh4EBBYD4//6jh4EBGYD4//6jh4EBLYD4//6jh4EBQYD4//6jh4EBVYD4//6jh4EBaYD4//6jh4EBfYD4//6jh4EBkYD4//6jh4EBpYD4//6jh4EBuYD4//6jh4EBzYD4//6jh4EB4YD4//6jh4EB9YD4//6jh4ECCYD4//6jh4ECHYD4//6jh4ECMYD4//6jh4ECRYD4//6jh4ECWYD4//6jh4ECbYD4//6jh4ECgYD4//6jh4EClYD4//6jh4ECqYD4//6jh4ECvYD4//6jh4EC0YD4//6jh4EC5YD4//6jh4EC+YD4//6jh4EDDYD4//6jh4EDIYD4//6jh4EDNYD4//6jh4EDSYD4//6jh4EDXYD4//6jh4EDcYD4//6jh4EDhYD4//6jh4EDmYD4//6jh4EDrYD4//6jh4EDwYD4//6jh4ED1YD4//6jh4ED6YD4//6jh4ED/YD4//6jh4EEEYD4//6jh4EEJYD4//6jh4EEOYD4//6jh4EETYD4//6jh4EEYYD4//6jh4EEdYD4//6jh4EEiYD4//6jh4EEnYD4//6gkKGHgQSxAPj//nWihADN/mAcU7trkbuPs4EAt4r3gQHxggHB8IED','base64');

test('Native Ogg Opus is preserved; Chromium-style WebM Opus is actually remuxed to Ogg',async()=>{
 const native=await prepareVoiceNote(new Blob([ogg],{type:'audio/ogg;codecs=opus'}));
 assert.equal(native.blob.type,'audio/ogg');assert.deepEqual(Buffer.from(await native.blob.arrayBuffer()),ogg);
 const prepared=await prepareVoiceNote(new Blob([webm],{type:'audio/webm;codecs=opus'}));
 const bytes=new Uint8Array(await prepared.blob.arrayBuffer());
 assert.equal(prepared.blob.type,'audio/ogg');assert.equal(String.fromCharCode(...bytes.slice(0,4)),'OggS');
 assert.ok(inspectOggOpus(bytes));assert.equal(inspectOggOpus(bytes).channels,1);assert.ok(prepared.preciseDuration>1.1&&prepared.preciseDuration<1.4);
 assert.equal(inspectOggOpus(webm),null);
 await assert.rejects(prepareVoiceNote(new Blob(['fake'],{type:'audio/ogg'})),/VOICE_FORMAT_UNSUPPORTED/);
});
test('Cancellation prevents format preparation and fake renamed WebM is not treated as Ogg',async()=>{
 const c=new AbortController();c.abort();
 await assert.rejects(prepareVoiceNote(new Blob([webm],{type:'audio/ogg'}),{signal:c.signal}),e=>e.name==='AbortError');
 const p=await prepareVoiceNote(new Blob([webm],{type:'audio/ogg'}));
 assert.equal(String.fromCharCode(...new Uint8Array(await p.blob.arrayBuffer()).slice(0,4)),'OggS');
});
function fixture(){
 let stopped=0,requests=0,constructed=0,trackEnded;
 const track={stop(){stopped++},addEventListener(type,cb){if(type==='ended')trackEnded=cb}};
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
 class Recorder{
  static isTypeSupported(t){return t==='audio/webm;codecs=opus'}
  constructor(stream,opts){constructed++;this.mimeType=opts.mimeType;this.state='inactive';}
  start(){this.state='recording'}
  pause(){this.state='paused'}
  resume(){this.state='recording'}
  stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob([webm],{type:this.mimeType})});this.onstop?.()})}
 }
 return {Recorder,stream,mediaDevices:{async getUserMedia(opts){requests++;assert.equal(opts.video,false);return stream}},get stopped(){return stopped},get requests(){return requests},get constructed(){return constructed},endTrack(){trackEnded?.()}};
}
test('Recording is explicit; stop releases microphone before conversion, no send occurs',async()=>{
 const f=fixture(),states=[];
 const voice=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:f.mediaDevices,secureContext:true,prepare:async b=>{assert.equal(f.stopped,1);return prepareVoiceNote(b)},onState:s=>states.push(s.phase)});
 assert.equal(f.requests,0);assert.equal(voice.getPhase(),'idle');assert.equal(await voice.start(),true);
 assert.deepEqual(states,['requesting','recording']);assert.equal(f.requests,1);assert.equal(f.constructed,1);
 const p=voice.stop();assert.equal(f.stopped,1);assert.equal(voice.getPhase(),'processing');
 const prepared=await p;assert.equal(voice.getPhase(),'ready');assert.ok(prepared.blob.size);assert.equal(voice.getPrepared(),prepared);
 voice.cancel();assert.equal(voice.getPhase(),'idle');assert.equal(voice.getPrepared(),null);
});
test('Cancel a pending microphone prompt and release any stream returned afterwards',async()=>{
 const f=fixture(),states=[];let resolve;
 const voice=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:{getUserMedia:()=>new Promise(r=>resolve=r)},secureContext:true,onState:s=>states.push(s.phase)});
 const request=voice.start();assert.equal(voice.getPhase(),'requesting');voice.cancel();resolve(f.stream);
 assert.equal(await request,false);assert.equal(f.stopped,1);assert.equal(f.constructed,0);assert.deepEqual(states,['requesting','idle']);
});
test('Cancel during recording stops tracks and cannot create a voice draft',async()=>{
 const f=fixture();let prepared=0;
 const voice=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:f.mediaDevices,secureContext:true,prepare:async()=>{prepared++}});
 assert.equal(await voice.start(),true);voice.cancel();await Promise.resolve();await Promise.resolve();
 assert.equal(f.stopped,1);assert.equal(prepared,0);assert.equal(voice.getPrepared(),null);assert.equal(voice.getPhase(),'idle');
});
test('Microphone disconnection cancels the voice draft; unsupported browser never requests mic',async()=>{
 const f=fixture(),states=[];
 let voice=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:f.mediaDevices,secureContext:true,onState:s=>states.push(s)});
 await voice.start();f.endTrack();assert.equal(voice.getPhase(),'idle');assert.equal(f.stopped,1);assert.equal(states.at(-1).error,'VOICE_MIC_ENDED');
 class Unsupported{static isTypeSupported(){return false}}
 voice=createVoiceRecorder({MediaRecorderClass:Unsupported,mediaDevices:f.mediaDevices,secureContext:true});
 assert.equal(voiceMimeType(Unsupported),null);assert.equal(await voice.start(),false);assert.equal(f.requests,1);
});
test('Offline demo only stores an explicitly sent voice locally, retaining voice type',async()=>{
 const a=demoAdapter(),d=await a.dialogs(50),history=await a.messages(d[0].id);
 const p=await prepareVoiceNote(new Blob([ogg]));
 const m=await a.sendVoice(d[0].id,p,null,()=>{});
 assert.equal(m.file.kind,'語音訊息');assert.equal(m.file.name,'voice.ogg');assert.equal(m.file.blob,p.blob);
 assert.equal((await a.messages(d[0].id)).at(-1).id,m.id);
 assert.ok(m.id>history.at(-1).id);
});
test('Voice controls and status use all six locales; Telegram adapter sends a voice attribute',async()=>{
 for(const {code} of LANGUAGES){setLocale(code);for(const key of ['語音訊息錄音','錄製語音訊息','停止錄音','取消語音錄音','傳送語音訊息','正在錄音。'])if(code!=='zh-Hant')assert.notEqual(t(key),key)}
 setLocale('zh-Hant');
 const adapter=await readFile(new URL('../src/telegram.js',import.meta.url),'utf8');
 assert.match(adapter,/mimeType:'audio\/ogg',forceFile:false/); // explicit raw voice-media send, not generic forced document
 assert.match(adapter,/DocumentAttributeAudio\(\{duration:prepared.duration,voice:true\}\)/);
});

test('Pause/resume preserves captured data, excludes paused time and can stop while paused',async()=>{
 const f=fixture(),states=[];let now=0;
 const recorder=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:f.mediaDevices,secureContext:true,clock:()=>now,prepare:async blob=>{assert.ok(blob.size);assert.equal(f.stopped,1);return {blob,duration:5}},onState:state=>states.push(state.phase)});
 await recorder.start();assert.equal(recorder.canPause(),true);
 now=2000;assert.equal(recorder.togglePause(),true);assert.equal(recorder.getPhase(),'paused');assert.equal(recorder.elapsed(),2);assert.equal(f.stopped,0);
 now+=30000;assert.equal(recorder.elapsed(),2);assert.equal(recorder.togglePause(),true);assert.equal(recorder.getPhase(),'recording');
 now+=3000;assert.equal(recorder.elapsed(),5);assert.equal(recorder.togglePause(),true);
 const task=recorder.stop();assert.equal(f.stopped,1);assert.equal(recorder.getPhase(),'processing');
 assert.equal((await task).duration,5);assert.deepEqual(states,['requesting','recording','paused','recording','paused','processing','ready']);
 recorder.cancel();
});
test('Paused recording can cancel or react to microphone removal without preparing or sending',async()=>{
 for(const action of ['cancel','disconnect']){
  const f=fixture();let prepared=0;const recorder=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:f.mediaDevices,secureContext:true,prepare:()=>{prepared++;}});
  await recorder.start();recorder.togglePause();if(action==='cancel')recorder.cancel();else f.endTrack();
  await Promise.resolve();assert.equal(recorder.getPhase(),'idle');assert.equal(f.stopped,1);assert.equal(prepared,0);
 }
});
test('Pause controls are absent when the browser recorder cannot pause',async()=>{
 const f=fixture();f.Recorder.prototype.pause=undefined;
 const recorder=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:f.mediaDevices,secureContext:true});
 await recorder.start();assert.equal(recorder.canPause(),false);assert.equal(recorder.togglePause(),false);recorder.cancel();
});

test('Ordinary message cues are suppressed through permission, capture, and pauses',async()=>{
 for(const phase of ['requesting','recording','paused'])assert.equal(isRecordingCapturePhase(phase),true,phase);
 for(const phase of ['idle','processing','ready'])assert.equal(isRecordingCapturePhase(phase),false,phase);
 const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 // New messages both in and outside the current conversation use the guard.
 assert.equal([...app.matchAll(/!isRecordingCapturePhase\(voiceRecorder.getPhase\(\)\)\)sounds.play\(incomingSoundEvent/g)].length,2);
 assert.match(app,/beforeResume:\(\)=>sounds.stop\(\)/);
 assert.match(app,/shouldRing:\(\)=>!\['recording','paused','requesting'\].includes/);
});
test('The shared resume action silences the actual sound controller before resuming MediaRecorder',async()=>{
 const f=fixture(),events=[];let activeCue,now=0;
 class Cue{constructor(){activeCue=this;this.paused=true;}async play(){this.paused=false;}pause(){this.paused=true;events.push('silence');}}
 const sound=createSoundPlayer({AudioClass:Cue,clock:()=>now});
 // A cue from another app control could still be active during the pause.
 f.Recorder.prototype.resume=function(){assert.equal(activeCue.paused,true);events.push('resume');this.state='recording';};
 const voice=createVoiceRecorder({MediaRecorderClass:f.Recorder,mediaDevices:f.mediaDevices,secureContext:true,beforeResume:()=>sound.stop()});
 await voice.start();voice.togglePause();assert.deepEqual(events,[]);
 assert.equal(await sound.play('received'),true);assert.equal(activeCue.paused,false);
 assert.equal(voice.togglePause(),true);assert.deepEqual(events,['silence','resume']);
 voice.togglePause();now=1000;assert.equal(await sound.play('notification'),true);assert.equal(voice.togglePause(),true);
 assert.deepEqual(events,['silence','resume','silence','resume']);voice.cancel();
});
