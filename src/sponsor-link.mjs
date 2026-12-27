import {isTelegramLink,reviewMessageLink} from './message-links.mjs';
// The link of a sponsored message, or nothing when its address is not safe.
export function sponsorLink(t,ad,{onClick,review}){
 const label=ad.buttonText||t('開啟'),url=reviewMessageLink({url:ad.url,label})?.url;if(!url)return [];
 const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=label+t('（新分頁）');
 const activate=e=>{
  if(e.type==='auxclick'&&e.button!==1)return;
  onClick();
  if(!isTelegramLink(url)){e.preventDefault();review({url,label},link);}
 };
 link.addEventListener('click',activate);link.addEventListener('auxclick',activate);
 return [link];
}
