import {voiceMimeType,prepareVoiceNote,VOICE_MAX_BYTES,VOICE_MAX_SECONDS} from './voice-format.mjs';
const stopTracks=stream=>{for(const track of stream?.getTracks?.()||[])try{track.stop()}catch{}};
export function createVoiceRecorder({
 MediaRecorderClass=globalThis.MediaRecorder,mediaDevices=globalThis.navigator?.mediaDevices,
 secureContext=globalThis.isSecureContext,prepare=prepareVoiceNote,onState=()=>{},
 clock=()=>performance.now(),beforeRecording,allowed=()=>true,maxSeconds=VOICE_MAX_SECONDS,maxBytes=VOICE_MAX_BYTES
}={}){
 let phase='idle',stream=null,recorder=null,token=0,prepared=null,startedAt=0,chunks=[],bytes=0,timer=null,convertAbort=null,resolveStopped=null,stopped=null;
 const mime=()=>voiceMimeType(MediaRecorderClass);
 const supported=()=>secureContext!==false&&typeof mediaDevices?.getUserMedia==='function'&&!!mime();
 const getPhase=()=>phase,getPrepared=()=>prepared;
 const elapsed=()=>phase==='recording'?Math.max(0,Math.min(maxSeconds,Math.floor((clock()-startedAt)/1000))):prepared?.duration||0;
 const emit=(next,error=null)=>{phase=next;onState({phase:next,error,prepared})};
 function release(){
  clearTimeout(timer);timer=null;const old=recorder;recorder=null;
  if(old&&old.state!=='inactive')try{old.stop()}catch{}
  stopTracks(stream);stream=null;chunks=[];bytes=0;
 }
 function cancel(error=null){
  token++;convertAbort?.abort();convertAbort=null;release();prepared=null;
  resolveStopped?.(null);resolveStopped=null;stopped=null;emit('idle',error);
 }
 function stop(){
  if(phase!=='recording'||!recorder)return Promise.resolve(null);
  const task=stopped;
  clearTimeout(timer);timer=null;emit('processing');
  try{recorder.stop()}catch{cancel('VOICE_RECORD_FAILED');return task}
  // Calling stop() queues the final data event. Release the microphone
  // immediately, before waiting for that data or conversion.
  stopTracks(stream);stream=null;
  return task;
 }
 async function start(){
  if(phase!=='idle'||!allowed())return false;
  if(!supported()){emit('idle','VOICE_UNSUPPORTED');return false}
  const stamp=++token,type=mime();emit('requesting');
  let obtained;
  try{obtained=await mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false})}
  catch{if(stamp===token)cancel('VOICE_MIC_DENIED');return false}
  if(stamp!==token||!allowed()){stopTracks(obtained);if(stamp===token)cancel();return false}
  stream=obtained;chunks=[];bytes=0;prepared=null;
  // Await the optional pre-capture cue before MediaRecorder captures audio.
  if(beforeRecording){try{await beforeRecording()}catch{}if(stamp!==token||!allowed()){stopTracks(obtained);if(stamp===token)cancel();return false;}}
  try{
   const r=new MediaRecorderClass(obtained,{mimeType:type,audioBitsPerSecond:48000});
   recorder=r;stopped=new Promise(resolve=>{resolveStopped=resolve});
   r.ondataavailable=e=>{if(stamp!==token||!e.data?.size)return;bytes+=e.data.size;if(bytes>maxBytes){cancel('VOICE_TOO_LARGE');return;}chunks.push(e.data)};
   r.onerror=()=>{if(stamp===token)cancel('VOICE_RECORD_FAILED')};
   r.onstop=async()=>{
    if(stamp!==token)return;
    if(phase!=='processing'){cancel('VOICE_RECORD_FAILED');return;}
    const raw=new Blob(chunks,{type:r.mimeType||type});release();
    const controller=new AbortController();convertAbort=controller;
    try{
     const result=await prepare(raw,{signal:controller.signal});
     if(stamp!==token||controller.signal.aborted)return;
     if(!result?.blob?.size){cancel('VOICE_EMPTY');return;}
     prepared=result;convertAbort=null;emit('ready');resolveStopped?.(result);resolveStopped=null;
    }catch{if(stamp===token)cancel(raw.size?'VOICE_FORMAT_FAILED':'VOICE_EMPTY')}
   };
   for(const track of obtained.getAudioTracks?.()||[])track.addEventListener?.('ended',()=>{if(stamp===token&&phase==='recording')cancel('VOICE_MIC_ENDED')},{once:true});
   r.start(1000);startedAt=clock();emit('recording');
   timer=setTimeout(()=>{if(stamp===token&&phase==='recording')stop()},maxSeconds*1000);
   return true;
  }catch{cancel('VOICE_RECORD_FAILED');return false}
 }
 return {supported,start,stop,cancel,getPhase,getPrepared,elapsed};
}
