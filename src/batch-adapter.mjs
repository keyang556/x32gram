import {validBatchIds,validateBatchRows,batchCanForward} from './batch-actions.mjs';

// Re-resolve the dialog and validate every message against the exact
// same peer. IDs are not globally unique for channel messages.
export function createBatchAdapter({client,peer,getDialog,normalize,peerId}){
 const exact=(row,id)=>row?.className==='Message'&&row.peerId&&String(peerId(row.peerId))===String(id);
 async function batchMessages(id,ids){
  const ordered=validBatchIds(ids),dialog=getDialog(id);
  if(!dialog)throw Error('BATCH_NOT_AVAILABLE');
  const input=peer(id),entity=await client.getEntity(input);
  if(!entity||String(peerId(entity))!==String(id))throw Error('BATCH_WRONG_PEER');
  const freshDialog={...dialog,entity};
  const rows=Array.from(await client.getMessages(input,{ids:ordered}));
  if(rows.some(row=>!exact(row,id)))throw Error('BATCH_WRONG_PEER');
  return validateBatchRows(ordered,rows.map(row=>normalize(row,freshDialog)));
 }
 async function forwardBatch(id,ids,targetId){
  const originals=await batchMessages(id,ids),target=getDialog(targetId);
  if(!target||!batchCanForward(originals,{restricted:getDialog(id)?.entity?.noforwards}))throw Error('BATCH_FORWARD_NOT_ALLOWED');
  const destination=peer(targetId),result=await client.forwardMessages(destination,{messages:originals.map(m=>m.id),fromPeer:peer(id)});
  // Require the server to confirm each newly sent message in the destination.
  const candidates=Array.from(result||[]).filter(m=>exact(m,targetId));
  const outputIds=[...new Set(candidates.map(m=>m.id).filter(mid=>Number.isInteger(mid)&&mid>0&&mid<2147483647))];
  if(!outputIds.length||outputIds.length>originals.length)return {messages:[],total:originals.length};
  const fresh=Array.from(await client.getMessages(destination,{ids:outputIds}));
  const messages=fresh.filter(m=>exact(m,targetId)&&outputIds.includes(m.id)&&m.out).map(m=>normalize(m,target));
  const unique=[...new Map(messages.map(m=>[m.id,m])).values()];
  return {messages:unique,total:originals.length};
 }
 return {batchMessages,forwardBatch};
}
