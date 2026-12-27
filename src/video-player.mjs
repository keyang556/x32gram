import {createVideoAds} from './video-ads.mjs';
// One player in a dialog. Videos are loaded whole, so playback needs no server.
// shortcut: videos over this size can only be downloaded, until playback can stream.
export const VIDEO_MAX_BYTES=64*1024*1024;
export function createVideoPlayer({$,t}){
 const dialog=$('videoDialog'),title=$('videoTitle'),status=$('videoStatus'),progress=$('videoProgress'),video=$('videoPlayer'),extra=$('videoExtra'),adBox=$('videoAd');
 let state=null;
 async function open({name,load,nodes=[],opener,ads=null,watch,adText,adControls}){
  if(document.querySelector('dialog[open]'))return;
  const s=state={opener,abort:new AbortController(),url:null,ads:null,timer:null,shown:null,watch,adText,adControls,watching:null};
  title.textContent=name;status.textContent=t('正在載入影片…');progress.value=0;progress.hidden=false;video.hidden=true;extra.replaceChildren(...nodes);
  dialog.showModal();title.focus();
  try{
   const [blob,sponsored]=await Promise.all([load(s.abort.signal,value=>{if(state===s&&Number.isFinite(value))progress.value=value;}),ads?.()]);
   if(state!==s)return;
   if(!blob?.size||blob.size>VIDEO_MAX_BYTES)throw Error('VIDEO_INVALID');
   video.src=s.url=URL.createObjectURL(blob);video.hidden=false;progress.hidden=true;status.textContent=t('影片已載入。');
   if(sponsored?.messages?.length){
    s.ads=createVideoAds(sponsored);let last=performance.now();
    s.timer=setInterval(()=>{const now=performance.now(),seconds=(now-last)/1000;last=now;if(!video.paused&&!video.ended&&!video.seeking){s.ads.advance(seconds);renderAd(s);}},250);
   }
   if(document.activeElement===title)video.focus();
   if(!s.held)video.play().catch(()=>{}); // The browser may want a press on its own Play button.
  }catch{if(state===s)failed();}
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
 function failed(){clearInterval(state.timer);clearAd(state);progress.hidden=true;if(document.activeElement===video)title.focus();video.hidden=true;status.textContent=t('無法播放此影片。');}
 video.addEventListener('error',()=>{if(state?.url)failed();});
 $('videoClose').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{
  const s=state;state=null;if(!s)return;
  s.abort.abort();clearInterval(s.timer);clearAd(s);video.pause();video.removeAttribute('src');video.load();if(s.url)URL.revokeObjectURL(s.url);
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
