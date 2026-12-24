// Short application feedback, not audio tracks. No playback or tracking service.
export const SOUND_SCHEMES=Object.freeze({
 telegram:Object.freeze({sent:'sounds/telegram/sent.wav',received:'sounds/telegram/received.wav',notification:'sounds/telegram/notification.mp3'}),
 minimal:Object.freeze({sent:'sounds/minimal/sent.wav',received:'sounds/minimal/received.wav',notification:'sounds/minimal/notification.wav'}),
 off:Object.freeze({})
});
export function normalizeSoundSettings(s={}){
 if(!s||typeof s!=='object')s={};
 return {scheme:Object.hasOwn(SOUND_SCHEMES,s.scheme)?s.scheme:'telegram',volume:Number.isFinite(s.volume)?Math.min(1,Math.max(0,s.volume)):.45};
}
export function createSoundPlayer({AudioClass=globalThis.Audio,clock=()=>Date.now()}={}){
 let settings=normalizeSoundSettings(),active=null,lastIncoming=-Infinity;
 function stop(){if(active){try{active.pause()}catch{}active=null}}
 function configure(next){settings=normalizeSoundSettings(next);if(settings.scheme==='off'||settings.volume===0)stop();else if(active)active.volume=settings.volume;}
 async function play(event,{preview=false}={}){
  const path=SOUND_SCHEMES[settings.scheme][event];
  if(!path||!settings.volume||!AudioClass)return false;
  if(event!=='sent'&&!preview){const now=clock();if(now-lastIncoming<500)return false;lastIncoming=now;}
  // Keep alerts from overlapping each other or flooding screen reader speech.
  stop();
  try{const audio=new AudioClass('./'+path);active=audio;audio.volume=settings.volume;await audio.play();return true}catch{return false;}
 }
 return {configure,play,stop};
}
