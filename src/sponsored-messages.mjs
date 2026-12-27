import {Buffer} from 'buffer';
import {VIDEO_MAX_BYTES} from './video-player.mjs';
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
  // Asked for every time a channel video is started, so never cached.
  videoSponsors:async(id,msgId)=>{
   const {messages,startDelay,betweenDelay}=await client.invoke(new Api.messages.GetSponsoredMessages({peer:peer(id),msgId}));
   return {messages,startDelay,betweenDelay};
  },
  // A cached ad that is shown again was already counted.
  viewSponsor:async ad=>{
   if(viewed.has(ad))return;
   viewed.add(ad);
   try{await client.invoke(new Api.messages.ViewSponsoredMessage({randomId:ad.randomId}));}catch(e){viewed.delete(ad);throw e;}
  },
  clickSponsor:async(ad,{media=false,fullscreen=false}={})=>client.invoke(new Api.messages.ClickSponsoredMessage({randomId:ad.randomId,media,fullscreen})),
  // The first call has no option; Telegram answers with the choices.
  reportSponsor:async(ad,option=Buffer.alloc(0))=>{
   const result=sponsorReportResult(await client.invoke(new Api.messages.ReportSponsoredMessage({randomId:ad.randomId,option})));
   if(result.done==='hidden')cache.clear();
   return result;
  },
  // Still pictures only: a photo, or the preview of a video.
  sponsorPicture:async(media,width)=>{
   const source=media?.photo||media?.document||media,thumb=pictureSize(source?.sizes||source?.thumbs,width);
   if(!thumb)return null;
   const bytes=await client.downloadMedia(source,{thumb});
   return bytes?.length&&typeof bytes!=='string'?new Blob([bytes],{type:'image/jpeg'}):null;
  },
  sponsorVideo:async(ad,signal,progress)=>{
   const video=ad.media.document;
   const bytes=await client.downloadMedia(video,{signal,progressCallback:(done,total)=>progress(Number(done)/Number(total||1))});
   return new Blob([bytes],{type:video.mimeType});
  }
 };
}
const REPORT='channels.SponsoredMessageReportResult';
export function sponsorReportResult(result){
 if(result?.className===REPORT+'ChooseOption')return {title:result.title,options:result.options.map(({text,option})=>({text,option}))};
 if(result?.className===REPORT+'AdsHidden')return {done:'hidden'};
 if(result?.className===REPORT+'Reported')return {done:'reported'};
 throw Error('SPONSOR_REPORT_UNCONFIRMED');
}
// A sponsored video that can be played here, and whether it has sound.
export function sponsorVideo(ad){
 const document=ad.media?.document,video=document?.attributes?.find(a=>a.className==='DocumentAttributeVideo');
 if(!video||!/^video\//.test(document.mimeType)||!(Number(document.size)>0&&Number(document.size)<=VIDEO_MAX_BYTES))return null;
 return {sound:!video.nosound&&!document.attributes.some(a=>a.className==='DocumentAttributeAnimated')};
}
// The largest still picture up to this width, or the smallest one there is.
export function pictureSize(sizes,width){
 const still=(sizes||[]).filter(s=>['PhotoSize','PhotoSizeProgressive'].includes(s.className)).sort((a,b)=>a.w-b.w);
 return (still.filter(s=>s.w<=width).at(-1)||still[0])?.type;
}
