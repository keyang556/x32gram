// Telegram entity offsets are UTF-16 code units. Hidden text is never included
// in the normal display model; only an explicit disclosure or an own-message
// edit retrieves the original. WeakMap avoids serializing the original through
// the spoiler model (the Telegram adapter separately retains raw for protocol I/O).
const originals=new WeakMap();
export const SPOILER_MARKER='[spoiler]';
const low=n=>n>=0xdc00&&n<=0xdfff;
const high=n=>n>=0xd800&&n<=0xdbff;

export function spoilerRanges(raw,entities=[]){
 const text=String(raw??''),ranges=[];
 for(const e of Array.isArray(entities)?entities:[]){
  if(e?.className!=='MessageEntitySpoiler')continue;
  const start=e.offset,length=e.length,end=start+length;
  // A malformed range is not grounds to expose the purported hidden content.
  // Fail closed if it cannot be safely located.
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(length)||!Number.isSafeInteger(end)||length<=0||start<0||start>=text.length||end>text.length)return text.length?[[0,text.length]]:[];
  // Never split a surrogate pair when an entity has unusual boundaries.
  const left=start>0&&low(text.charCodeAt(start))&&high(text.charCodeAt(start-1))?start-1:start;
  const right=end<text.length&&high(text.charCodeAt(end-1))&&low(text.charCodeAt(end))?end+1:end;
  ranges.push([left,right]);
 }
 ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const merged=[];
 for(const [start,end] of ranges){
  const prev=merged.at(-1);
  if(prev&&start<=prev[1])prev[1]=Math.max(prev[1],end);
  else merged.push([start,end]);
 }
 return merged;
}
export function conceal(raw,ranges,marker=SPOILER_MARKER){
 const text=String(raw??'');let cursor=0,out='';
 for(const [start,end] of ranges){out+=text.slice(cursor,start)+marker;cursor=end;}
 return out+text.slice(cursor);
}
export function overlapsSpoiler(start,length,ranges){
 return ranges.some(([a,b])=>start<b&&start+length>a);
}
export function normalizeMessageSpoilers(raw,entities=[]){
 const text=String(raw??''),ranges=spoilerRanges(text,entities);
 if(!ranges.length)return {text,spoiler:null};
 const spoiler=Object.freeze({ranges:Object.freeze(ranges.map(x=>Object.freeze(x)))});
 originals.set(spoiler,text);
 return {text:conceal(text,ranges),spoiler};
}
export function publicMessageText(message,translate=x=>x){
 const model=message?.spoiler,original=originals.get(model);
 return original===undefined?String(message?.text??''):conceal(original,model.ranges,translate('[隱藏的劇透文字]'));
}
export function revealMessageText(model){return originals.get(model)??null;}
export function ownEditText(message){
 if(!message?.out||message.rich)return null;
 return message.spoiler?revealMessageText(message.spoiler):String(message.text??'');
}
// The plain-text editor cannot reliably relocate a Telegram spoiler entity
// after arbitrary edits. Preserve exact ranges only if unchanged; otherwise
// protect the entire replacement rather than sending the previously secret
// text in plaintext. Callers re-read the current server message first.
export function editedSpoilerRanges({originalText,entities,newText,keepSpoiler=false}){
 const original=String(originalText??''),replacement=String(newText??'');
 const ranges=spoilerRanges(original,entities);
 if(!replacement.length||(!ranges.length&&!keepSpoiler))return [];
 if(original===replacement&&ranges.length)return ranges;
 return [[0,replacement.length]];
}
