// Shift+F10 and the dedicated Context Menu key are app commands only on
// owned chat/message rows. The browser's follow-up contextmenu event can
// target a newly focused dialog button rather than the original row.
export function contextMenuShortcut(e){
 return !e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&e.keyCode!==229&&
  (e.key==='ContextMenu'&&!e.shiftKey||e.key==='F10'&&!!e.shiftKey);
}
export function keyboardContextMenuEvent(e){
 return e.pointerType===''||(e.pointerType==null&&e.detail===0&&e.button===0);
}
