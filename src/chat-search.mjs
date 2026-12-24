// Search only the selected chat. Never accept cross-peer results, invalid
// message IDs or a cursor that can repeat the previous page.
export const SEARCH_PAGE_SIZE=30;
export const SEARCH_QUERY_MAX=256;
const validId=id=>Number.isInteger(id)&&id>0&&id<2147483647;
export function searchRequest(query,before=0){
 const q=typeof query==='string'?query.trim():'';
 if(!q||q.length>SEARCH_QUERY_MAX||!(before===0||validId(before)))throw Error('CHAT_SEARCH_INVALID');
 return {q,before,limit:SEARCH_PAGE_SIZE};
}
export function searchPage(rows,{before=0,accept=()=>true,normalize=m=>m}={}){
 const messages=new Map();
 for(const raw of Array.from(rows||[]).slice(0,SEARCH_PAGE_SIZE)){
  if(!validId(raw?.id)||(before&&raw.id>=before)||!accept(raw))continue;
  const m=normalize(raw);
  if(m?.id===raw.id)messages.set(m.id,m);
 }
 const matches=[...messages.values()].sort((a,b)=>b.id-a.id);
 return {matches,next:rows?.length===SEARCH_PAGE_SIZE&&matches.length&&matches.at(-1).id>1?matches.at(-1).id:0};
}
export async function searchTelegramChat({client,inputPeer,id,peerId,normalize,query,before=0}){
 const request=searchRequest(query,before);
 const rows=await client.getMessages(inputPeer,{search:request.q,offsetId:request.before,limit:request.limit});
 return searchPage(rows,{before:request.before,normalize,accept:m=>{
  try{return !!m.peerId&&m.className!=='MessageEmpty'&&String(peerId(m.peerId))===String(id)}catch{return false}
 }});
}
