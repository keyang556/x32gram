// https://core.telegram.org/api/sponsored-messages
export const SPONSOR_CACHE_MS=5*60*1000;
export function createSponsoredMessages({client,Api,peer,now=Date.now}){
 // Holds the requests, so clearing also drops an answer that is still on its way.
 const cache=new Map(),viewed=new WeakSet();
 return {
  clear:()=>cache.clear(),
  sponsors:id=>{
   for(const [key,row] of cache)if(now()-row.time>=SPONSOR_CACHE_MS)cache.delete(key);
   let row=cache.get(id);
   if(!row){
    row={time:now(),ads:(async()=>(await client.invoke(new Api.messages.GetSponsoredMessages({peer:peer(id)}))).messages||[])()};
    cache.set(id,row);
    row.ads.catch(()=>{if(cache.get(id)===row)cache.delete(id);});
   }
   return row.ads;
  },
  // A cached ad that is shown again was already counted.
  viewSponsor:async ad=>{
   if(viewed.has(ad))return;
   viewed.add(ad);
   try{await client.invoke(new Api.messages.ViewSponsoredMessage({randomId:ad.randomId}));}catch(e){viewed.delete(ad);throw e;}
  },
  clickSponsor:async ad=>client.invoke(new Api.messages.ClickSponsoredMessage({randomId:ad.randomId}))
 };
}
