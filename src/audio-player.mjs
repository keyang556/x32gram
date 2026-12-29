// Play voice messages and Telegram audio documents without downloading an
// entire large file into JS memory. Only recognized audio types are served.
import {loadWhole} from './video-stream.mjs';
export const MAX_AUDIO_BUFFER_BYTES=32*1024*1024;
export const AUDIO_RATES=Object.freeze([0.5,0.75,1,1.25,1.5,1.75,2,2.5,3]);
const types=new Map([
 ['audio/ogg','audio/ogg'],['application/ogg','audio/ogg'],['audio/opus','audio/opus'],['audio/webm','audio/webm'],
 ['audio/mpeg','audio/mpeg'],['audio/mp3','audio/mpeg'],['audio/mp4','audio/mp4'],['audio/x-m4a','audio/mp4'],
 ['audio/aac','audio/aac'],['audio/flac','audio/flac'],['audio/x-flac','audio/flac'],
 ['audio/wav','audio/wav'],['audio/wave','audio/wav'],['audio/x-wav','audio/wav']
]);
const extensions={ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',webm:'audio/webm',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',flac:'audio/flac',wav:'audio/wav'};
export const isAudioMessage=m=>!!(m&&!m.restricted&&['語音訊息','音訊'].includes(m.file?.kind)&&Number.isSafeInteger(m.file.size)&&m.file.size>0);
export function audioType(m){
 if(!isAudioMessage(m))return null;
 const type=String(m.raw?.media?.document?.mimeType||m.file.blob?.type||m.file.mimeType||'').split(';')[0].trim().toLowerCase();
 if(types.has(type))return types.get(type);
 if(type&&type!=='application/octet-stream')return null;
 if(m.file.kind==='語音訊息')return 'audio/ogg'; // Telegram voice note
 const extension=m.file.name?.split('.').at(-1)?.toLowerCase();
 return Object.hasOwn(extensions,extension)?extensions[extension]:null;
}
export function audioTime(seconds){
 if(!Number.isFinite(seconds)||seconds<0)return '';
 const whole=Math.floor(seconds),h=Math.floor(whole/3600),m=Math.floor(whole/60)%60,s=String(whole%60).padStart(2,'0');
 return h? h+':'+String(m).padStart(2,'0')+':'+s:m+':'+s;
}
export function clampSeek(seconds,duration){
 if(!Number.isFinite(seconds)||!Number.isFinite(duration)||duration<=0)return null;
 return Math.max(0,Math.min(duration,seconds));
}
export function createAudioPlayer({$,t,streams}){
 const panel=$('voicePlaybackPanel'),title=$('voicePlaybackTitle'),name=$('voicePlaybackName'),status=$('voicePlaybackStatus'),player=$('voicePlayback'),
 play=$('voicePlaybackToggle'),controls=$('voicePlaybackControls'),seek=$('voicePlaybackSeek'),rate=$('voicePlaybackRate'),
 back=$('voicePlaybackBack'),forward=$('voicePlaybackForward'),time=$('voicePlaybackTime'),volume=$('voicePlaybackVolume');
 let state=null,statusKey='';
 const current=s=>state===s&&!s.abort.signal.aborted&&s.valid();
 function note(key){statusKey=key;const label=t(key);if(status.textContent!==label)status.textContent=label;}
 function setPlayText(){const label=t(player.paused?'播放音訊':'暫停播放');if(label!==play.textContent)play.textContent=label;}
 function updateClock(){
  const duration=player.duration,position=player.currentTime;
  const available=clampSeek(position,duration)!==null&&player.seekable.length>0;
  for(const el of [seek,back,forward])el.disabled=!available;
  if(available){
   seek.max=String(duration);
   // Native key steps seek one second; don't overwrite in-progress input.
   if(!player.seeking)seek.value=String(position);
   seek.setAttribute('aria-valuetext',audioTime(Number(seek.value))+' / '+audioTime(duration));
   time.textContent=audioTime(position)+' / '+audioTime(duration);
  }else{
   seek.max='1';seek.value='0';seek.removeAttribute('aria-valuetext');time.textContent=audioTime(position);
  }
 }
 function clearMedia(s){
  clearTimeout(s.timer);s.abort.abort();s.release?.();s.release=null;
  player.pause();player.removeAttribute('src');player.load();
 }
 function close({restoreFocus=true}={}){
  const s=state;if(!s)return;state=null;
  const focused=panel.contains(document.activeElement);clearMedia(s);panel.hidden=true;
  name.textContent='';note('');controls.hidden=true;
  if(restoreFocus&&focused){if(s.opener?.isConnected)s.opener.focus();else s.focusFallback?.();}
 }
 function fail(s,key){
  if(!current(s))return;
  // Keep the Close control available and never leave a focused control hidden.
  if(controls.contains(document.activeElement)||document.activeElement===player)title.focus();
  controls.hidden=true;player.hidden=true;clearMedia(s);note(key);
 }
 async function show(s,url){
  if(!current(s))return;
  player.src=url;player.hidden=false;controls.hidden=false;
  play.disabled=false;rate.value='1';player.playbackRate=1;
  updateClock();setPlayText();
  try{await player.play();}catch{if(current(s)&&player.getAttribute('src')===url)note('請使用播放器開始播放。');}
 }
 async function buffered(s){
  if(!current(s))return;
  if(s.size>MAX_AUDIO_BUFFER_BYTES){fail(s,'瀏覽器無法串流此音訊，大小超過 32 MiB 緩衝上限。');return;}
  note('正在準備音訊…');
  try{
   const blob=await loadWhole({size:s.size,type:s.type,part:s.part},s.abort.signal,()=>{});
   if(!current(s))return;
   if(blob.size!==s.size)throw Error('AUDIO_SIZE_MISMATCH');
   const url=URL.createObjectURL(blob);s.release=()=>URL.revokeObjectURL(url);await show(s,url);
  }catch{fail(s,'無法播放此音訊。');}
 }
 async function open({message,part,valid,opener,focusFallback}){
  close({restoreFocus:false});
  if(!isAudioMessage(message)||typeof part!=='function'||!valid())return;
  const s=state={size:message.file.size,type:audioType(message),part,valid,opener,focusFallback,abort:new AbortController(),release:null,stream:null,timer:null,fallback:false};
  panel.hidden=false;player.hidden=true;controls.hidden=true;name.textContent=message.file.name||'';title.focus();note('正在準備音訊…');
  if(!s.type||!player.canPlayType(s.type)){fail(s,'瀏覽器不支援此音訊格式。');return;}
  try{
   const stream=await streams.open({size:s.size,type:s.type,part:s.part,signal:s.abort.signal});
   if(!current(s)){stream?.close();return;}
   if(!stream){s.fallback=true;await buffered(s);return;}
   s.stream=stream;s.release=stream.close;
   await show(s,stream.url);
  }catch{fail(s,'無法播放此音訊。');}
 }
 // Do not queue seek commands or move the native controls' focus.
 function move(seconds){
  const s=state,to=clampSeek(seconds,player.duration);
  if(!s||!current(s)||to===null)return;
  try{player.currentTime=to;seek.value=String(to);seek.setAttribute('aria-valuetext',audioTime(to)+' / '+audioTime(player.duration));time.textContent=audioTime(to)+' / '+audioTime(player.duration);}catch{note('無法跳轉音訊播放位置。');}
 }
 seek.addEventListener('input',()=>move(Number(seek.value)));
 back.addEventListener('click',()=>move(player.currentTime-10));
 forward.addEventListener('click',()=>move(player.currentTime+10));
 rate.addEventListener('change',()=>{
  const selected=Number(rate.value);
  if(AUDIO_RATES.includes(selected))try{player.playbackRate=selected;}catch{rate.value=String(player.playbackRate);}
 });
 volume.addEventListener('input',()=>{const percent=Number(volume.value);if(Number.isFinite(percent)&&percent>=0&&percent<=100)player.volume=percent/100;volume.value=String(Math.round(player.volume*100));volume.setAttribute('aria-valuetext',volume.value+'%');});
 player.addEventListener('volumechange',()=>{volume.value=String(Math.round(player.volume*100));volume.setAttribute('aria-valuetext',volume.value+'%');});
 player.addEventListener('ratechange',()=>{if(AUDIO_RATES.includes(player.playbackRate))rate.value=String(player.playbackRate);});
 play.addEventListener('click',()=>{
  const s=state,url=player.getAttribute('src');if(!s||!current(s)||!url)return;
  if(player.paused)player.play().catch(()=>{if(current(s)&&player.getAttribute('src')===url)note('無法播放此音訊。');});
  else player.pause();
 });
 for(const event of ['durationchange','loadedmetadata','timeupdate','seeked','progress','canplay','emptied'])player.addEventListener(event,()=>{
  if(state&&current(state)){updateClock();setPlayText();}
 });
 player.addEventListener('loadeddata',()=>{if(state&&current(state)&&player.readyState>=2)note('音訊已載入。');});
 for(const event of ['playing','pause','ended'])player.addEventListener(event,()=>{
  const s=state;if(!s||!current(s))return;clearTimeout(s.timer);setPlayText();if(event==='playing'&&!player.paused)note('');if(event==='ended'&&player.ended)note('音訊播放完畢。');
 });
 player.addEventListener('waiting',()=>{
  const s=state;if(!s||!current(s))return;clearTimeout(s.timer);
  s.timer=setTimeout(()=>{if(current(s)&&!player.paused&&player.readyState<3)note('正在準備音訊…');},2000);
 });
 player.addEventListener('error',()=>{
  const s=state;if(!s||!current(s)||!player.getAttribute('src')||!player.error)return;
  // Unsupported worker interception can fail before any bytes are read.
  // Never silently retry a stream with a whole-file download after a read.
  if(s.stream&&!s.stream.used()&&!s.fallback){
   s.fallback=true;s.release?.();s.release=s.stream=null;player.removeAttribute('src');player.load();
   if(controls.contains(document.activeElement)||document.activeElement===player)title.focus();
   controls.hidden=true;player.hidden=true;void buffered(s);
  }else fail(s,'無法播放此音訊。');
 });
 $('closeVoicePlayback').addEventListener('click',()=>close());
 panel.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented&&!event.isComposing){event.preventDefault();event.stopPropagation();close();}});
 return {open,close,refreshLocale:()=>{note(statusKey);setPlayText();},check:()=>{if(state&&!state.valid())close();}};
}
