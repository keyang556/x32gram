// No whitespace-only or empty-file sends. The submit handler still validates
// account size and permissions; a prepared voice message uses its own send.
import {attachmentError} from './attachment-batch.mjs';
export function canSubmitMessage({text='',file,files=file?[file]:[],maxBytes=Infinity,editing=false,busy=false,ready=true}={}){
 if(!ready||busy)return false;
 if(attachmentError(files,maxBytes,editing))return false;
 return !!String(text).trim()||files.length>0;
}
