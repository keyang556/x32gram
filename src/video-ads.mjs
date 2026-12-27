// https://core.telegram.org/api/sponsored-messages#getting-sponsored-video-advertisements
// Counts seconds of playback only, so pausing the video pauses everything.
export function createVideoAds({messages=[],startDelay=0,betweenDelay=0}={}){
 const queue=[...messages];let ad=null,wait=startDelay,age=0;
 const hide=()=>{ad=null;wait=betweenDelay;};
 return {
  current:()=>ad,
  canHide:()=>!!ad&&age>=(ad.minDisplayDuration||0),
  hide,
  stop:()=>{queue.length=0;ad=null;},
  advance:seconds=>{
   if(ad){age+=seconds;if(age>=(ad.maxDisplayDuration??Infinity))hide();return;}
   wait-=seconds;if(wait<=0&&queue.length){ad=queue.shift();age=0;}
  }
 };
}
