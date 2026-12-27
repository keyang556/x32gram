// Reports a view once the start and the end of the text were both on screen.
// Empty marks are watched, because enlarged text can be taller than the screen.
// shortcut: jumping from start to end skips the middle, only matters for text
// over two screens tall; Telegram's ads are far shorter.
export function sponsorViewWatch(onView){
 const waiting=new Map();
 const observer=new IntersectionObserver(entries=>{for(const {isIntersecting,target} of entries){
  const row=waiting.get(target);if(!isIntersecting||!row)continue;
  waiting.delete(target);observer.unobserve(target);
  row.left.delete(target);if(!row.left.size)onView(row.ad);
 }});
 return {
  disconnect:()=>observer.disconnect(),
  marks(ad){
   const row={ad,left:new Set()};
   return [0,1].map(()=>{const el=document.createElement('div');row.left.add(el);waiting.set(el,row);observer.observe(el);return el});
  }
 };
}
