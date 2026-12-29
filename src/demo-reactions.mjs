import {normalizeReactions,reactionCanOpen,reactionCanList,reactionChange,sameReactionSelection,REACTOR_PAGE_SIZE} from './message-reactions.mjs';
const options=['👍','👎','❤️','🔥','👏','🎉','😁','😢'].map(emoji=>({kind:'emoji',emoji,key:'e:'+emoji}));
const single=(emoji,count,order=null)=>({kind:'emoji',emoji,key:'e:'+emoji,count,order});
export function createDemoReactionAdapter(dialogs,list){
 const rowsByMessage=new Map();
 const demoMessage=list('1').find(m=>m.id===36);
 demoMessage.reactions={results:[single('👍',31),single('❤️',1,0)],selectionKnown:true,canSeeList:true,tags:false};
 const rows=Array.from({length:31},(_,i)=>({...single('👍',0),key:`demo-${i}/e:👍`,peerId:String(i+100),name:'Demo member '+(i+1),my:false}));
 rows.push({...single('❤️',0),key:'self/e:❤️',peerId:'self',name:'',my:true});
 rowsByMessage.set('1/36',rows);
 function find(id,mid){
  const chat=dialogs.find(c=>c.id===id),message=chat&&list(id).find(m=>m.id===mid);
  if(!chat||!reactionCanOpen(message,chat))throw Error('REACTIONS_NOT_AVAILABLE');
  return {chat,message};
 }
 function details(id,mid){
  const {chat,message}=find(id,mid);
  const reactions=message.reactions||normalizeReactions(null);
  return structuredClone({mid,reactions,available:options,limit:3,uniqueLimit:11,canMutate:true,canList:reactionCanList(message,chat)});
 }
 return {
  getReactionDetails:async(id,mid)=>details(id,mid),
  changeReaction:async(id,mid,emoji,add,expected,signal)=>{
   const {chat,message}=find(id,mid),d=details(id,mid);
   if(signal?.aborted||!sameReactionSelection(expected,d.reactions))throw Error('REACTIONS_CHANGED');
   const next=reactionChange(d,emoji,add),results=d.reactions.results.map(r=>({...r}));
   let row=results.find(r=>r.emoji===emoji);
   if(add){if(row)row.count++;else results.push(single(emoji,1));}else if(row)row.count--;
   for(const r of results)r.order=next.includes(r.emoji)?next.indexOf(r.emoji):null;
   message.reactions={...d.reactions,canSeeList:chat.type==='group',results:results.filter(r=>r.count>0)};
   const key=id+'/'+mid,reactors=(rowsByMessage.get(key)||[]).filter(r=>!r.my||r.emoji!==emoji);
   if(add)reactors.push({...single(emoji,0),key:'self/e:'+emoji,peerId:'self',name:'',my:true});
   rowsByMessage.set(key,reactors);
   return {mid,reactions:structuredClone(message.reactions)};
  },
  listReactors:async(id,mid,offset=null)=>{
   const d=details(id,mid);if(!d.canList)throw Error('REACTIONS_LIST_NOT_ALLOWED');
   if(offset!==null&&!/^\d+$/.test(offset))throw Error('REACTIONS_LIST_INVALID');
   const start=offset===null?0:Number(offset),all=rowsByMessage.get(id+'/'+mid)||[];
   if(!Number.isSafeInteger(start)||start<0||start>all.length)throw Error('REACTIONS_LIST_INVALID');
   const end=start+REACTOR_PAGE_SIZE;
   return structuredClone({rows:all.slice(start,end),count:all.length,next:end<all.length?String(end):null});
  }
 };
}
