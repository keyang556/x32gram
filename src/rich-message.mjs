// Layer 237 RichMessage TL trees, not server-generated HTML. Bound every
// traversal and never expose arbitrary tags/attributes/active content.
import {messageLinks} from './message-links.mjs';
export const RICH_LIMITS=Object.freeze({nodes:320,chars:40000,depth:16,links:20});
const HEADINGS=Object.freeze({PageBlockTitle:'h1',PageBlockSubtitle:'h2',PageBlockHeader:'h3',PageBlockSubheader:'h4',...Object.fromEntries(Array.from({length:6},(_,i)=>['PageBlockHeading'+(i+1),'h'+(i+1)]))});
const INLINE=Object.freeze({TextBold:'strong',TextItalic:'em',TextUnderline:'u',TextStrike:'s',TextFixed:'code',TextMarked:'mark',TextSubscript:'sub',TextSuperscript:'sup'});
const plainBlocks=new Set(['PageBlockParagraph','PageBlockKicker','PageBlockFooter','PageBlockThinking']);
const array=x=>Array.isArray(x)?x:[];
const el=(tag,children=[],attrs={})=>({tag,children,...attrs});
const note=key=>({key});
const cls=x=>x?.className;
const concealedTree=nodes=>nodes.some(node=>node?.key==='隱藏的劇透文字（尚未支援顯示）。'||concealedTree(node?.children||[]));
function plain(nodes,t=x=>x){
 return nodes.map(n=>typeof n==='string'?n:n.key?t(n.key):plain(n.children||[],t)+(n.tag&&/^(h[1-6]|p|pre|li|blockquote)$/.test(n.tag)?'\n':'')).join('');
}
export function richMessageText(rich,t){return rich?plain(rich.nodes,t).trim():''}
export function normalizeRichMessage(raw){
 if(cls(raw)!=='RichMessage')return null;
 let nodes=0,chars=0,truncated=false,unsupported=false;const links=[];
 const consume=depth=>{
  if(depth>RICH_LIMITS.depth||nodes>=RICH_LIMITS.nodes){truncated=true;return false;}
  nodes++;return true;
 };
 const str=value=>{
  if(typeof value!=='string')return '';
  const left=Math.max(0,RICH_LIMITS.chars-chars);
  if(value.length>left)truncated=true;
  const out=value.slice(0,left);chars+=out.length;return out;
 };
 const many=(items,fn,d)=>{
  const result=[];
  if(array(items).length>RICH_LIMITS.nodes)truncated=true;
  for(const item of array(items).slice(0,RICH_LIMITS.nodes)){if(nodes>=RICH_LIMITS.nodes||chars>=RICH_LIMITS.chars){truncated=true;break;}result.push(...fn(item,d));}
  return result;
 };
 const unavailable=()=>{unsupported=true;return [note('此豐富訊息包含尚未支援的內容。')]};
 function text(x,d){
  if(!x||cls(x)==='TextEmpty')return [];
  if(!consume(d))return [];
  const kind=cls(x);
  if(kind==='TextPlain')return [str(x.text)];
  if(kind==='TextConcat')return many(x.texts,text,d+1);
  if(kind==='TextCustomEmoji')return [str(x.alt)];
  if(kind==='TextMath')return [el('code',[str(x.source)])];
  // Do not expose concealed spoiler text or execute bot/inline button actions.
  if(kind==='TextSpoiler')return [note('隱藏的劇透文字（尚未支援顯示）。')];
  const nested=x.text&&typeof x.text==='object'?text(x.text,d+1):[];
  if(Object.hasOwn(INLINE,kind))return [el(INLINE[kind],nested)];
  if(kind==='TextUrl'){
   const label=plain(nested).trim(),url=x.url;
   if(!concealedTree(nested)&&label&&typeof url==='string'&&url.length<=2048&&links.length<RICH_LIMITS.links){
    const link=messageLinks(label,[{className:'MessageEntityTextUrl',offset:0,length:label.length,url}])[0];
    if(link&&!links.some(l=>l.url===link.url))links.push(link);
   }
   return nested;
  }
  if(['TextEmail','TextPhone','TextAnchor','TextMentionName','TextDiff'].includes(kind))return nested;
  return [...nested,...unavailable()];
 }
 function item(x,d){
  if(!consume(d))return [];
  let content;
  if(['PageListItemText','PageListOrderedItemText'].includes(cls(x)))content=text(x.text,d+1);
  else if(['PageListItemBlocks','PageListOrderedItemBlocks'].includes(cls(x)))content=many(x.blocks,block,d+1);
  else content=unavailable();
  if(x?.checkbox)content=[note(x.checked?'已勾選：':'未勾選：'),...content];
  const value=Number(x?.num);
  return [el('li',content,Number.isSafeInteger(value)&&Math.abs(value)<=1e6?{value}:{})];
 }
 function block(x,d){
  if(!x||!consume(d))return [];
  const kind=cls(x);
  if(Object.hasOwn(HEADINGS,kind))return [el(HEADINGS[kind],text(x.text,d+1))];
  if(plainBlocks.has(kind))return [el('p',text(x.text,d+1))];
  if(kind==='PageBlockAuthorDate')return [el('p',text(x.author,d+1))];
  if(kind==='PageBlockPreformatted')return [el('pre',[el('code',text(x.text,d+1))])];
  if(kind==='PageBlockMath')return [el('pre',[el('code',[str(x.source)])])];
  if(kind==='PageBlockDivider')return [el('hr')];
  if(kind==='PageBlockAnchor')return []; // anchors never use sender-chosen DOM IDs.
  if(['PageBlockBlockquote','PageBlockPullquote','PageBlockBlockquoteBlocks'].includes(kind)){
   const body=kind==='PageBlockBlockquoteBlocks'?many(x.blocks,block,d+1):text(x.text,d+1);
   const caption=text(x.caption,d+1);
   return [el('blockquote',[...body,...(caption.length?[el('p',caption)]:[])])];
  }
  if(kind==='PageBlockList'||kind==='PageBlockOrderedList'){
   const ordered=kind==='PageBlockOrderedList';const start=x.start;
   return [el(ordered?'ol':'ul',many(x.items,item,d+1),ordered&&Number.isSafeInteger(start)&&Math.abs(start)<=1e6?{start}:{})];
  }
  if(kind==='PageBlockDetails')return [el('p',text(x.title,d+1)),...many(x.blocks,block,d+1)];
  if(kind==='PageBlockCover')return block(x.cover,d+1);
  if(kind==='PageBlockCollage'||kind==='PageBlockSlideshow')return [...many(x.items,block,d+1),el('p',text(x.caption?.text,d+1))];
  // A media caption remains readable, but nothing is fetched or executed.
  const caption=[...text(x.caption?.text,d+1),...text(x.caption?.credit,d+1)];
  return [el('p',unavailable()),...(caption.length?[el('p',caption)]:[])];
 }
 const content=many(raw.blocks,block,0);
 if(raw.part)content.push(el('p',[note('Telegram 只提供部分豐富訊息，尚未載入其餘內容。')]));
 if(truncated)content.push(el('p',[note('豐富訊息超過顯示上限，僅顯示部分內容。')]));
 return {nodes:content,links,partial:!!raw.part||truncated,unsupported};
}
// Renderer only receives the internal AST above. Even if corrupted, the
// allowlist and text nodes prevent untrusted markup or arbitrary attributes.
const TAGS=new Set(['h1','h2','h3','h4','h5','h6','p','pre','code','strong','em','u','s','mark','sub','sup','blockquote','ul','ol','li','hr']);
export function renderRichMessage(rich,doc,t){
 const fragment=doc.createDocumentFragment();
 function append(parent,ns){
  for(const n of ns){
   if(typeof n==='string'){parent.append(doc.createTextNode(n));continue;}
   if(n.key){parent.append(doc.createTextNode(t(n.key)));continue;}
   if(!TAGS.has(n.tag))continue;
   const element=doc.createElement(n.tag);
   if(n.tag==='ol'&&Number.isSafeInteger(n.start))element.start=n.start;
   if(n.tag==='li'&&Number.isSafeInteger(n.value))element.value=n.value;
   append(element,n.children||[]);parent.append(element);
  }
 }
 append(fragment,rich?.nodes||[]);return fragment;
}
