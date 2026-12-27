// One live Telegram client per deployment in the same browser storage context.
// Web Locks perform an atomic, non-blocking acquisition; the callback owns the
// lock until disconnect has completed. Never steal, expire or broadcast a lock
// (a background/frozen tab can still be connected). No account/session material
// enters its name. Lack of the atomic API is not proof of single-tab safety.
export function createTabOwnership(locks,scope){
 const name='x32gram:live:'+String(scope);
 let held=null,pending=null,releasing=null;
 function acquire(){
  if(releasing)return releasing.then(acquire);
  if(held)return Promise.resolve('owned');
  if(pending)return pending;
  if(typeof locks?.request!=='function')return Promise.resolve('unavailable');
  // A separate completion promise observes both errors and eventual release;
  // request() itself remains pending as long as this document holds the lock.
  pending=new Promise(resolve=>{
   let complete;
   const completion=new Promise(done=>{complete=done});
   try{
    const request=locks.request(name,{ifAvailable:true,mode:'exclusive'},lock=>{
     if(!lock){resolve('blocked');return;}
     return new Promise(unlock=>{
      held={unlock,completion};
      resolve('owned');
     });
    });
    Promise.resolve(request).then(complete,()=>{
     resolve('unavailable');complete();
    });
   }catch{resolve('unavailable');complete();}
  }).finally(()=>{pending=null;});
  return pending;
 }
 function release(){
  if(releasing)return releasing;
  if(!held)return Promise.resolve();
  const lease=held;held=null;
  releasing=lease.completion.finally(()=>{releasing=null;});
  lease.unlock();
  return releasing;
 }
 return {acquire,release,isOwned:()=>!!held};
}
