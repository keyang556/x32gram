// Telegram MTProto random_id deduplicates resubmissions of the same send.
// Keep the identifier and immutable payload in RAM. Never infer delivery from
// matching text, a new message, a timeout, or a failed retry. A successful
// response must be bound to the original random_id or short RPC response.
export function createSendAttempt(kind, randomId, payload){
 if(!['text','voice'].includes(kind)||randomId==null)throw Error('SEND_ATTEMPT_INVALID');
 const snapshot={...payload};
 if(payload.formatOptions)snapshot.formatOptions=structuredClone(payload.formatOptions);
 if(payload.prepared)snapshot.prepared=Object.freeze({...payload.prepared}); // Blob data are immutable
 return {kind,randomId,payload:Object.freeze(snapshot),phase:'ready',reviewed:false,acknowledgedId:null};
}
const validId=id=>Number.isSafeInteger(id)&&id>0&&id<2147483647;
export function noteAcknowledgement(attempt,id){
 if(validId(id)&&(!attempt.acknowledgedId||attempt.acknowledgedId===id))attempt.acknowledgedId=id;
}
export function canRetrySend(attempt){
 return attempt?.phase==='pending'&&attempt.reviewed&&!attempt.acknowledgedId;
}
export function reviewSend(attempt){if(attempt?.phase==='pending')attempt.reviewed=true;}
export async function runSendAttempt(attempt,send){
 if(attempt.phase!=='ready'&&!canRetrySend(attempt))return {status:'blocked'};
 const previouslyUncertain=attempt.phase==='pending';
 attempt.phase='sending';attempt.reviewed=false;
 let committed=false;
 try{
  const message=await send(attempt,()=>{committed=true;},id=>noteAcknowledgement(attempt,id));
  if(!committed||!validId(message?.id)||(attempt.acknowledgedId&&message.id!==attempt.acknowledgedId))throw Error('SEND_UNCONFIRMED');
  noteAcknowledgement(attempt,message.id);attempt.phase='sent';
  return {status:'sent',message};
 }catch{
  // A failed pre-commit retry cannot erase the earlier uncertain attempt.
  attempt.phase=committed||previouslyUncertain?'pending':'failed';
  return {status:attempt.phase==='pending'?'uncertain':'failed'};
 }
}
// Updates with an exact random_id or this RPC's own UpdateShortSentMessage
// can prove the message ID. Content/last-message comparisons cannot.
export function acknowledgedSendId(result,randomId){
 if(result?.className==='UpdateShortSentMessage')return validId(result.id)?result.id:null;
 const updates=result?.className==='UpdateShort'?[result.update]:result?.updates;
 if(!Array.isArray(updates))return null;
 const ids=[...new Set(updates.filter(u=>u?.className==='UpdateMessageID'&&String(u.randomId)===String(randomId)&&validId(u.id)).map(u=>u.id))];
 return ids.length===1?ids[0]:null;
}
