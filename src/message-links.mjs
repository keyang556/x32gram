import {spoilerRanges,overlapsSpoiler} from './message-spoilers.mjs';
// MTProto entity offsets are UTF-16 code units, exactly JavaScript slice indexes.
// Only expose Telegram-declared URLs; never guess links from plain text or
// render markup supplied by other users. External links open only on activation.
export function messageLinks(text,entities=[]){
 const value=String(text??'');const result=[],concealed=spoilerRanges(value,entities);
 for(const entity of entities||[]){
  if(!['MessageEntityUrl','MessageEntityTextUrl'].includes(entity.className))continue;
  const off=entity.offset,len=entity.length;
  if(!Number.isInteger(off)||!Number.isInteger(len)||off<0||len<1||off+len>value.length||overlapsSpoiler(off,len,concealed))continue;
  const label=value.slice(off,off+len);
  let url;
  try{const raw=entity.className==='MessageEntityTextUrl'?entity.url:label;
   if(typeof raw!=='string'||/[\r\n\u0000-\u001f]/u.test(raw))continue;
   url=new URL(/^https?:\/\//i.test(raw)?raw:entity.className==='MessageEntityUrl'&&!/^[a-z][a-z0-9+.-]*:/i.test(raw)?'https://'+raw:raw);
  }catch{continue}
  if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password)continue;
  if(!result.some(x=>x.url===url.href))result.push({label,url:url.href,host:url.hostname});
 }
 return result;
}

// Telegram's list of its own hosts, which sponsored messages open without asking.
// https://core.telegram.org/api/sponsored-messages#displaying-sponsored-messages
export function isTelegramLink(url){
 return /(^|\.)(telegram\.(org|me|dog)|t\.me|te\.?legra\.ph|graph\.org|fragment\.com|telesco\.pe)$/.test(new URL(url).hostname);
}

// Review on-device only. Never request or fetch the link, including redirects.
// URL.hostname is ASCII (IDNs use punycode), and href is the canonical target.
export function reviewMessageLink(link){
 const raw=String(link?.url??'');
 if(/[\u0000-\u0020\u007f]/u.test(raw))return null;
 let url;try{url=new URL(raw)}catch{return null}
 if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password)return null;
 const label=String(link?.label??'');
 const controls=/[\u0000-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u;
 const shownLabel=label.replace(/[\u0000-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu,c=>'[U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')+']');
 let displayed=null;
 const candidate=label.trim();
 if(!controls.test(candidate)&&!/[\s]/u.test(candidate)){
  try{
   // A bare dotted host is a URL-looking label, not arbitrary linked prose.
   if(/^https?:\/\//i.test(candidate))displayed=new URL(candidate);
   else if(/^[^/?#]+\.[^/?#]+(?:[/?#]|$)/u.test(candidate))displayed=new URL('https://'+candidate);
  }catch{}
 }
 const warnings=[];
 if(displayed&&displayed.hostname!==url.hostname)warnings.push('顯示的網域與實際目的地不同。');
 else if(!displayed||displayed.href!==url.href)warnings.push('連結文字與實際網址不同，請確認目的地。');
 if(url.protocol==='http:')warnings.push('此網址使用未加密的 HTTP。');
 if(url.hostname.split('.').some(part=>part.startsWith('xn--')))warnings.push('此網址含國際化網域名稱，請注意相似字元。');
 if(controls.test(label))warnings.push('連結文字含不可見或文字方向控制字元。');
 return {url:url.href,host:url.host,label:shownLabel,warnings};
}
