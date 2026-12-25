import {CLIENT_SOUND_OPTIONS,CLIENT_SOUND_PRESETS,CLIENT_SOUND_LABELS,CLIENT_EVENT_LABELS,CLIENT_EVENT_ALIASES} from './client-sound-packs.mjs';
// Short application feedback, not audio tracks. No playback or tracking service.
export const CALL_CUES=Object.freeze(['incoming','outgoing','connecting','connected','end','busy','error']);
const loops=new Set(['incoming','outgoing']);
const callPaths=(scheme,extension)=>Object.fromEntries([
 ['incoming','call_incoming'],['outgoing','call_outgoing'],['connecting','call_connect'],['end','call_end'],['busy','call_busy']
].map(([k,f])=>['call_'+k,'sounds/'+scheme+'/'+f+'.'+extension]));
const teepeePaths=Object.freeze(Object.fromEntries(Object.entries({sent:'sent',received:'received',notification:'received',reply_sent:'reply_sent',reply_received:'reply_received',group_received:'group_received',channel_received:'channel_received',voice_start:'voice_start',voice_end:'voice_stop',call_incoming:'call_in',call_outgoing:'call_out'}).map(([event,file])=>[event,'sounds/teepee/'+file+'.mp3'])));
const BASE_SOUND_SCHEMES=Object.freeze({
 telegram:Object.freeze({sent:'sounds/telegram/sent.wav',received:'sounds/telegram/received.wav',notification:'sounds/telegram/notification.mp3',...callPaths('telegram','mp3')}),
 x32:Object.freeze({sent:'sounds/x32/sent.wav',received:'sounds/x32/received.wav',notification:'sounds/x32/notification.wav',typing:'sounds/x32/typing.wav',voice_start:'sounds/x32/voice_start.wav',voice_end:'sounds/x32/voice_end.wav',voice_cancel:'sounds/x32/voice_cancel.wav',...callPaths('x32','wav'),call_error:'sounds/x32/call_error.wav'}),
 teepee:teepeePaths,
 off:Object.freeze({})
});
// Each source is mapped only where the client has a matching bundled effect.
// Android's incoming call and background notification are OS-selected sounds.
const BASE_SOUND_OPTIONS=Object.freeze({
 sent:Object.freeze({teepee:teepeePaths.sent,android:BASE_SOUND_SCHEMES.telegram.sent,webk:'sounds/webk/message_sent.mp3',ios:'sounds/ios/MessageSent.mp3',x32:BASE_SOUND_SCHEMES.x32.sent}),
 received:Object.freeze({teepee:teepeePaths.received,android:BASE_SOUND_SCHEMES.telegram.received,unigram:'sounds/unigram/received.mp3',ios:'sounds/ios/notification.mp3',x32:BASE_SOUND_SCHEMES.x32.received}),
 notification:Object.freeze({teepee:teepeePaths.notification,desktop:BASE_SOUND_SCHEMES.telegram.notification,webk:'sounds/webk/notification.mp3',ios:'sounds/ios/notification.mp3',x32:BASE_SOUND_SCHEMES.x32.notification}),
 reply_sent:Object.freeze({teepee:teepeePaths.reply_sent}),
 reply_received:Object.freeze({teepee:teepeePaths.reply_received}),
 group_received:Object.freeze({teepee:teepeePaths.group_received}),
 channel_received:Object.freeze({teepee:teepeePaths.channel_received}),
 typing:Object.freeze({unigramplus:'sounds/unigramplus/Typing.wav',x32:BASE_SOUND_SCHEMES.x32.typing}),
 voice_start:Object.freeze({teepee:teepeePaths.voice_start,unigramplus:'sounds/unigramplus/start_recording_voice_message.wav',x32:BASE_SOUND_SCHEMES.x32.voice_start}),
 voice_end:Object.freeze({teepee:teepeePaths.voice_end,unigramplus:'sounds/unigramplus/send_voice_message.wav',x32:BASE_SOUND_SCHEMES.x32.voice_end}),
 voice_cancel:Object.freeze({unigramplus:'sounds/unigramplus/cancel_voice_message_recording.wav',x32:BASE_SOUND_SCHEMES.x32.voice_cancel}),
 call_incoming:Object.freeze({teepee:teepeePaths.call_incoming,desktop:BASE_SOUND_SCHEMES.telegram.call_incoming,x32:BASE_SOUND_SCHEMES.x32.call_incoming}),
 call_outgoing:Object.freeze({teepee:teepeePaths.call_outgoing,android:'sounds/android/voip_ringback.mp3',desktop:BASE_SOUND_SCHEMES.telegram.call_outgoing,ios:'sounds/ios/voip_ringback.mp3',x32:BASE_SOUND_SCHEMES.x32.call_outgoing}),
 call_connecting:Object.freeze({android:'sounds/android/voip_connecting.mp3',desktop:BASE_SOUND_SCHEMES.telegram.call_connecting,x32:BASE_SOUND_SCHEMES.x32.call_connecting}),
 call_connected:Object.freeze({}),
 call_busy:Object.freeze({android:'sounds/android/voip_busy.mp3',desktop:BASE_SOUND_SCHEMES.telegram.call_busy,ios:'sounds/ios/voip_busy.mp3',x32:BASE_SOUND_SCHEMES.x32.call_busy}),
 call_end:Object.freeze({android:'sounds/android/voip_busy.mp3',desktop:BASE_SOUND_SCHEMES.telegram.call_end,ios:'sounds/ios/voip_end.mp3',x32:BASE_SOUND_SCHEMES.x32.call_end}),
 call_error:Object.freeze({android:'sounds/android/voip_failed.mp3',desktop:BASE_SOUND_SCHEMES.telegram.call_end,tgx:'sounds/tgx/voip_fail.mp3',ios:'sounds/ios/voip_fail.mp3',x32:BASE_SOUND_SCHEMES.x32.call_error})
});
export const SOUND_OPTIONS=Object.freeze(Object.fromEntries(Object.entries(BASE_SOUND_OPTIONS).map(([event,choices])=>[event,Object.freeze({...choices,...CLIENT_SOUND_OPTIONS[event]})])));
export const SOUND_SCHEMES=Object.freeze({...BASE_SOUND_SCHEMES,signal:Object.freeze(Object.fromEntries(Object.entries(CLIENT_SOUND_PRESETS.signal).map(([event,id])=>[event,SOUND_OPTIONS[event][id]]))),element:Object.freeze(Object.fromEntries(Object.entries(CLIENT_SOUND_PRESETS.element).map(([event,id])=>[event,SOUND_OPTIONS[event][id]])))});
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
const BASE_LABELS=Object.freeze({android:'Telegram Android',desktop:'Telegram Desktop',webk:'Telegram Web K',unigram:'Unigram',ios:'Telegram iOS',tgx:'Telegram X',unigramplus:'UnigramPlus',x32:'x32',teepee:'Teepee',inherit:'沿用一般訊息音效',off:'關閉音效'});
export function soundOptionLabel(event,id){return CLIENT_EVENT_LABELS[event]?.[id]||LABELS[event]?.[id]||CLIENT_SOUND_LABELS[id]||BASE_LABELS[id]||''}
const BASE_EVENT_ALIASES=Object.freeze({
 sent:{tgx:'android',unigram:'webk'},received:{tgx:'android'},notification:{weba:'webk'},
 call_incoming:{weba:'desktop',webk:'desktop',unigram:'desktop'},
 call_outgoing:{weba:'desktop',webk:'desktop',unigram:'android'},
 call_connecting:{weba:'desktop',webk:'desktop',ios:'android',tgx:'android',unigram:'android'},
 call_busy:{weba:'desktop',webk:'desktop',unigram:'android'},
 call_end:{weba:'desktop',webk:'desktop',unigram:'android'},
 call_error:{unigram:'android',webk:'android'}
});
export const SOUND_EVENT_ALIASES=Object.freeze(Object.fromEntries([...new Set([...Object.keys(BASE_EVENT_ALIASES),...Object.keys(CLIENT_EVENT_ALIASES)])].map(event=>[event,Object.freeze({...BASE_EVENT_ALIASES[event],...CLIENT_EVENT_ALIASES[event]})])));
export const SOUND_EVENTS=Object.freeze(Object.keys(SOUND_OPTIONS));
export const CONTEXT_SOUND_EVENTS=Object.freeze({reply_sent:'sent',reply_received:'received',group_received:'received',channel_received:'received'});
export function soundChoiceIds(event){return [...Object.keys(SOUND_OPTIONS[event]||{}),...(Object.hasOwn(CONTEXT_SOUND_EVENTS,event)?['inherit']:[]),'off']}
// Match Teepee's group/channel-before-reply priority. Inherit preserves existing foreground/background policy.
export function incomingSoundEvent(settings,{type,reply,foreground}={}){const contextual=type==='group'?'group_received':type==='channel'?'channel_received':reply?'reply_received':null;return contextual&&settings.choices?.[contextual]&&settings.choices[contextual]!=='inherit'?contextual:foreground?'received':'notification'}
export function outgoingSoundEvent(settings,reply){return reply&&settings.choices?.reply_sent&&settings.choices.reply_sent!=='inherit'?'reply_sent':'sent'}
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
export function validSoundChoice(event,choice){return typeof choice==='string'&&Object.hasOwn(SOUND_OPTIONS,event)&&(choice==='off'||(choice==='inherit'&&Object.hasOwn(CONTEXT_SOUND_EVENTS,event))||Object.hasOwn(SOUND_OPTIONS[event],choice))}
export function soundPreset(scheme){
 const preset=canonicalSoundId(scheme);
 return Object.fromEntries(SOUND_EVENTS.map(event=>[event,preset==='off'?'off':Object.hasOwn(CLIENT_SOUND_PRESETS,preset)&&Object.hasOwn(CLIENT_SOUND_PRESETS[preset],event)?CLIENT_SOUND_PRESETS[preset][event]:preset==='teepee'&&Object.hasOwn(SOUND_OPTIONS[event],'teepee')?'teepee':Object.hasOwn(CONTEXT_SOUND_EVENTS,event)?'inherit':preset==='x32'?(Object.hasOwn(SOUND_OPTIONS[event],'x32')?'x32':'off'):Object.hasOwn(SOUND_OPTIONS[event],'desktop')?'desktop':Object.hasOwn(SOUND_OPTIONS[event],'android')?'android':'off']));
}
export function resolveSoundChoice(event,id){const canonical=canonicalSoundId(id);const aliases=SOUND_EVENT_ALIASES[event];const mapped=typeof canonical==='string'&&aliases&&Object.hasOwn(aliases,canonical)?canonicalSoundId(aliases[canonical]):canonical;return validSoundChoice(event,mapped)?mapped:soundPreset('telegram')[event]}
export function normalizeSoundSettings(s={}){
 if(!s||typeof s!=='object')s={};
 const choices={};
 const individual=!!s.choices&&typeof s.choices==='object'&&!Array.isArray(s.choices),defaults=soundPreset(s.scheme);
 const oldOff=individual&&SOUND_EVENTS.filter(e=>!Object.hasOwn(CONTEXT_SOUND_EVENTS,e)).every(e=>s.choices[e]==='off'||(e==='call_connected'&&!Object.hasOwn(s.choices,e)));
 for(const event of SOUND_EVENTS){choices[event]=individual?(!Object.hasOwn(s.choices,event)&&Object.hasOwn(CONTEXT_SOUND_EVENTS,event)&&oldOff?'off':resolveSoundChoice(event,Object.hasOwn(s.choices,event)?s.choices[event]:undefined)):defaults[event];}
 const scheme=['telegram','x32','teepee','signal','element','off'].find(p=>SOUND_EVENTS.every(event=>choices[event]===soundPreset(p)[event]))||'custom';
 return {scheme,volume:Number.isFinite(s.volume)?Math.min(1,Math.max(0,s.volume)):.45,choices};
}
export function soundPath(settings,event){const choice=settings.choices?.[event];return choice==='inherit'&&Object.hasOwn(CONTEXT_SOUND_EVENTS,event)?soundPath(settings,CONTEXT_SOUND_EVENTS[event]):validSoundChoice(event,choice)&&choice!=='off'?SOUND_OPTIONS[event][choice]:undefined}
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
 const callLoop=()=>!!call&&(loops.has(call.event)||(call.event==='connecting'&&['android','signal-ios'].includes(settings.choices.call_connecting)));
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
 function finishConnecting({connected=false,allowed=()=>true,onBlocked=()=>{}}={}){if(call?.event==='connecting'&&(callLoop()||!callAudio))stopCall();if(connected&&soundPath(settings,'call_connected')&&settings.volume)setCallCue('connected',{allowed,onBlocked})}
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
  if(!preview&&['received','notification','reply_received','group_received','channel_received'].includes(event)){const now=clock();if(now-lastIncoming<500)return false;lastIncoming=now;}
  // Keep alerts from overlapping each other or flooding screen reader speech.
  stop();
  try{const audio=new AudioClass('./'+path);active=audio;activeEvent=event;audio.volume=settings.volume;
   if(wait)return await new Promise(resolve=>{let timer;const finish=ok=>{clearTimeoutFn(timer);if(active===audio){activeResolve=null;stop();}resolve(ok);};activeResolve=()=>{clearTimeoutFn(timer);resolve(false);};audio.onended=()=>finish(true);timer=setTimeoutFn(()=>finish(false),event==='voice_start'&&settings.choices.voice_start==='teepee'?2500:1000);Promise.resolve(audio.play()).catch(()=>finish(false));});
   audio.onended=()=>{if(active===audio){active=null;activeEvent=null;}};await audio.play();return true}catch{if(activeEvent===event)stop();return false;}
 }
 return {configure,play,stop,setCallCue,stopCall,retryCall,finishConnecting};
}
