// No whitespace-only or empty-file sends. The submit handler still validates
// account size and permissions; a prepared voice message uses its own send.
export function canSubmitMessage({text='',file,editing=false,busy=false,ready=true}={}){
 if(!ready||busy)return false;
 if(editing)return !!String(text).trim()&&!file;
 return (!!String(text).trim()||!!(file&&file.size>0))&&(!file||file.size>0);
}
