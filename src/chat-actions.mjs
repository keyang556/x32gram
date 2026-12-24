// Telegram per-chat notification/mark-as-unread settings are reversible
// account-backed operations (not a client-side hidden badge).
export const FOREVER_MUTE_UNTIL=2147483647;
export const hasUnread=dialog=>!!(dialog?.unread||dialog?.unreadMark);
// Message IDs are signed MTProto ints. Cross-peer quote references cannot be
// mistaken for a same-chat message with the same numeric id.
export function validOwnReply(message){
 return !message?.replyOutsideChat&&Number.isInteger(message?.replyTo)&&message.replyTo>0&&message.replyTo<2147483647;
}
export function boundedReplyContext(messages,targetId){
 // Never silently merge a disconnected historical window into current tail.
 const window=[...new Map((messages||[]).filter(m=>Number.isInteger(m?.id)&&m.id>0&&m.id<=targetId).map(m=>[m.id,m])).values()].sort((a,b)=>a.id-b.id);
 return window.some(m=>m.id===targetId)?window:null;
}
export function mergeMessageWindow(history,list,windowEnd=null){
 const map=new Map(history.map(m=>[m.id,m]));
 for(const m of list)if(windowEnd===null||m.id<=windowEnd)map.set(m.id,m);
 return [...map.values()].sort((a,b)=>a.id-b.id);
}
export const chatActionRows=`聊天室選單：{name}|Chat menu: {name}|聊天菜单：{name}|Menú del chat: {name}|Меню чата: {name}|Меню чату: {name}
靜音聊天室|Mute chat|静音聊天|Silenciar chat|Выключить звук чата|Вимкнути звук чату
取消靜音聊天室|Unmute chat|取消静音聊天|Activar sonido del chat|Включить звук чата|Увімкнути звук чату
聊天室已靜音|Chat muted|聊天已静音|Chat silenciado|Звук чата выключен|Звук чату вимкнено
聊天室已取消靜音|Chat unmuted|聊天已取消静音|Sonido del chat activado|Звук чата включён|Звук чату увімкнено
標記為已讀|Mark as read|标记为已读|Marcar como leído|Отметить прочитанным|Позначити прочитаним
將聊天室標記為未讀|Mark as unread|将聊天标记为未读|Marcar como no leído|Отметить непрочитанным|Позначити непрочитаним
聊天室已標記為已讀|Chat marked as read|聊天已标记为已读|Chat marcado como leído|Чат отмечен прочитанным|Чат позначено прочитаним
聊天室已標記為未讀|Chat marked as unread|聊天已标记为未读|Chat marcado como no leído|Чат отмечен непрочитанным|Чат позначено непрочитаним
正在載入原始訊息…|Loading original message…|正在加载原始消息…|Cargando mensaje original…|Загрузка исходного сообщения…|Завантаження початкового повідомлення…
無法讀取原始訊息，可能已被刪除或沒有存取權限。|The original message could not be retrieved; it may be deleted or inaccessible.|无法读取原始消息，可能已被删除或没有访问权限。|No se pudo recuperar el mensaje original; puede estar eliminado o no ser accesible.|Не удалось получить исходное сообщение: оно могло быть удалено или недоступно.|Не вдалося отримати початкове повідомлення: його могло бути видалено або воно недоступне.
目前顯示原始訊息及較舊訊息；按前往最新訊息返回最新清單。|Showing the original message and earlier messages. Use Go to newest message to return to the latest list.|当前显示原始消息及较早消息；按转到最新消息返回最新列表。|Se muestran el mensaje original y los anteriores. Usa Ir al último mensaje para volver a los más recientes.|Показано исходное сообщение и предыдущие. Перейдите к последнему сообщению, чтобы вернуться к новым.|Показано початкове та попередні повідомлення. Перейдіть до останнього повідомлення, щоб повернутися до нових.
已前往原始訊息|Opened original message|已转到原始消息|Mensaje original abierto|Открыто исходное сообщение|Відкрито початкове повідомлення
正在載入較舊訊息，請稍候。|Earlier messages are loading. Please wait.|正在加载较早消息，请稍候。|Cargando mensajes anteriores. Espera.|Загружаются предыдущие сообщения, подождите.|Завантажуються попередні повідомлення, зачекайте.
原始訊息位於其他聊天室|Original message is in another chat|原始消息位于其他聊天|El mensaje original está en otro chat|Исходное сообщение в другом чате|Початкове повідомлення в іншому чаті`;
