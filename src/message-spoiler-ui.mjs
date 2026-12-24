import {revealMessageText} from './message-spoilers.mjs';

// Keep the original content out of DOM, accessible names, hrefs, and live
// regions until an explicit native button activation. An updated message
// closes its old disclosure before rendering, so new text isn't exposed
// under an earlier user's reveal decision.
export function renderMessageSpoiler(row,message,{primary,t,onFocus,say}){
 const model=message.spoiler,doc=row.ownerDocument;
 let toggle=row.querySelector(':scope > .message-spoiler-toggle');
 let panel=row.querySelector(':scope > .message-spoiler-text');
 if(!model){
  if(doc.activeElement===toggle||doc.activeElement===panel)primary.focus({preventScroll:true});
  toggle?.remove();panel?.remove();return;
 }
 if(!toggle){
  toggle=doc.createElement('button');toggle.type='button';toggle.className='message-spoiler-toggle';
  panel=doc.createElement('p');panel.className='message-spoiler-text';panel.dir='auto';panel.id='message-spoiler-text-'+String(message.id);
  toggle.setAttribute('aria-controls',panel.id);
  const hidden=()=>{
   toggle.setAttribute('aria-expanded','false');toggle.textContent=t('顯示劇透文字');
   panel.hidden=true;panel.tabIndex=-1;panel.textContent='';
  };
  hidden();
  const show=()=>{
   const content=revealMessageText(toggle.spoilerModel);if(content===null)return;
   toggle.setAttribute('aria-expanded','true');toggle.textContent=t('隱藏劇透文字');
   panel.textContent=content;panel.hidden=false;panel.tabIndex=toggle.tabIndex;
  };
  toggle.addEventListener('focus',onFocus);panel.addEventListener('focus',onFocus);
  toggle.addEventListener('click',()=>{
   if(toggle.getAttribute('aria-expanded')==='true'){hidden();say('劇透文字已隱藏。');}
   else {show();if(!panel.hidden)say('劇透文字已顯示。');}
  });
  row.insertBefore(toggle,primary.nextElementSibling);toggle.after(panel);
 }
 if(toggle.spoilerModel!==model){
  const wasFocused=doc.activeElement===panel;
  toggle.spoilerModel=model;toggle.setAttribute('aria-expanded','false');panel.hidden=true;panel.tabIndex=-1;panel.textContent='';
  if(wasFocused)toggle.focus({preventScroll:true});
 }
 toggle.textContent=t(toggle.getAttribute('aria-expanded')==='true'?'隱藏劇透文字':'顯示劇透文字');
}
