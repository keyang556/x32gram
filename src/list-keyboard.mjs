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
