// A channel (including a megagroup) never supports deletion just for me.
// For other peer types use Telegram's revoke flag explicitly; the server
// remains authoritative about age, membership and administrator permissions.
export function deletionScopes(message,{isSelf=false,isChannel=false,isGroup=false,canModerate=false,isBot=false}={}){
 if(!Number.isSafeInteger(message?.id)||message.id<=0||message.id>=2147483647||message.serviceAction)return [];
 if(isSelf)return ['local'];
 if(isChannel)return message.out||canModerate?['everyone']:[];
 if(isGroup)return message.out||canModerate?['local','everyone']:['local'];
 return !isBot||message.out?['local','everyone']:['local'];
}
export function deleteShortcut(event){
 return event.key==='Delete'&&!event.repeat&&!event.defaultPrevented&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229;
}
export function afterDeletion(rows,removedId,selected){
 const index=rows.findIndex(m=>String(m.id)===String(removedId));
 const remaining=rows.filter(m=>String(m.id)!==String(removedId));
 const next=String(selected)===String(removedId)?remaining[index]??remaining[index-1]:remaining.find(m=>String(m.id)===String(selected));
 return {remaining,selected:next?String(next.id):null};
}
export async function verifiedDelete({getMessage,remove,dialog,message,scope}){
 const fresh=await getMessage(message.id);
 if(!fresh||fresh.id!==message.id||!deletionScopes(fresh,dialog).includes(scope))throw Error('MESSAGE_DELETE_NOT_ALLOWED');
 const result=await remove(fresh.id,scope==='everyone');
 if(!Array.isArray(result)||!result.length||result.some(r=>r?.className!=='messages.AffectedMessages'))throw Error('MESSAGE_DELETE_UNCONFIRMED');
 // Some requests silently ignore IDs which may not be deleted. Do not show
 // success until the same peer's message is absent from an authoritative read.
 if(await getMessage(message.id))throw Error('MESSAGE_DELETE_UNCONFIRMED');
 return true;
}
// Non-channel MTProto message IDs are account-wide; channels have separate
// ID spaces and must always be matched against the exact channel peer.
export function isDeletionForChat(event,chat){
 return !!chat&&(event.channelId===null?chat.channelBacked===false:chat.channelBacked===true&&String(chat.id)===String(event.channelId));
}
export function validDeletedIds(ids){
 return [...new Set((Array.isArray(ids)?ids:[]).filter(id=>Number.isSafeInteger(id)&&id>0&&id<2147483647))];
}
export const deleteRows=`刪除訊息|Delete message|删除消息|Eliminar mensaje|Удалить сообщение|Видалити повідомлення
只為我刪除|Delete for me|仅为我删除|Eliminar para mí|Удалить у меня|Видалити для мене
為所有人刪除|Delete for everyone|为所有人删除|Eliminar para todos|Удалить у всех|Видалити для всіх
刪除無法復原。請確認刪除範圍；為所有人刪除會影響其他聊天成員。|Deletion cannot be undone. Check the scope; deleting for everyone affects other chat members.|删除无法撤销。请确认删除范围；为所有人删除会影响其他聊天成员。|No se puede deshacer. Comprueba el alcance; eliminar para todos afecta a otros miembros del chat.|Удаление нельзя отменить. Проверьте область удаления; удаление у всех затронет других участников чата.|Видалення не можна скасувати. Перевірте область видалення; видалення для всіх вплине на інших учасників чату.
正在刪除訊息…|Deleting message…|正在删除消息…|Eliminando mensaje…|Удаление сообщения…|Видалення повідомлення…
無法確認刪除結果。請關閉並重新整理，確認訊息狀態。|Deletion could not be confirmed. Close and refresh to check the message.|无法确认删除结果。请关闭并重新加载，确认消息状态。|No se pudo confirmar la eliminación. Cierra y actualiza para comprobar el mensaje.|Не удалось подтвердить удаление. Закройте окно и обновите чат, чтобы проверить сообщение.|Не вдалося підтвердити видалення. Закрийте вікно й оновіть чат, щоб перевірити повідомлення.
已為我刪除訊息|Message deleted for me|已为我删除消息|Mensaje eliminado para mí|Сообщение удалено у меня|Повідомлення видалено для мене
已為所有人刪除訊息|Message deleted for everyone|已为所有人删除消息|Mensaje eliminado para todos|Сообщение удалено у всех|Повідомлення видалено для всіх
聚焦訊息時按 Delete 鍵可開啟刪除確認。|Press Delete on a focused message to open deletion confirmation.|聚焦消息时按 Delete 键可打开删除确认。|Pulsa Supr en un mensaje enfocado para abrir la confirmación de eliminación.|Нажмите Delete на сообщении в фокусе, чтобы открыть подтверждение удаления.|Натисніть Delete на повідомленні у фокусі, щоб відкрити підтвердження видалення.`;
