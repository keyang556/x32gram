// A chat opening uses its pre-read snapshot, not the watermark after the
// automatic read acknowledgement. A partial history never falsely claims to
// show the first unread message.
export const CHAT_ENTRY_CHOICES=Object.freeze(['unread','last','composer']);
export const normalizeChatEntry=value=>CHAT_ENTRY_CHOICES.includes(value)?value:'unread';
export function unreadSnapshot(chat){
 const count=Number.isInteger(chat?.unread)&&chat.unread>0?chat.unread:0;
 return !chat?.isSelf&&count?{count,watermark:Number.isInteger(chat.readInboxMaxId)&&chat.readInboxMaxId>=0?chat.readInboxMaxId:null}:null;
}
export function unreadBoundary(rows,snapshot){
 if(!snapshot||!rows?.length)return null;
 const incoming=rows.filter(m=>!m.out&&Number.isInteger(m.id)&&(!snapshot.endId||m.id<=snapshot.endId));
 const candidates=snapshot.watermark===null?incoming.slice(-snapshot.count):incoming.filter(m=>m.id>snapshot.watermark);
 if(!candidates.length)return null;
 const partial=candidates.length<snapshot.count&&(snapshot.watermark===null||rows[0].id>snapshot.watermark);
 return {id:candidates[0].id,partial};
}
export const entryRows=`將取代此瀏覽器的語言、版面、進入聊天室焦點與音效設定，不會影響登入或裝置權限。|This replaces language, layout, chat-entry focus and sound settings in this browser without affecting sign-in or device permissions.|将替换此浏览器的语言、布局、进入聊天焦点及音效设置，不会影响登录或设备权限。|Se reemplazarán idioma, diseño, foco de entrada y sonidos del navegador, sin afectar el inicio de sesión ni los permisos.|Будут заменены язык, раскладка, фокус при входе в чат и звуки без изменения входа или разрешений устройства.|Буде замінено мову, компонування, фокус під час відкриття чату та звуки без впливу на вхід чи дозволи.
進入聊天室時的焦點|Focus when opening a chat|进入聊天时的焦点|Foco al abrir un chat|Фокус при открытии чата|Фокус під час відкриття чату
未讀訊息分隔|Unread message divider|未读消息分隔|Separador de mensajes no leídos|Разделитель непрочитанных сообщений|Роздільник непрочитаних повідомлень
最後一則訊息|Last message|最后一条消息|Último mensaje|Последнее сообщение|Останнє повідомлення
訊息編輯區|Message input|消息输入框|Campo de mensaje|Поле сообщения|Поле повідомлення
未讀訊息|Unread messages|未读消息|Mensajes no leídos|Непрочитанные сообщения|Непрочитані повідомлення
較早的訊息|Earlier messages|较早的消息|Mensajes anteriores|Предыдущие сообщения|Попередні повідомлення
未讀訊息（還有較早的未讀訊息尚未載入）|Unread messages (earlier unread messages are not loaded)|未读消息（还有较早的未读消息尚未加载）|Mensajes no leídos (faltan mensajes anteriores)|Непрочитанные сообщения (более ранние ещё не загружены)|Непрочитані повідомлення (попередні ще не завантажено)
沒有未讀時，預設焦點會移至最後一則訊息；空聊天室會移至訊息編輯區。|If there are no unread messages, focus moves to the last message; in an empty chat it moves to the message input.|没有未读时，默认焦点会移至最后一条消息；空聊天会移至消息输入框。|Si no hay mensajes no leídos, el foco va al último mensaje; si el chat está vacío, va al campo de mensaje.|Если непрочитанных сообщений нет, фокус перейдёт на последнее сообщение, а в пустом чате — в поле ввода.|Якщо непрочитаних повідомлень немає, фокус перейде до останнього повідомлення, а в порожньому чаті — до поля вводу.
電腦版：三級標題為訊息分段與未讀訊息分隔，四級標題為每則訊息。|Desktop: level-three headings mark message sections and the unread divider; level-four headings identify individual messages.|电脑版：三级标题为消息分段与未读消息分隔，四级标题为每条消息。|Escritorio: los encabezados de nivel 3 marcan las secciones y mensajes no leídos; los de nivel 4 identifican cada mensaje.|На компьютере заголовки уровня 3 отмечают разделы и непрочитанные, уровня 4 — отдельные сообщения.|На комп’ютері заголовки рівня 3 позначають розділи та непрочитані, рівня 4 — окремі повідомлення.
聚焦未讀分隔後，向下鍵前往第一則已載入的未讀訊息。|From the unread divider, press Down to move to the first loaded unread message.|聚焦未读分隔后，向下键转到第一条已加载的未读消息。|Desde el separador, pulsa Abajo para ir al primer mensaje no leído cargado.|На разделителе нажмите вниз, чтобы перейти к первому загруженному непрочитанному сообщению.|На роздільнику натисніть вниз, щоб перейти до першого завантаженого непрочитаного повідомлення。
重新連線後尚有較新的訊息，請在聊天室選單前往最新訊息。|Newer messages remain after reconnecting. Use Go to latest messages in the chat menu.|重新连接后还有较新的消息，请在聊天菜单前往最新消息。|Quedan mensajes más recientes tras reconectar. Usa Ir a los mensajes más recientes en el menú del chat.|После переподключения есть более новые сообщения. Выберите переход к последним сообщениям в меню чата.|Після перепідключення є новіші повідомлення. Перейдіть до останніх повідомлень через меню чату.`;
