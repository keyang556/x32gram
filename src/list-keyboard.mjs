// Keep native controls and normal Tab access. Only unmodified navigation
// keys are handled inside the named list or from its own search field.
export function listNavigationKey(e){
 if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return null;
 return ['ArrowUp','ArrowDown','Home','End'].includes(e.key)?e.key:null;
}
export function listTarget(key,index,length){
 if(length<=0)return -1;
 if(key==='Home')return 0;
 if(key==='End')return length-1;
 if(key==='ArrowUp')return index<0?length-1:Math.max(0,index-1);
 if(key==='ArrowDown')return index<0?0:Math.min(length-1,index+1);
 return -1;
}
export function installResultNavigation({input,results,selector='li > button:first-child',enabled=()=>true}){
 const rows=()=>[...results.querySelectorAll(selector)].filter(b=>!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&!b.hidden&&!b.closest('[hidden]'));
 function handle(e){
  if(!enabled())return;
  const key=listNavigationKey(e);if(!key)return;
  const buttons=rows(),fromInput=e.target===input;
  if(fromInput&&key!=='ArrowDown'&&key!=='ArrowUp')return;
  const idx=buttons.indexOf(e.target);if(!fromInput&&idx<0)return;
  const next=listTarget(key,idx,buttons.length);if(next<0)return;
  e.preventDefault();buttons[next].focus();
 }
 input.addEventListener('keydown',handle);results.addEventListener('keydown',handle);
}
export function installSelectNavigation({input,select,enabled=()=>true}){
 input.addEventListener('keydown',e=>{
  if(!enabled()||select.disabled||!select.options.length)return;
  const key=listNavigationKey(e);if(key!=='ArrowDown'&&key!=='ArrowUp')return;
  const options=[...select.options].filter(o=>!o.disabled&&!o.hidden);
  const next=listTarget(key,options.indexOf(select.selectedOptions[0]),options.length);
  if(next<0)return;
  e.preventDefault();select.value=options[next].value;select.dispatchEvent(new Event('change',{bubbles:true}));select.focus();
 });
}

// First-letter navigation only when the actual chat row owns focus.
// Ignore modifiers, IME/dead keys and nonletters; Shift permits uppercase.
export function chatLetterKey(e){
 if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey||e.getModifierState?.('AltGraph'))return null;
 return /^\p{L}$/u.test(e.key||'')?e.key:null;
}
const firstLetter=name=>{
 const letter=String(name??'').normalize('NFC').match(/\p{L}/u)?.[0];
 if(!letter)return undefined;
 // Fold Latin diacritics for common name matching without collapsing
 // distinct letters in Cyrillic or other scripts.
 return (/\p{Script=Latin}/u.test(letter)?letter.normalize('NFD').replace(/\p{M}/gu,''):letter).toLowerCase();
};
export function nextChatByLetter(key,index,names){
 const letter=firstLetter(key);if(!letter||!names.length)return -1;
 // Start after the focused row; wrap to cycle through matches. Only names
 // in the currently rendered folder/filter participate, not badges.
 for(let step=1;step<=names.length;step++){
  const next=(index+step)%names.length;
  if(firstLetter(names[next])===letter)return next;
 }
 return -1;
}
// Keep the native modal, buttons, Tab order, Enter/Space activation and
// Escape behavior. Arrow keys additionally move focus, never activate.
export function actionNavigationTarget(key,index,length){
 if(index<0||index>=length)return -1;
 if(key==='ArrowDown')return (index+1)%length;
 if(key==='ArrowUp')return (index+length-1)%length;
 return listTarget(key,index,length);
}
export function installActionNavigation(dialog){
 dialog.addEventListener('keydown',e=>{
  if(!dialog.open)return;
  const key=listNavigationKey(e);if(!key)return;
  const buttons=[...dialog.querySelectorAll('button')].filter(b=>!b.matches(':disabled')&&b.getAttribute('aria-disabled')!=='true'&&b.tabIndex>=0&&!b.closest('[hidden],[inert]')&&b.getClientRects().length);
  const next=actionNavigationTarget(key,buttons.indexOf(e.target),buttons.length);
  if(next<0)return;
  e.preventDefault();buttons[next].focus();
 });
}
