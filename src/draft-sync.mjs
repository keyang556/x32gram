// Cloud draft sync is optional, stays in RAM and uses Telegram's own API.
// A server read precedes each write; Telegram has no atomic compare-and-set.
const types=new Set(['MessageEntityBold','MessageEntityItalic','MessageEntityUnderline','MessageEntityStrike','MessageEntitySpoiler','MessageEntityCode','MessageEntityPre','MessageEntityTextUrl','MessageEntityUrl','MessageEntityEmail','MessageEntityPhone','MessageEntityMention','MessageEntityHashtag','MessageEntityCashtag','MessageEntityBotCommand','MessageEntityBlockquote','MessageEntityBankCard']);
export function draftEntities(text,rows=[]){
 if(!Array.isArray(rows)||rows.length>100)throw Error('DRAFT_UNSUPPORTED');
 return rows.map(e=>{
  if(!types.has(e.className)||!Number.isInteger(e.offset)||!Number.isInteger(e.length)||e.offset<0||e.length<1||e.offset+e.length>text.length)throw Error('DRAFT_UNSUPPORTED');
  const o={className:e.className,offset:e.offset,length:e.length};
  if(e.className==='MessageEntityPre')o.language=String(e.language||'');
  if(e.className==='MessageEntityTextUrl'){
   if(typeof e.url!=='string'||e.url.length>2048)throw Error('DRAFT_UNSUPPORTED');o.url=e.url;
  }
  if(e.className==='MessageEntityBlockquote'&&e.collapsed)o.collapsed=true;
  return o;
 }).sort((a,b)=>a.offset-b.offset||b.length-a.length);
}
export function normalizeDraft(d){
 if(d==null||d.className==='DraftMessageEmpty')return {text:'',replyTo:null,entities:[]};
 if(d.className!=='DraftMessage'||typeof d.message!=='string'||d.message.length>16384||d.media||d.richMessage||d.suggestedPost||d.aiStyle||d.effect||d.noWebpage||d.invertMedia)throw Error('DRAFT_UNSUPPORTED');
 const reply=d.replyTo;
 if(reply&&(reply.className!=='InputReplyToMessage'||reply.topMsgId!=null||reply.replyToPeerId||reply.monoforumPeerId||reply.quoteText!=null||reply.quoteEntities?.length||reply.quoteRich?.length||reply.quoteOffset!=null||reply.todoItemId!=null||reply.pollOption!=null||!Number.isSafeInteger(reply.replyToMsgId)||reply.replyToMsgId<1))throw Error('DRAFT_UNSUPPORTED');
 return {text:d.message,replyTo:reply?.replyToMsgId||null,entities:draftEntities(d.message,d.entities||[])};
}
export function draftValue(d){
 const text=d?.text??'';
 if(typeof text!=='string'||text.length>16384)throw Error('DRAFT_UNSUPPORTED');
 const replyTo=d?.replyTo||null;
 if(replyTo&&(!Number.isSafeInteger(replyTo)||replyTo<1))throw Error('DRAFT_UNSUPPORTED');
 return {text,replyTo,entities:draftEntities(text,d?.entities||[]),replyTarget:d?.replyTarget||null};
}
const key=d=>JSON.stringify([d.text,d.replyTo,d.entities]);
export const equalDraft=(a,b)=>!!a&&!!b&&key(a)===key(b);
const empty=d=>d.text===''&&!d.replyTo&&!d.entities.length;
export function apiDraft(Api,peer,draft){
 const d=draftValue(draft);
 return new Api.messages.SaveDraft({peer,message:d.text,entities:d.entities.map(e=>{const {className,...options}=e;return new Api[className](options);}),replyTo:d.replyTo?new Api.InputReplyToMessage({replyToMsgId:d.replyTo}):undefined});
}
// Multiple peer records are kept only for this session; never localStorage.
export function createDraftSync({read,apply,status,canRead=()=>true,canSync=()=>true,delay=900,setTimer=setTimeout,clearTimer=clearTimeout}){
 let adapter=null,enabled=false,selected=null,epoch=0;
 const records=new Map();
 const valid=(s,e)=>enabled&&adapter&&epoch===e&&records.get(s.id)===s;
 const report=(s,kind)=>{s.kind=kind;if(s.id===selected)status(kind);};
 function local(s){return s.id===selected?draftValue(read()):s.local;}
 function adopt(s,d){
  if(s.id===selected&&!equalDraft(draftValue(read()),d)&&apply(d)===false){s.pending=false;s.conflict=null;report(s,'unsupported');return;}
  s.baseline=d;s.local=d;s.pending=false;s.conflict=null;
  report(s,'ready');
 }
 function conflict(s,d){s.conflict=d;s.pending=false;report(s,'conflict');}
 async function refresh(s,allowWrite=false,force=false){
  if(!enabled||!adapter||!canSync(s.id))return;
  if(s.id===selected&&!canRead()){schedule(s);return;}
  if(s.running){s.refreshAgain=true;return;}
  const a=adapter,e=epoch;s.running=true;
  try{
   const remote=draftValue(await a.getDraft(s.id));
   if(!valid(s,e)||!canSync(s.id))return;
   if(s.id===selected&&!canRead()){schedule(s);return;}
   const current=local(s);s.local=current;
   if(!s.baseline){
    // A nonempty preexisting local draft is never silently uploaded.
    if(empty(current)&&!s.pending){adopt(s,remote);return;}
    if(equalDraft(current,remote)){adopt(s,remote);return;}
    if(empty(remote)&&s.pending){s.baseline=remote;}
    else{conflict(s,remote);return;}
   }
   if(!equalDraft(remote,s.baseline)&&!equalDraft(remote,current)){
    if(!force&&(!s.pending&&equalDraft(current,s.baseline)&&s.id===selected)){adopt(s,remote);return;}
    if(!force){conflict(s,remote);return;}
   }
   if(equalDraft(current,remote)){adopt(s,remote);return;}
   if(!allowWrite||(!s.pending&&!force)){conflict(s,remote);return;}
   // Recheck lifetime after read and before any write. Only explicit changes
   // or a conflict choice can write. Capture the exact value being written.
   if(!valid(s,e)||!canSync(s.id))return;
   if(force&&!equalDraft(remote,s.conflict)){conflict(s,remote);return;}
   const revision=s.revision;
   if(!await a.saveCloudDraft(s.id,current))throw Error('DRAFT_SAVE_FAILED');
   if(!valid(s,e))return;
   s.baseline=current;s.conflict=null;
   if(revision===s.revision){s.pending=false;report(s,'saved');}
   else schedule(s);
  }catch(error){if(valid(s,e)){s.pending=false;s.conflict=null;report(s,error?.message==='DRAFT_UNSUPPORTED'?'unsupported':'error');}}
  finally{if(valid(s,e)){s.running=false;if(s.refreshAgain){s.refreshAgain=false;refresh(s,true);}else if(s.pending&&!s.timer)schedule(s);}}
 }
 function schedule(s){if(!canSync(s.id))return;if(s.timer)clearTimer(s.timer);s.timer=setTimer(()=>{s.timer=null;refresh(s,true);},delay);}
 function configure(a,on){epoch++;for(const s of records.values())if(s.timer)clearTimer(s.timer);records.clear();adapter=a;enabled=!!on&&!!a?.getDraft&&!!a?.saveCloudDraft;selected=null;status('off');}
 function activate(id){
  selected=id;if(!enabled||!id){status('off');return;}
  let value;try{value=draftValue(read());}catch{status('unsupported');return;}
  let s=records.get(id);
  if(!s){s={id,baseline:null,local:value,revision:0,pending:false,timer:null,running:false,kind:'loading'};records.set(id,s);}
  else{s.local=value;}
  status(s.kind);refresh(s,true);
 }
 function leave(){const s=records.get(selected);if(s){try{s.local=draftValue(read());}catch{} }selected=null;status('off');}
 function changed(){
  const s=records.get(selected);if(!enabled||!s)return;
  try{s.local=draftValue(read());}catch{report(s,'unsupported');return;}
  s.revision++;s.pending=true;
  if(s.kind==='unsupported'){s.pending=false;return;}
  if(s.conflict){s.pending=false;report(s,'conflict');return;}
  schedule(s);
 }
 function remoteChanged(id){const s=records.get(id);if(!enabled||!s)return;if(s.timer){clearTimer(s.timer);s.timer=null;}refresh(s,true);}
 function chooseCloud(){const s=records.get(selected);if(s?.conflict&&!s.running&&canRead()){s.revision++;adopt(s,s.conflict);}}
 function chooseLocal(){const s=records.get(selected);if(s?.conflict&&!s.running&&canRead()){s.revision++;s.pending=true;refresh(s,true,true);}}
 function retry(){const s=records.get(selected);if(s){s.revision++;refresh(s,true);}}
 return {configure,activate,leave,changed,remoteChanged,chooseCloud,chooseLocal,retry};
}
