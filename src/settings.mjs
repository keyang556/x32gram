// A native settings dialog with real categories only. Keep existing controls
// in their original DOM (not duplicated) and use native hidden for other pages.
export function createSettingsUI({$,onNavigate=()=>{},onClose=()=>{}}){
 const dialog=$('settingsDialog'),home=$('settingsHome'),title=$('settingsTitle'),back=$('settingsBack'),openButton=$('settingsBtn');
 const pages=[...dialog.querySelectorAll('[data-settings-section]')],navButtons=[...home.querySelectorAll('[data-settings-page]')];
 let selected=null,lastTrigger=null;
 function showHome({focus=true}={}){
  home.hidden=false;back.hidden=true;for(const page of pages)page.hidden=true;
  const target=selected&&navButtons.find(b=>b.dataset.settingsPage===selected);selected=null;
  if(focus)(target||title).focus();
 }
 function openPage(name,{focus=true}={}){
  const page=pages.find(p=>p.dataset.settingsSection===name);if(!page)return false;
  selected=name;home.hidden=true;back.hidden=false;
  for(const candidate of pages)candidate.hidden=candidate!==page;
  if(focus)page.querySelector('h3')?.focus();onNavigate(name);return true;
 }
 function open(page){
  if(!dialog.open){lastTrigger=document.activeElement;showHome({focus:false});dialog.showModal();title.focus();}
  if(page)openPage(page);
 }
 function close({returnFocus=true}={}){
  if(dialog.open){dialog.close();if(returnFocus&&lastTrigger?.isConnected)lastTrigger.focus();}
 }
 for(const b of navButtons)b.addEventListener('click',()=>openPage(b.dataset.settingsPage));
 home.addEventListener('keydown',e=>{
  if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  const i=navButtons.indexOf(e.target);if(i<0)return;e.preventDefault();
  const next=e.key==='Home'?0:e.key==='End'?navButtons.length-1:Math.max(0,Math.min(navButtons.length-1,i+(e.key==='ArrowUp'?-1:1)));navButtons[next]?.focus();
 });
 openButton.addEventListener('click',()=>open());
 back.addEventListener('click',()=>showHome());
 $('closeSettings').addEventListener('click',()=>close());
 dialog.addEventListener('cancel',e=>{if(selected){e.preventDefault();showHome()}});
 dialog.addEventListener('close',()=>{showHome({focus:false});onClose()});
 return {open,close,openPage,getPage:()=>selected};
}
