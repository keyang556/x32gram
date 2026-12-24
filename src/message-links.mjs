// MTProto entity offsets are UTF-16 code units, exactly JavaScript slice indexes.
// Only expose Telegram-declared URLs; never guess links from plain text or
// render markup supplied by other users. External links open only on activation.
export function messageLinks(text,entities=[]){
 const value=String(text??'');const result=[];
 for(const entity of entities||[]){
  if(!['MessageEntityUrl','MessageEntityTextUrl'].includes(entity.className))continue;
  const off=entity.offset,len=entity.length;
  if(!Number.isInteger(off)||!Number.isInteger(len)||off<0||len<1||off+len>value.length)continue;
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
