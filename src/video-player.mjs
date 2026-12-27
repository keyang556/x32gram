import {createVideoAds} from './video-ads.mjs';
import {createVideoStreams,loadWhole} from './video-stream.mjs';
// One player in a dialog. Videos are streamed. Where the browser cannot do that,
// for example in some private windows, they are loaded whole first.
export function createVideoPlayer({$,t,streams=createVideoStreams()}){
 const dialog=$('videoDialog'),title=$('videoTitle'),status=$('videoStatus'),progress=$('videoProgress'),video=$('videoPlayer'),extra=$('videoExtra'),adBox=$('videoAd');
 let state=null;
 async function open({name,source,nodes=[],opener,ads=null,watch,adText,adControls}){
  if(document.querySelector('dialog[open]'))return;
  const s=state={opener,source,stream:null,abort:new AbortController(),url:null,release:null,waiting:null,ads:null,timer:null,shown:null,watch,adText,adControls,watching:null};
  title.textContent=name;status.textContent=t('正在載入影片…');progress.value=0;progress.hidden=true;video.hidden=true;extra.replaceChildren(...nodes);
  dialog.showModal();title.focus();
  try{
   const [url,sponsored]=await Promise.all([address(s,source),ads?.()]);
   if(state!==s)return;
   if(sponsored?.messages?.length){
    s.ads=createVideoAds(sponsored);let last=performance.now();
    s.timer=setInterval(()=>{const now=performance.now(),seconds=(now-last)/1000;last=now;if(!video.paused&&!video.ended&&!video.seeking&&video.readyState>2){s.ads.advance(seconds);renderAd(s);}},250);
   }
   show(s,url);
  }catch{if(state===s)failed();}
 }
 function show(s,url){
  progress.hidden=true;video.src=s.url=url;video.hidden=false;
  if(document.activeElement===title)video.focus();
  if(!s.held)video.play().catch(()=>{}); // The browser may want a press on its own Play button.
 }
 async function address(s,source){
  const stream=await streams.open(source);
  if(state!==s){stream?.close();return null;}
  if(!stream)return whole(s,source);
  s.stream=stream;s.release=stream.close;return stream.url;
 }
 async function whole(s,source){
  progress.hidden=false;
  const url=URL.createObjectURL(await loadWhole(source,s.abort.signal,value=>{if(state===s)progress.value=value;}));
  s.release=()=>URL.revokeObjectURL(url);if(state!==s)s.release();
  return url;
 }
 // Some browsers do not let a service worker answer their video player.
 async function withoutStream(s){
  s.stream.close();s.stream=s.url=s.release=null;
  if(document.activeElement===video)title.focus();
  video.hidden=true;status.textContent=t('正在載入影片…');
  try{const url=await whole(s,s.source);if(state!==s)return;show(s,url);}
  catch{if(state===s)failed();}
 }
 function clearAd(s){
  const focused=adBox.contains(document.activeElement);
  s.watching?.disconnect();s.watching=null;s.shown=null;adBox.replaceChildren();adBox.hidden=true;if(focused)video.focus();
 }
 // Full screen shows the video alone, which would conceal the ad.
 function leaveFullScreen(){
  if(document.fullscreenElement===video)document.exitFullscreen().catch(()=>{});
  if(video.webkitDisplayingFullscreen)video.webkitExitFullscreen(); // iPhone
 }
 for(const event of ['fullscreenchange','webkitbeginfullscreen'])video.addEventListener(event,()=>{if(state?.shown)leaveFullScreen();});
 function renderAd(s){
  const ad=s.ads.current();
  if(ad!==s.shown){
   clearAd(s);if(!ad)return;
   s.shown=ad;s.watching=s.watch();
   leaveFullScreen();
   const hide=document.createElement('button');hide.type='button';hide.className='videoAdHide';hide.hidden=true;hide.textContent=t('隱藏此贊助訊息');hide.addEventListener('click',()=>{s.ads.hide();clearAd(s);});
   adBox.append(...s.adText(ad,s.watching),...s.adControls(ad),hide);adBox.hidden=false;
  }
  if(ad)adBox.querySelector('.videoAdHide').hidden=!s.ads.canHide();
 }
 // Using an ad pauses the video, so the ad cannot disappear meanwhile.
 adBox.addEventListener('click',e=>{if(e.target.closest('a,button,summary')&&!e.target.closest('.videoAdHide'))video.pause();});
 function failed(){clearInterval(state.timer);clearTimeout(state.waiting);state.release?.();clearAd(state);progress.hidden=true;if(document.activeElement===video)title.focus();video.hidden=true;status.textContent=t('無法播放此影片。');}
 video.addEventListener('error',()=>{const s=state;if(!s?.url)return;if(s.stream&&!s.stream.used())void withoutStream(s);else failed();});
 video.addEventListener('loadeddata',()=>{if(state)status.textContent=t('影片已載入。');});
 // Playback that stops for longer because the next part is late says so.
 video.addEventListener('waiting',()=>{const s=state;if(!s)return;clearTimeout(s.waiting);s.waiting=setTimeout(()=>{if(!video.paused)status.textContent=t('正在載入影片…');},2000);});
 for(const event of ['playing','pause'])video.addEventListener(event,()=>{const s=state;if(!s)return;clearTimeout(s.waiting);if(status.textContent===t('正在載入影片…')&&video.readyState>2)status.textContent='';});
 $('videoClose').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{
  const s=state;state=null;if(!s)return;
  s.abort.abort();clearInterval(s.timer);clearTimeout(s.waiting);clearAd(s);video.pause();video.removeAttribute('src');video.load();s.release?.();
  extra.replaceChildren();status.textContent='';if(s.opener?.isConnected)s.opener.focus();
 });
 return {open,close:()=>{if(dialog.open)dialog.close()},pause:()=>{if(state)state.held=true;video.pause();},stopAds:()=>{if(state?.ads){state.ads.stop();clearAd(state);}}};
}
export const videoRows=`影片播放器|Video player|视频播放器|Reproductor de vídeo|Видеоплеер|Відеопрогравач
載入影片的進度|Video loading progress|加载视频的进度|Progreso de carga del vídeo|Ход загрузки видео|Перебіг завантаження відео
正在載入影片…|Loading the video…|正在加载视频…|Cargando el vídeo…|Загрузка видео…|Завантаження відео…
影片已載入。|Video loaded.|视频已加载。|Vídeo cargado.|Видео загружено.|Відео завантажено.
無法播放此影片。|This video cannot be played.|无法播放此视频。|No se puede reproducir este vídeo.|Не удалось воспроизвести это видео.|Не вдалося відтворити це відео.
影片：{name}|Video: {name}|视频：{name}|Vídeo: {name}|Видео: {name}|Відео: {name}
播放影片|Play video|播放视频|Reproducir vídeo|Воспроизвести видео|Відтворити відео
隱藏此贊助訊息|Hide this sponsored message|隐藏此赞助消息|Ocultar este mensaje patrocinado|Скрыть это рекламное сообщение|Приховати це рекламне повідомлення
播放贊助影片|Play sponsored video|播放赞助视频|Reproducir vídeo patrocinado|Воспроизвести рекламное видео|Відтворити рекламне відео`;
