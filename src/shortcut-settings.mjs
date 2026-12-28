export const COMMANDS=Object.freeze([
 ['saved','我的收藏','Primary+0'],['archive','封存的聊天室','Primary+9'],['filter','篩選已載入聊天','Primary+f'],
 ['chatMenu','聊天室選單','Primary+\\'],['previousFolder','上一個資料夾','Primary+Shift+ArrowUp'],['nextFolder','下一個資料夾','Primary+Shift+ArrowDown'],
 ['firstChat','第一個聊天室','Primary+Alt+Home'],['lastChat','最後一個聊天室','Primary+Alt+End'],
 ['previousChat','上一個聊天室','Alt+ArrowUp'],['nextChat','下一個聊天室','Alt+ArrowDown']
]);
const alternatives=['Alt+Shift+ArrowUp','Alt+Shift+ArrowDown','Alt+Shift+Home','Alt+Shift+End','Primary+Shift+1','Primary+Shift+2','Primary+Shift+3','Primary+Shift+4','Primary+Shift+5','Primary+Shift+6','Primary+Shift+7','Primary+Shift+8','Primary+Shift+9','Primary+Shift+0'];
export const SHORTCUT_OPTIONS=Object.freeze([...new Set([...COMMANDS.map(c=>c[2]),...alternatives])]);
export const defaultShortcuts=()=>Object.fromEntries(COMMANDS.map(([id,,key])=>[id,key]));
export function normalizeShortcuts(value){
 const out=defaultShortcuts(),used=new Set();
 // Reject malformed and colliding maps rather than silently changing a
 // command. An unbound command remains available via the relevant button.
 for(const [id,,fallback] of COMMANDS){
  const v=value?.[id]??fallback;
  if(v!==''&&!SHORTCUT_OPTIONS.includes(v)||v&&used.has(v))return defaultShortcuts();
  out[id]=v;if(v)used.add(v);
 }
 return out;
}
export function shortcutFromEvent(e,bindings,{inModal=false,inInput=false}={}){
 if(e.defaultPrevented||e.isComposing||e.keyCode===229||inModal||e.repeat||e.ctrlKey&&e.metaKey||e.getModifierState?.('AltGraph'))return null;
 const primary=e.ctrlKey||e.metaKey;
 const key=primary&&e.shiftKey&&/^Digit[0-9]$/.test(e.code||'')?e.code.slice(-1):e.key.length===1?e.key.toLowerCase():e.key;
 const combo=[primary?'Primary':'',e.altKey?'Alt':'',e.shiftKey?'Shift':'',key].filter(Boolean).join('+');
 const match=COMMANDS.find(([id])=>bindings[id]&&bindings[id]===combo);
 if(!match)return null;
 // Preserve editing behavior. Only the four original primary bindings
 // are allowed in text fields; all alternate bindings require list focus.
 if(inInput&&(!['saved','archive','filter','chatMenu'].includes(match[0])||match[2]!==combo))return null;
 return match[0];
}
// The old defaults are intentionally retained for users who never configure.
export function shortcutLabel(key,t){return key?key.replace('Primary','Ctrl / Command').replace('ArrowUp','↑').replace('ArrowDown','↓'):t('停用快捷鍵')}
export function createShortcutSettings({$,t,read,write}){
 let bindings;try{bindings=normalizeShortcuts(JSON.parse(read('shortcuts','null')))}catch{bindings=defaultShortcuts()}
 const rows=$('shortcutBindings'),search=$('shortcutSearch'),help=$('customShortcutHelp');
 const entries=COMMANDS.map(([id,label])=>{
  const li=document.createElement('li'),l=document.createElement('label'),select=document.createElement('select');
  select.id='shortcut-'+id;l.htmlFor=select.id;li.append(l,select);rows.append(li);
  select.addEventListener('change',()=>{
   const value=select.value;if(value&&COMMANDS.some(([other])=>other!==id&&bindings[other]===value)){render();return}
   bindings={...bindings,[id]:value};write('shortcuts',JSON.stringify(bindings));render();$('shortcutStatus').textContent=t('設定已儲存');
  });
  return {id,label,li,l,select};
 });
 function render(){
  const term=search.value.trim().toLocaleLowerCase();
  for(const {id,label,li,l,select} of entries){
   const text=t(label),current=bindings[id];l.textContent=text;li.hidden=!!term&&!text.toLocaleLowerCase().includes(term)&&!shortcutLabel(current,t).toLocaleLowerCase().includes(term);
   select.replaceChildren();
   for(const key of ['',...SHORTCUT_OPTIONS]){
    const o=document.createElement('option');o.value=key;o.textContent=shortcutLabel(key,t);
    o.disabled=!!key&&COMMANDS.some(([other])=>other!==id&&bindings[other]===key);select.append(o)
   }select.value=current;
  }
  help.replaceChildren();for(const [id,label] of COMMANDS){const li=document.createElement('li');li.textContent=t(label)+': '+shortcutLabel(bindings[id],t);help.append(li)}
 }
 search.addEventListener('input',render);
 $('shortcutReset').addEventListener('click',()=>{bindings=defaultShortcuts();write('shortcuts',JSON.stringify(bindings));render();$('shortcutStatus').textContent=t('設定已儲存')});
 render();return {render,getBindings:()=>({...bindings}),setBindings:value=>{bindings=normalizeShortcuts(value);write('shortcuts',JSON.stringify(bindings));render()},command:(e,opts)=>shortcutFromEvent(e,bindings,opts)};
}
