// Telegram distinguishes personal pins from shared pins. Always explicitly
// select the scope, and keep pin notifications disabled (silent: true).
export function validPinId(id){return Number.isInteger(id)&&id>0&&id<2147483647}
export function pinScopes(message,chat){
 if(!chat?.canPinMessages||!validPinId(message?.id)||message.serviceAction||message.raw?.className==='MessageEmpty')return [];
 return chat.isSelf?['self']:chat.type==='user'?['self','shared']:['shared'];
}
export function pinPermission(dialog){
 const e=dialog?.entity;
 if(!e||e.left||e.kicked||e.deleted||e.deactivated||['UserEmpty','ChatEmpty','ChatForbidden','ChannelForbidden'].includes(e.className))return false;
 if(dialog.isUser)return true;
 if(e.creator)return true;
 if(dialog.isChannel&&!dialog.isGroup)return !!e.adminRights?.editMessages;
 if(!dialog.isGroup)return false;
 if(e.adminRights)return !!e.adminRights.pinMessages;
 return !e.bannedRights?.pinMessages&&!e.bannedRights?.viewMessages&&!e.defaultBannedRights?.pinMessages&&!e.defaultBannedRights?.viewMessages;
}
export function pinRequestOptions(scope,pinned,chat){
 if(!['self','shared'].includes(scope))throw Error('PIN_SCOPE_INVALID');
 return {silent:true,unpin:!pinned,pmOneside:scope==='self'&&!chat.isSelf};
}
export function pinnedPage(rows,limit=50){
 const sorted=[...new Map(rows.filter(m=>validPinId(m?.id)&&m.pinned&&!m.serviceAction).map(m=>[m.id,m])).values()].sort((a,b)=>b.id-a.id);
 return {messages:sorted.slice(0,limit),more:sorted.length>limit};
}
