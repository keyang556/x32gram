// Peer-specific ordinary draft and independent parked edit. Keeping those two
// channels separate prevents an edited message (including spoiler text) from
// becoming a new message when editing is canceled or chat navigation occurs.
export const emptyDraft=()=>({text:'',replyTo:null,replyTarget:null,entities:[]});
export function ordinaryDraft(value){return {text:String(value?.text??''),replyTo:value?.replyTo??null,replyTarget:value?.replyTarget??null,entities:Array.isArray(value?.entities)?value.entities.slice():[]};}
export function createComposerDrafts(){
 const ordinary=new Map(),editing=new Map();
 return {
  read(id){return ordinaryDraft(ordinary.get(id));},
  save(id,draft){if(id)ordinary.set(id,ordinaryDraft(draft));},
  remove(id){ordinary.delete(id);},
  readEdit(id){return editing.get(id)||null;},
  saveEdit(id,draft){if(id)editing.set(id,{...draft,entities:draft.entities.slice()});},
  removeEdit(id){editing.delete(id);},
  dropReply(id,mid){const d=ordinary.get(id);if(d?.replyTo===mid)ordinary.set(id,{...d,replyTo:null,replyTarget:null});},
  clear(){ordinary.clear();editing.clear();}
 };
}
