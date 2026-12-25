// Short application feedback, not audio tracks. No playback or tracking service.
export const CALL_CUES=Object.freeze(['incoming','outgoing','connecting','end','busy','error']);
const loops=new Set(['incoming','outgoing']);
const callPaths=(scheme,extension)=>Object.fromEntries([
 ['incoming','call_incoming'],['outgoing','call_outgoing'],['connecting','call_connect'],['end','call_end'],['busy','call_busy']
].map(([k,f])=>['call_'+k,'sounds/'+scheme+'/'+f+'.'+extension]));
export const SOUND_SCHEMES=Object.freeze({
 telegram:Object.freeze({sent:'sounds/telegram/sent.wav',received:'sounds/telegram/received.wav',notification:'sounds/telegram/notification.mp3',...callPaths('telegram','mp3')}),
 x32:Object.freeze({sent:'sounds/x32/sent.wav',received:'sounds/x32/received.wav',notification:'sounds/x32/notification.wav',typing:'sounds/x32/typing.wav',voice_start:'sounds/x32/voice_start.wav',voice_end:'sounds/x32/voice_end.wav',voice_cancel:'sounds/x32/voice_cancel.wav',...callPaths('x32','wav'),call_error:'sounds/x32/call_error.wav'}),
 off:Object.freeze({})
});
// Each source is mapped only where the official platform has a bundled effect.
// Android's incoming call and background notification are OS-selected sounds.
export const SOUND_OPTIONS=Object.freeze({
 sent:Object.freeze({android:SOUND_SCHEMES.telegram.sent,webk:'sounds/webk/message_sent.mp3',ios:'sounds/ios/MessageSent.mp3',x32:SOUND_SCHEMES.x32.sent}),
 received:Object.freeze({android:SOUND_SCHEMES.telegram.received,unigram:'sounds/unigram/received.mp3',ios:'sounds/ios/notification.mp3',x32:SOUND_SCHEMES.x32.received}),
 notification:Object.freeze({desktop:SOUND_SCHEMES.telegram.notification,webk:'sounds/webk/notification.mp3',ios:'sounds/ios/notification.mp3',x32:SOUND_SCHEMES.x32.notification}),
 typing:Object.freeze({unigramplus:'sounds/unigramplus/Typing.wav',x32:SOUND_SCHEMES.x32.typing}),
 voice_start:Object.freeze({unigramplus:'sounds/unigramplus/start_recording_voice_message.wav',x32:SOUND_SCHEMES.x32.voice_start}),
 voice_end:Object.freeze({unigramplus:'sounds/unigramplus/send_voice_message.wav',x32:SOUND_SCHEMES.x32.voice_end}),
 voice_cancel:Object.freeze({unigramplus:'sounds/unigramplus/cancel_voice_message_recording.wav',x32:SOUND_SCHEMES.x32.voice_cancel}),
 call_incoming:Object.freeze({desktop:SOUND_SCHEMES.telegram.call_incoming,x32:SOUND_SCHEMES.x32.call_incoming}),
 call_outgoing:Object.freeze({android:'sounds/android/voip_ringback.mp3',desktop:SOUND_SCHEMES.telegram.call_outgoing,tgx:'sounds/tgx/voip_ringback.mp3',ios:'sounds/ios/voip_ringback.mp3',x32:SOUND_SCHEMES.x32.call_outgoing}),
 call_connecting:Object.freeze({android:'sounds/android/voip_connecting.mp3',desktop:SOUND_SCHEMES.telegram.call_connecting,x32:SOUND_SCHEMES.x32.call_connecting}),
 call_busy:Object.freeze({android:'sounds/android/voip_busy.mp3',desktop:SOUND_SCHEMES.telegram.call_busy,tgx:'sounds/tgx/voip_busy.mp3',ios:'sounds/ios/voip_busy.mp3',x32:SOUND_SCHEMES.x32.call_busy}),
 call_end:Object.freeze({android:'sounds/android/voip_busy.mp3',desktop:SOUND_SCHEMES.telegram.call_end,tgx:'sounds/tgx/voip_end.mp3',ios:'sounds/ios/voip_end.mp3',x32:SOUND_SCHEMES.x32.call_end}),
 call_error:Object.freeze({android:'sounds/android/voip_failed.mp3',desktop:SOUND_SCHEMES.telegram.call_end,tgx:'sounds/tgx/voip_fail.mp3',ios:'sounds/ios/voip_fail.mp3',x32:SOUND_SCHEMES.x32.call_error})
});
// One selectable ID per event/blob. Labels list every verified equivalent source.
const LABELS=Object.freeze({
 sent:{android:'Telegram Android / Telegram X',webk:'Telegram Web K / Unigram'},
 received:{android:'Telegram Android / Telegram X'},
 notification:{webk:'Telegram Web A / Web K'},
 call_incoming:{desktop:'Telegram Desktop / Web A / Web K / Unigram'},
 call_outgoing:{android:'Telegram Android / Unigram',desktop:'Telegram Desktop / Web A / Web K'},
 call_connecting:{android:'Telegram Android / iOS / Telegram X / Unigram / Web K',desktop:'Telegram Desktop / Web A / Web K'},
 call_busy:{android:'Telegram Android / Unigram',desktop:'Telegram Desktop / Web A / Web K'},
 call_end:{android:'Telegram Android / Unigram',desktop:'Telegram Desktop / Web A / Web K'},
 call_error:{android:'Telegram Android / Unigram / Web K'}
});
const BASE_LABELS=Object.freeze({android:'Telegram Android',desktop:'Telegram Desktop',webk:'Telegram Web K',unigram:'Unigram',ios:'Telegram iOS',tgx:'Telegram X',unigramplus:'UnigramPlus',x32:'x32',off:'關閉音效'});
export function soundOptionLabel(event,id){return LABELS[event]?.[id]||BASE_LABELS[id]||''}
export const SOUND_EVENT_ALIASES=Object.freeze({
 sent:{tgx:'android',unigram:'webk'},received:{tgx:'android'},notification:{weba:'webk'},
 call_incoming:{weba:'desktop',webk:'desktop',unigram:'desktop'},
 call_outgoing:{weba:'desktop',webk:'desktop',unigram:'android'},
 call_connecting:{weba:'desktop',webk:'desktop',ios:'android',tgx:'android',unigram:'android'},
 call_busy:{weba:'desktop',webk:'desktop',unigram:'android'},
 call_end:{weba:'desktop',webk:'desktop',unigram:'android'},
 call_error:{unigram:'android',webk:'android'}
});
export const SOUND_EVENTS=Object.freeze(Object.keys(SOUND_OPTIONS));
// All future renames belong in this one alias registry. IDs are never URLs.
export const SOUND_ID_ALIASES=Object.freeze({minimal:'x32'});
export const SOUND_ID_PATTERN=/^[a-z0-9][a-z0-9_-]{0,63}$/;
export function canonicalSoundId(id,aliases=SOUND_ID_ALIASES){
 const visited=new Set();
 while(typeof id==='string'&&Object.hasOwn(aliases,id)){
  if(visited.has(id)||visited.size>=32)return undefined;
  visited.add(id);id=aliases[id];
 }
 return id;
}
export function validSoundChoice(event,choice){return typeof choice==='string'&&Object.hasOwn(SOUND_OPTIONS,event)&&(choice==='off'||Object.hasOwn(SOUND_OPTIONS[event],choice))}
export function soundPreset(scheme){
 const preset=canonicalSoundId(scheme);
 return Object.fromEntries(SOUND_EVENTS.map(event=>[event,preset==='off'?'off':preset==='x32'?(Object.hasOwn(SOUND_OPTIONS[event],'x32')?'x32':'off'):Object.hasOwn(SOUND_OPTIONS[event],'desktop')?'desktop':Object.hasOwn(SOUND_OPTIONS[event],'android')?'android':'off']));
}
export function resolveSoundChoice(event,id){const canonical=canonicalSoundId(id);const aliases=SOUND_EVENT_ALIASES[event];const mapped=typeof canonical==='string'&&aliases&&Object.hasOwn(aliases,canonical)?canonicalSoundId(aliases[canonical]):canonical;return validSoundChoice(event,mapped)?mapped:soundPreset('telegram')[event]}
export function normalizeSoundSettings(s={}){
 if(!s||typeof s!=='object')s={};
 const choices={};
 const individual=!!s.choices&&typeof s.choices==='object'&&!Array.isArray(s.choices),defaults=soundPreset(s.scheme);
 for(const event of SOUND_EVENTS){choices[event]=individual?resolveSoundChoice(event,Object.hasOwn(s.choices,event)?s.choices[event]:undefined):defaults[event];}
 const scheme=['telegram','x32','off'].find(p=>SOUND_EVENTS.every(event=>choices[event]===soundPreset(p)[event]))||'custom';
 return {scheme,volume:Number.isFinite(s.volume)?Math.min(1,Math.max(0,s.volume)):.45,choices};
}
export function soundPath(settings,event){const choice=settings.choices?.[event];return validSoundChoice(event,choice)&&choice!=='off'?SOUND_OPTIONS[event][choice]:undefined}
// undefined preserves an already-playing one-shot on successful connection.
export function callCueForTransition(prior,next,reason){
 if(prior===next)return undefined;
 if(next==='incoming')return 'incoming';
 if(next==='dialing'||next==='ringing')return 'outgoing';
 if(next==='connecting')return 'connecting';
 if(next==='ended'||next==='error')return prior==='idle'||prior==='ended'||prior==='error'?null:reason==='busy'?'busy':next==='error'?'error':'end';
 if(next==='active'&&prior==='connecting')return undefined;
 return null;
}
export function createSoundPlayer({AudioClass=globalThis.Audio,clock=()=>Date.now(),setIntervalFn=setInterval,clearIntervalFn=clearInterval,setTimeoutFn=setTimeout,clearTimeoutFn=clearTimeout}={}){
 let settings=normalizeSoundSettings(),active=null,activeEvent=null,lastIncoming=-Infinity,call=null,callAudio=null,watch=null,serial=0,blocked=false,busyTimer=null,lastTyping=-Infinity,activeResolve=null;
 const callLoop=()=>!!call&&(loops.has(call.event)||(call.event==='connecting'&&settings.choices.call_connecting==='android'));
 function stop(){if(active){try{active.pause()}catch{}active=null;activeEvent=null}const resolve=activeResolve;activeResolve=null;resolve?.(false)}
 function clearCallAudio(){serial++;if(busyTimer!==null){clearTimeoutFn(busyTimer);busyTimer=null;}if(callAudio){try{callAudio.pause()}catch{}callAudio=null}}
 function report(value){blocked=value;call?.onBlocked?.(value)}
 function stopCall(){clearCallAudio();if(watch!==null){clearIntervalFn(watch);watch=null}report(false);call=null}
 function canPlayCall(){return !!call&&!!settings.volume&&!!soundPath(settings,'call_'+call.event)&&!!AudioClass&&call.allowed()}
 async function startCall(){
  if(!canPlayCall()||callAudio||blocked)return false;
  const wanted=call,token=++serial,path=soundPath(settings,'call_'+wanted.event);
  if(!path)return false;
  stop();let audio;
  try{
   audio=new AudioClass('./'+path);callAudio=audio;audio.volume=settings.volume;audio.loop=callLoop()||(wanted.event==='busy'&&settings.choices.call_busy==='android');
   audio.onended=()=>{if(callAudio===audio){callAudio=null;if(!callLoop()&&call===wanted){report(false);call=null;}}};
   await audio.play();if(token===serial&&callAudio===audio&&wanted.event==='busy'&&settings.choices.call_busy==='android'){busyTimer=setTimeoutFn(()=>{if(call===wanted)stopCall()},1500);busyTimer?.unref?.()}return token===serial&&callAudio===audio;
  }catch{
   if(token===serial&&call===wanted){clearCallAudio();report(true)}
   return false;
  }
 }
 function checkCall(){
  if(!callLoop())return;
  if(!canPlayCall()){if(callAudio)clearCallAudio();return}
  if(!callAudio&&!blocked)void startCall();
 }
 function setCallCue(event,{allowed=()=>true,onBlocked=()=>{}}={}){
  if(call?.event===event)return;
  stopCall();
  if(!CALL_CUES.includes(event))return;
  call={event,allowed,onBlocked};
  if(callLoop()){
   watch=setIntervalFn(checkCall,250);watch?.unref?.();
   checkCall();
  }else void startCall();
 }
 function retryCall(){if(!call)return Promise.resolve(false);report(false);return startCall()}
 function finishConnecting(){if(call?.event==='connecting'&&(callLoop()||!callAudio))stopCall()}
 function configure(next){
  const previous=settings;settings=normalizeSoundSettings(next);
  if(active&&(!settings.volume||soundPath(previous,activeEvent)!==soundPath(settings,activeEvent)))stop();
  if(active)active.volume=settings.volume;
  if(call){
   const event='call_'+call.event,changed=soundPath(previous,event)!==soundPath(settings,event);
   if(!settings.volume||changed){clearCallAudio();report(false);
    // Preserve incoming/outgoing intent if turned off temporarily. Connecting
    // Android loop ends on active; do not replay a one-shot on preference change.
    if(!loops.has(call.event)&&!callLoop())stopCall();
   }
   if(callAudio)callAudio.volume=settings.volume;
   if(callLoop()){if(watch===null){watch=setIntervalFn(checkCall,250);watch?.unref?.()}checkCall();}
   else if(watch!==null){clearIntervalFn(watch);watch=null}
  }
 }
 async function play(event,{preview=false,wait=false}={}){
  const path=soundPath(settings,event);
  if(!path||!settings.volume||!AudioClass||callAudio)return false;
  if(!preview&&event==='typing'){const now=clock();if(now-lastTyping<5000||active&&activeEvent!=='typing')return false;lastTyping=now;}
  if(!preview&&['received','notification'].includes(event)){const now=clock();if(now-lastIncoming<500)return false;lastIncoming=now;}
  // Keep alerts from overlapping each other or flooding screen reader speech.
  stop();
  try{const audio=new AudioClass('./'+path);active=audio;activeEvent=event;audio.volume=settings.volume;
   if(wait)return await new Promise(resolve=>{let timer;const finish=ok=>{clearTimeoutFn(timer);if(active===audio){activeResolve=null;stop();}resolve(ok);};activeResolve=()=>{clearTimeoutFn(timer);resolve(false);};audio.onended=()=>finish(true);timer=setTimeoutFn(()=>finish(false),1000);Promise.resolve(audio.play()).catch(()=>finish(false));});
   audio.onended=()=>{if(active===audio){active=null;activeEvent=null;}};await audio.play();return true}catch{if(activeEvent===event)stop();return false;}
 }
 return {configure,play,stop,setCallCue,stopCall,retryCall,finishConnecting};
}
