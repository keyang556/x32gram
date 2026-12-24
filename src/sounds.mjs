// Short application feedback, not audio tracks. No playback or tracking service.
export const CALL_CUES=Object.freeze(['incoming','outgoing','connecting','end','busy']);
const loops=new Set(['incoming','outgoing']);
const callPaths=(scheme,extension)=>Object.fromEntries([
 ['incoming','call_incoming'],['outgoing','call_outgoing'],['connecting','call_connect'],['end','call_end'],['busy','call_busy']
].map(([k,f])=>['call_'+k,'sounds/'+scheme+'/'+f+'.'+extension]));
export const SOUND_SCHEMES=Object.freeze({
 telegram:Object.freeze({sent:'sounds/telegram/sent.wav',received:'sounds/telegram/received.wav',notification:'sounds/telegram/notification.mp3',...callPaths('telegram','mp3')}),
 minimal:Object.freeze({sent:'sounds/minimal/sent.wav',received:'sounds/minimal/received.wav',notification:'sounds/minimal/notification.wav',...callPaths('minimal','wav')}),
 off:Object.freeze({})
});
export function normalizeSoundSettings(s={}){
 if(!s||typeof s!=='object')s={};
 return {scheme:Object.hasOwn(SOUND_SCHEMES,s.scheme)?s.scheme:'telegram',volume:Number.isFinite(s.volume)?Math.min(1,Math.max(0,s.volume)):.45};
}
// undefined preserves an already-playing one-shot on successful connection.
export function callCueForTransition(prior,next,reason){
 if(prior===next)return undefined;
 if(next==='incoming')return 'incoming';
 if(next==='dialing'||next==='ringing')return 'outgoing';
 if(next==='connecting')return 'connecting';
 if(next==='ended'||next==='error')return prior==='idle'||prior==='ended'||prior==='error'?null:reason==='busy'?'busy':'end';
 if(next==='active'&&prior==='connecting')return undefined;
 return null;
}
export function createSoundPlayer({AudioClass=globalThis.Audio,clock=()=>Date.now(),setIntervalFn=setInterval,clearIntervalFn=clearInterval}={}){
 let settings=normalizeSoundSettings(),active=null,lastIncoming=-Infinity,call=null,callAudio=null,watch=null,serial=0,blocked=false;
 function stop(){if(active){try{active.pause()}catch{}active=null}}
 function clearCallAudio(){serial++;if(callAudio){try{callAudio.pause()}catch{}callAudio=null}}
 function report(value){blocked=value;call?.onBlocked?.(value)}
 function stopCall(){clearCallAudio();if(watch!==null){clearIntervalFn(watch);watch=null}report(false);call=null}
 function canPlayCall(){return !!call&&!!settings.volume&&settings.scheme!=='off'&&!!AudioClass&&call.allowed()}
 async function startCall(){
  if(!canPlayCall()||callAudio||blocked)return false;
  const wanted=call,token=++serial,path=SOUND_SCHEMES[settings.scheme]['call_'+wanted.event];
  if(!path)return false;
  stop();let audio;
  try{
   audio=new AudioClass('./'+path);callAudio=audio;audio.volume=settings.volume;audio.loop=loops.has(wanted.event);
   audio.onended=()=>{if(callAudio===audio){callAudio=null;if(!loops.has(wanted.event)&&call===wanted){report(false);call=null;}}};
   await audio.play();return token===serial&&callAudio===audio;
  }catch{
   if(token===serial&&call===wanted){clearCallAudio();report(true)}
   return false;
  }
 }
 function checkCall(){
  if(!call||!loops.has(call.event))return;
  if(!canPlayCall()){if(callAudio)clearCallAudio();return}
  if(!callAudio&&!blocked)void startCall();
 }
 function setCallCue(event,{allowed=()=>true,onBlocked=()=>{}}={}){
  if(call?.event===event)return;
  stopCall();
  if(!CALL_CUES.includes(event))return;
  call={event,allowed,onBlocked};
  if(loops.has(event)){
   watch=setIntervalFn(checkCall,250);watch?.unref?.();
   checkCall();
  }else void startCall();
 }
 function retryCall(){if(!call)return Promise.resolve(false);report(false);return startCall()}
 function configure(next){
  const previous=settings;settings=normalizeSoundSettings(next);
  if(settings.scheme==='off'||settings.volume===0){stop();clearCallAudio();report(false);if(call&&!loops.has(call.event))call=null;return}
  if(active)active.volume=settings.volume;
  if(callAudio&&previous.scheme!==settings.scheme){clearCallAudio();report(false);if(call&&!loops.has(call.event))call=null;}
  if(callAudio)callAudio.volume=settings.volume;
  if(call&&loops.has(call.event))checkCall();
 }
 async function play(event,{preview=false}={}){
  const path=SOUND_SCHEMES[settings.scheme][event];
  if(!path||!settings.volume||!AudioClass||callAudio)return false;
  if(event!=='sent'&&!preview){const now=clock();if(now-lastIncoming<500)return false;lastIncoming=now;}
  // Keep alerts from overlapping each other or flooding screen reader speech.
  stop();
  try{const audio=new AudioClass('./'+path);active=audio;audio.volume=settings.volume;await audio.play();return true}catch{return false;}
 }
 return {configure,play,stop,setCallCue,stopCall,retryCall};
}
