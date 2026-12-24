// The received MTProto activity flags are short-lived indications, never text.
// Ignore self activity, cancel actions, and topic-specific activity when the
// current chat shows the main conversation only.
export function typingUpdate(update,selfId){
 const type=update?.className,action=update?.action?.className;
 if(action!=='SendMessageTypingAction'||update.topMsgId)return null;
 if(type==='UpdateUserTyping'){
  const id=String(update.userId);return id!==String(selfId)?{type:'user',id}:null;
 }
 if(update.fromId?.className!=='PeerUser'||String(update.fromId.userId)===String(selfId))return null;
 if(type==='UpdateChatUserTyping')return {type:'chat',id:String(update.chatId)};
 if(type==='UpdateChannelUserTyping')return {type:'channel',id:String(update.channelId)};
 return null;
}
export function eligibleTypingSound({current,id,muted,visible,background,recording,callActive,modal}){
 return !!current&&current===id&&!muted&&visible&&!background&&!recording&&!callActive&&!modal;
}
