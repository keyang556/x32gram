// A local selection is bounded. Files are never concatenated into one buffer.
export const MAX_ATTACHMENTS=10;
export function attachmentError(files,maxBytes=Infinity,editing=false){
 if(!Array.isArray(files)||files.length>MAX_ATTACHMENTS)return 'ATTACHMENT_COUNT';
 if(editing&&files.length)return 'ATTACHMENT_EDIT';
 if(files.some(f=>!Number.isSafeInteger(f?.size)||f.size<=0))return 'ATTACHMENT_EMPTY';
 if(files.some(f=>f.size>maxBytes))return 'ATTACHMENT_SIZE';
 return '';
}
export function groupedAttachmentId(value){
 const s=value==null?'':String(value);return /^-?\d+$/.test(s)&&!/^[-]?0+$/.test(s)?s:null;
}
// A caller must notify immediately before issuing the irreversible send RPC.
// Upload/preparation alone has no message effect. When uncertain, never retry
// the attempted files automatically: keep only definitely unattempted files.
export async function sendAttachmentBatch({files,text='',group=false,signal,sendOne,sendGroup,onProgress=()=>{},onStage=()=>{}}){
 if(attachmentError(files)||!files.length||group&&files.length<2)throw new Error('ATTACHMENT_BATCH_INVALID');
 const size=files.reduce((n,f)=>n+f.size,0),sent=[],uncertain=[];
 let remaining=files.slice(),doneBytes=0,canceled=false,failed=false;
 const valid=m=>Number.isSafeInteger(m?.id)&&m.id>0;
 const notifyProgress=v=>{try{onProgress(v)}catch{}};
 const notifyStage=v=>{try{onStage(v)}catch{}};
 const advance=(v,prior,bytes)=>notifyProgress(Math.min(1,Math.max(0,(prior+Math.max(0,Math.min(1,Number(v)||0))*bytes)/size)));
 if(group){
  let committing=false;
  try{
   if(signal?.aborted)throw new DOMException('Aborted','AbortError');
   notifyStage({index:1,total:files.length,committing:false,group:true});
   const rows=await sendGroup(files,text,(v)=>advance(v,0,size),()=>{
    committing=true;notifyStage({index:1,total:files.length,committing:true,group:true});
   });
   if(!Array.isArray(rows)||rows.length!==files.length||!rows.every(valid)||new Set(rows.map(m=>m.id)).size!==rows.length||
      !groupedAttachmentId(rows[0].groupedId)||!rows.every(m=>groupedAttachmentId(m.groupedId)===groupedAttachmentId(rows[0].groupedId))){
    committing=true;throw Error('ATTACHMENT_GROUP_UNCONFIRMED');
   }
   sent.push(...rows);remaining=[];notifyProgress(1);
  }catch(e){
   if(committing){uncertain.push(...remaining);remaining=[];}
   canceled=!!signal?.aborted&&!committing;failed=!canceled;
  }
 }else{
  for(let i=0;i<files.length;i++){
   const file=files[i];let committing=false;
   try{
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    notifyStage({index:i+1,total:files.length,committing:false,group:false});
    const row=await sendOne(file,i===0?text:'',v=>advance(v,doneBytes,file.size),()=>{
     committing=true;notifyStage({index:i+1,total:files.length,committing:true,group:false});
    });
    if(!valid(row)||sent.some(m=>m.id===row.id)){committing=true;throw Error('ATTACHMENT_SEND_UNCONFIRMED');}
    sent.push(row);remaining.shift();doneBytes+=file.size;notifyProgress(doneBytes/size);
   }catch(e){
    if(committing){uncertain.push(file);remaining.shift();}
    canceled=!!signal?.aborted&&!committing;failed=!canceled;break;
   }
  }
 }
 return {sent,remaining,uncertain,canceled,failed,captionConsumed:sent.length>0||uncertain.length>0};
}
