// Telegram Desktop-compatible navigation, limited to commands supported by
// this page. Do not hijack unmodified screen-reader letters, editing keys,
// native browser tab/window controls, modal dialogs, or IME composition.
export function shortcutCommand(e,{inModal=false,inInput=false}={}){
 if(e.defaultPrevented||e.isComposing||e.keyCode===229||inModal||e.repeat)return null;
 const key=e.key.toLowerCase(),primary=(e.ctrlKey||e.metaKey)&&!(e.ctrlKey&&e.metaKey);
 if(primary&&!e.altKey&&!e.shiftKey){
  if(key==='0')return 'saved';
  if(key==='9')return 'archive';
  if(key==='f')return 'filter';
  if(key==='\\')return 'chatMenu';
 }
 if(primary&&e.shiftKey&&!e.altKey&&!inInput){
  if(key==='arrowup')return 'previousFolder';
  if(key==='arrowdown')return 'nextFolder';
 }
 if(primary&&e.altKey&&!e.shiftKey&&!inInput){
  if(key==='home')return 'firstChat';
  if(key==='end')return 'lastChat';
 }
 // Dedicated chat movement: Alt+Up/Down, when not editing a field.
 if(!inInput&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
  if(key==='arrowup')return 'previousChat';
  if(key==='arrowdown')return 'nextChat';
 }
 return null;
}
export function adjacentChat(dialogs,current,delta){
 if(!dialogs.length)return null;
 const index=dialogs.findIndex(d=>d.id===current);
 return dialogs[Math.max(0,Math.min(dialogs.length-1,index<0?0:index+delta))]?.id??null;
}
