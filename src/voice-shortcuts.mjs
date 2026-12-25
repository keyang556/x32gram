// Unigram-style voice commands. Keep Ctrl+D native when no draft exists,
// and don't capture shortcuts in other panes, modals or IME composition.
export function voiceShortcut(e,{phase='idle',inside=false,inModal=false,sending=false,canStart=false}={}){
 if(!inside||inModal||e.defaultPrevented||e.isComposing||e.keyCode===229||!e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.getModifierState?.('AltGraph'))return null;
 const key=e.key?.toLowerCase();
 if(key==='d'){
  if(phase==='idle'&&!sending)return null;
  return e.repeat||sending?'block':'cancel';
 }
 if(key!=='r')return null;
 // Suppress refresh during the conversation even when the composer cannot
 // start another recording. A key held down must never send a recording.
 if(e.repeat||sending||phase==='requesting'||phase==='processing')return 'block';
 if(phase==='recording')return 'stopAndSend';
 if(phase==='ready')return 'send';
 return canStart?'start':'unavailable';
}
// A canceled or replaced draft must never be sent after async conversion.
export async function stopAndSendVoice(recorder,owner,isCurrent,send){
 const prepared=await recorder.stop();
 if(!prepared||!isCurrent(owner)||recorder.getPhase()!=='ready'||recorder.getPrepared()!==prepared)return false;
 return send(owner);
}
