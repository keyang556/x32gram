// One player in a dialog. Videos are loaded whole, so playback needs no server.
// shortcut: videos over this size can only be downloaded, until playback can stream.
export const VIDEO_MAX_BYTES=64*1024*1024;
export function createVideoPlayer({$,t}){
 const dialog=$('videoDialog'),title=$('videoTitle'),status=$('videoStatus'),progress=$('videoProgress'),video=$('videoPlayer'),extra=$('videoExtra');
 let state=null;
 async function open({name,load,nodes=[],opener}){
  if(document.querySelector('dialog[open]'))return;
  const s=state={opener,abort:new AbortController(),url:null};
  title.textContent=name;status.textContent=t('正在載入影片…');progress.value=0;progress.hidden=false;video.hidden=true;extra.replaceChildren(...nodes);
  dialog.showModal();title.focus();
  try{
   const blob=await load(s.abort.signal,value=>{if(state===s&&Number.isFinite(value))progress.value=value;});
   if(state!==s)return;
   if(!blob?.size||blob.size>VIDEO_MAX_BYTES)throw Error('VIDEO_INVALID');
   video.src=s.url=URL.createObjectURL(blob);video.hidden=false;progress.hidden=true;status.textContent=t('影片已載入。');
   if(document.activeElement===title)video.focus();
   if(!s.held)video.play().catch(()=>{}); // The browser may want a press on its own Play button.
  }catch{if(state===s)failed();}
 }
 function failed(){progress.hidden=true;if(document.activeElement===video)title.focus();video.hidden=true;status.textContent=t('無法播放此影片。');}
 video.addEventListener('error',()=>{if(state?.url)failed();});
 $('videoClose').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{
  const s=state;state=null;if(!s)return;
  s.abort.abort();video.pause();video.removeAttribute('src');video.load();if(s.url)URL.revokeObjectURL(s.url);
  extra.replaceChildren();status.textContent='';if(s.opener?.isConnected)s.opener.focus();
 });
 return {open,close:()=>{if(dialog.open)dialog.close()},pause:()=>{if(state)state.held=true;video.pause();}};
}
export const videoRows=`影片播放器|Video player|视频播放器|Reproductor de vídeo|Видеоплеер|Відеопрогравач
載入影片的進度|Video loading progress|加载视频的进度|Progreso de carga del vídeo|Ход загрузки видео|Перебіг завантаження відео
正在載入影片…|Loading the video…|正在加载视频…|Cargando el vídeo…|Загрузка видео…|Завантаження відео…
影片已載入。|Video loaded.|视频已加载。|Vídeo cargado.|Видео загружено.|Відео завантажено.
無法播放此影片。|This video cannot be played.|无法播放此视频。|No se puede reproducir este vídeo.|Не удалось воспроизвести это видео.|Не вдалося відтворити це відео.
播放贊助影片|Play sponsored video|播放赞助视频|Reproducir vídeo patrocinado|Воспроизвести рекламное видео|Відтворити рекламне відео`;
