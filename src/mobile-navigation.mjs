// Mobile layout is a presentation preference only: no separate reduced-feature client.
export const MOBILE_MEDIA_QUERY='(max-width: 700px), (pointer: coarse) and (max-width: 1024px)';
export function resolveLayout(preference,narrow){
 return preference==='mobile'||(preference!=='desktop'&&narrow)?'mobile':'desktop';
}
export const MAX_DOWNLOAD_BYTES=25*1024*1024;
export const canDownload=m=>!!(m?.file&&!m.restricted&&typeof m.file.name==='string'&&(!m.file.size||m.file.size<=MAX_DOWNLOAD_BYTES));
export function canJumpToOriginal(m,history){
 return !!m?.replyTo&&history.some(q=>q.id===m.replyTo);
}
// Pure touch-gesture state used by the UI. Scrolling/multi-touch/cancel never
// activates a message. Opening an action dialog is reversible/non-destructive.
export function createLongPress(activate,{wait=550,slop=12,setTimer=setTimeout,clearTimer=clearTimeout,now=()=>Date.now()}={}){
 let start=null,timer=null,suppressUntil=0;
 function reset(){if(timer!==null)clearTimer(timer);timer=null;start=null;}
 function cancel(){if(start)suppressUntil=now()+800;reset();}
 function invoke(){reset();suppressUntil=now()+800;activate();}
 return {
  down(e){
   if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
   if(e.isPrimary===false||start){cancel();return;}
   suppressUntil=0;start={id:e.pointerId,x:e.clientX,y:e.clientY};timer=setTimer(()=>{if(start)invoke()},wait);
  },
  move(e){if(start?.id===e.pointerId&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>slop)cancel();},
  cancel,
  up(e){if(start?.id===e.pointerId)reset();},
  context(e){e?.preventDefault?.();if(now()>=suppressUntil)invoke();},
  click(e){if(now()<suppressUntil&&e?.detail!==0){e?.preventDefault?.();return false;}activate();return true;}
 };
}
