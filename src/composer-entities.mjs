// Telegram offsets use UTF-16, as do textarea selectionStart/selectionEnd.
// The plain textarea keeps the original keyboard/IME interaction. Formatting
// metadata is separate and never interpreted as HTML or markdown.
const styles=new Set(['MessageEntityBold','MessageEntityItalic','MessageEntityUnderline','MessageEntityStrike','MessageEntityCode','MessageEntitySpoiler','MessageEntityPre','MessageEntityBlockquote']);
const basic=new Set(['MessageEntityMention','MessageEntityHashtag','MessageEntityBotCommand','MessageEntityUrl','MessageEntityEmail','MessageEntityPhone','MessageEntityCashtag','MessageEntityBankCard']);
const extras=new Set(['MessageEntityTextUrl','MessageEntityCustomEmoji','MessageEntityMentionName']);
export const formatKinds=Object.freeze(['MessageEntityBold','MessageEntityItalic','MessageEntityUnderline','MessageEntityStrike','MessageEntityCode','MessageEntitySpoiler']);
const emojiBoundary=(s,i)=>i>0&&i<s.length&&s.charCodeAt(i-1)>=0xd800&&s.charCodeAt(i-1)<=0xdbff&&s.charCodeAt(i)>=0xdc00&&s.charCodeAt(i)<=0xdfff;
const invalid=()=>{throw Error('COMPOSER_FORMAT_UNSUPPORTED')};
const safeId=x=>{try{const s=String(x);if(/^\d{1,20}$/.test(s)&&BigInt(s)>0n)return s;}catch{}return invalid()};
export function snapshotEntities(text,entities=[]){
 text=String(text??'');
 if(!Array.isArray(entities)||entities.length>256)return invalid();
 return entities.map(e=>{
  const {className,offset,length}=e||{},end=offset+length;
  if(!styles.has(className)&&!basic.has(className)&&!extras.has(className))return invalid();
  if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(length)||offset<0||length<1||end>text.length||emojiBoundary(text,offset)||emojiBoundary(text,end))return invalid();
  const out={className,offset,length};
  if(className==='MessageEntityTextUrl'){if(typeof e.url!=='string'||e.url.length>8192||/[\u0000-\u001f\u007f]/u.test(e.url))return invalid();out.url=e.url;}
  else if(className==='MessageEntityPre'){if(typeof e.language!=='string'||e.language.length>128)return invalid();out.language=e.language;}
  else if(className==='MessageEntityBlockquote'){if(e.collapsed)out.collapsed=true;}
  else if(className==='MessageEntityCustomEmoji')out.documentId=safeId(e.documentId);
  else if(className==='MessageEntityMentionName')out.userId=safeId(e.userId);
  return out;
 }).sort((a,b)=>a.offset-b.offset||b.length-a.length);
}
export function buildTelegramEntities(Api,text,entities=[]){
 return snapshotEntities(text,entities).map(({className,...props})=>{
  // Construct only validated known Telegram classes. No HTML/Markdown parser.
  if(typeof Api[className]!=='function')return invalid();
  if(props.documentId)props.documentId=BigInt(props.documentId);
  if(props.userId)props.userId=BigInt(props.userId);
  return new Api[className](props);
 });
}
const edits=new WeakMap();
export function setEditEntities(message,entities){edits.set(message,entities);return message;}
export function getEditEntities(message,text){return snapshotEntities(text,message?.raw?.entities||edits.get(message)||[]);}

// Track each textarea edit as one changed span in UTF-16. Preserve entities
// disjoint from that span and resize ordinary style ranges when intersected.
// Do not relocate a hidden explicit link or semantic entity into unrelated
// text (fully replaced/crossing spans are dropped). No guessing of URL targets.
export function remapComposeEntities(originalText,newText,entities=[]){
 const original=String(originalText),next=String(newText),list=snapshotEntities(original,entities);
 if(original===next)return list;
 let start=0;while(start<original.length&&start<next.length&&original[start]===next[start])start++;
 while(emojiBoundary(original,start)||emojiBoundary(next,start))start--;
 let end=original.length,newEnd=next.length;
 while(end>start&&newEnd>start&&original[end-1]===next[newEnd-1]){end--;newEnd--;}
 while(emojiBoundary(original,end)||emojiBoundary(next,newEnd)){end++;newEnd++;}
 const delta=newEnd-end,result=[];
 for(const e of list){
  const a=e.offset,b=a+e.length;
  if(b<=start){result.push(e);continue;}
  if(a>=end){result.push({...e,offset:a+delta});continue;}
  if(styles.has(e.className)){
   // Style extends across edits within the range, but not beyond unaffected
   // boundaries. Completely deleting the style's text drops the range.
   const left=a<start?a:start,right=b>end?b+delta:newEnd;
   if(right>left)result.push({...e,offset:left,length:right-left});
   continue;
  }
  if(e.className==='MessageEntityTextUrl'&&a<start&&b>end&&newEnd+(b-end)>a){
   // An edit in the middle of a hyperlink label keeps the same explicit URL.
   result.push({...e,length:b+delta-a});
  }
 }
 return snapshotEntities(next,result);
}
// Existing spoiler content is protected across *all* arbitrary edits, as in
// alpha 20. Never publish formerly concealed characters as plaintext.
export function protectEditedSpoilers(originalText,currentText,currentEntities,keepSpoiler){
 const values=snapshotEntities(currentText,currentEntities);
 if(!keepSpoiler||!currentText.length||originalText===currentText)return values;
 return snapshotEntities(currentText,[...values.filter(e=>e.className!=='MessageEntitySpoiler'),{className:'MessageEntitySpoiler',offset:0,length:currentText.length}]);
}
export function applyComposeFormat(text,entities,className,start,end){
 if(!formatKinds.includes(className)||!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>text.length||emojiBoundary(text,start)||emojiBoundary(text,end))return null;
 const list=snapshotEntities(text,entities);
 if(list.some(e=>e.className===className&&e.offset<=start&&e.offset+e.length>=end))return list;
 // Merge adjoining/overlapping ranges of the same style. A selection never
 // actively removes spoilers or existing explicit links.
 let a=start,b=end,changed=true;
 const remaining=list.slice();
 while(changed){changed=false;for(let i=remaining.length-1;i>=0;i--){const e=remaining[i];if(e.className!==className||e.offset>b||e.offset+e.length<a)continue;a=Math.min(a,e.offset);b=Math.max(b,e.offset+e.length);remaining.splice(i,1);changed=true;}}
 return snapshotEntities(text,[...remaining,{className,offset:a,length:b-a}]);
}
export function deriveEditedEntities({originalText,originalEntities=[],newText,keepSpoiler=false,expectedText,expectedEntities,entities}){
 const original=snapshotEntities(originalText,originalEntities);
 if(expectedText!==undefined&&(expectedText!==originalText||JSON.stringify(snapshotEntities(expectedText,expectedEntities||[]))!==JSON.stringify(original)))throw Error('COMPOSER_EDIT_CHANGED');
 let next=entities===undefined?remapComposeEntities(originalText,newText,original):snapshotEntities(newText,entities);
 const hidden=original.filter(e=>e.className==='MessageEntitySpoiler');
 if((keepSpoiler||hidden.length)&&newText.length){
  // If text was unchanged but style data was lost during intervening edits,
  // don't trust the missing spoiler ranges. Reapply every original range.
  if(originalText===newText&&hidden.length){
   const covered=hidden.every(h=>next.some(e=>e.className===h.className&&e.offset<=h.offset&&e.offset+e.length>=h.offset+h.length));
   if(!covered)next=snapshotEntities(newText,[...next.filter(e=>e.className!=='MessageEntitySpoiler'),{className:'MessageEntitySpoiler',offset:0,length:newText.length}]);
  }else next=protectEditedSpoilers(originalText,newText,next,true);
 }
 return next;
}
// Remove only ordinary visual styles on explicit activation. Never reveal an
// original spoiler or strip a hidden explicit URL as a side effect.
export function clearComposeStyles(text,entities,start,end){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>text.length||emojiBoundary(text,start)||emojiBoundary(text,end))return null;
 const result=[];
 for(const e of snapshotEntities(text,entities)){
  const a=e.offset,b=a+e.length;
  if(!styles.has(e.className)||e.className==='MessageEntitySpoiler'||b<=start||a>=end){result.push(e);continue;}
  if(a<start)result.push({...e,length:start-a});
  if(b>end)result.push({...e,offset:end,length:b-end});
 }
 return snapshotEntities(text,result);
}
