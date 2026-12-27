// Telegram custom folders use dialog filters, not numeric peer folder IDs.
// https://core.telegram.org/api/folders
export function normalizeFolders(filters,peerId){
 return (filters||[]).flatMap(f=>{
  if(!f||!['DialogFilter','DialogFilterChatlist'].includes(f.className)||!Number.isInteger(f.id))return [];
  const ids=list=>[...new Set((list||[]).flatMap(p=>{try{const id=peerId(p);return id!=null?[String(id)]:[]}catch{return []}}))];
  const title=typeof f.title==='string'?f.title:f.title?.text;
  if(typeof title!=='string'||!title.trim())return [];
  const flags=Object.fromEntries(['contacts','nonContacts','groups','broadcasts','bots','excludeMuted','excludeRead','excludeArchived'].map(k=>[k,!!f[k]]));
  return [{id:String(f.id),title,pinned:ids(f.pinnedPeers),include:ids(f.includePeers),exclude:ids(f.excludePeers),...flags,shared:f.className==='DialogFilterChatlist'}];
 });
}
export function uniqueDialogs(dialogs){
 return [...new Map(dialogs.map(d=>[String(d.id),d])).values()];
}
export function folderIncludes(folder,dialog){
 const id=String(dialog.id);
 if(folder.exclude?.includes(id))return false;
 if(folder.pinned?.includes(id)||folder.include?.includes(id))return true;
 if(folder.shared||dialog.community)return false;
 // Each category is distinct: bots shouldn't be included by the contacts flag.
 const type=dialog.type==='group'?'groups':dialog.type==='channel'?'broadcasts':dialog.bot?'bots':dialog.isContact?'contacts':'nonContacts';
 if(!folder[type])return false;
 if(folder.excludeArchived&&dialog.archived)return false;
 if(folder.excludeRead&&!dialog.forumUnreadUnknown&&!dialog.unread&&!dialog.unreadMark&&!dialog.unreadMentions)return false;
 if(folder.excludeMuted&&dialog.muted&&(!dialog.unreadMentions||dialog.archived))return false;
 return true;
}
export function sortedFolderDialogs(folder,dialogs){
 const order=new Map((folder.pinned||[]).map((id,i)=>[String(id),i]));
 return uniqueDialogs(dialogs).filter(d=>folderIncludes(folder,d)).map(d=>({...d,pinned:order.has(String(d.id))})).sort((a,b)=>{
  const pa=order.get(String(a.id)),pb=order.get(String(b.id));
  if(pa!=null||pb!=null)return (pa??Infinity)-(pb??Infinity);
  return (b.lastDate||0)-(a.lastDate||0);
 });
}
// Request explicitly included/pinned peers that are not in the paginated list.
export function missingFolderPeerIds(folder,loaded){
 const known=new Set(loaded.map(d=>String(d.id))),excluded=new Set(folder.exclude||[]);
 return [...new Set([...(folder.pinned||[]),...(folder.include||[])].map(String))].filter(id=>!known.has(id)&&!excluded.has(id));
}
// Keep a single advancing server iterator rather than repeatedly refetching
// a longer prefix. Consumers pause between batches and resume the same cursor.
export async function* scanDialogBatches(iterate,{batchSize=100}={}){
 if(!Number.isSafeInteger(batchSize)||batchSize<1||batchSize>100)throw Error('Invalid dialog batch size');
 for(const folder of [0,1]){
  let batch=[];
  for await(const d of iterate(folder)){
   if(!d?.id)continue;
   batch.push(d);
   if(batch.length===batchSize){yield batch;batch=[];}
  }
  if(batch.length)yield batch;
 }
}
export const FOLDER_SYNC_BATCH_LIMIT=30;
export function folderNeedsScan(folder){return !folder.shared&&['contacts','nonContacts','groups','broadcasts','bots'].some(k=>folder[k]);}
export function canForwardMessage(message,source){return !!message?.id&&!message.restricted&&!source?.restricted&&!message.serviceAction;}
export const folderForwardRows=`聊天室資料夾|Chat folders|聊天文件夹|Carpetas de chats|Папки чатов|Папки чатів
全部聊天室|All chats|所有聊天|Todos los chats|Все чаты|Усі чати
無法載入 Telegram 資料夾。|Could not load Telegram folders.|无法加载 Telegram 文件夹。|No se pudieron cargar las carpetas de Telegram.|Не удалось загрузить папки Telegram.|Не вдалося завантажити папки Telegram.
此資料夾依已載入的聊天室篩選；可載入更多。|This folder filters loaded chats; load more to see additional chats.|此文件夹按已加载的聊天筛选；可加载更多。|Esta carpeta filtra los chats cargados; carga más para ver otros chats.|В этой папке фильтруются загруженные чаты; можно загрузить ещё.|У цій папці фільтруються завантажені чати; можна завантажити ще.
已開啟資料夾 {name}|Opened folder {name}|已打开文件夹 {name}|Carpeta abierta: {name}|Открыта папка {name}|Відкрито папку {name}
選擇轉傳目的地|Choose a forward destination|选择转发目的地|Elegir destino del reenvío|Выберите, куда переслать|Виберіть, куди переслати
搜尋聊天室或使用者名稱|Search chats or usernames|搜索聊天或用户名|Buscar chats o nombres de usuario|Поиск по чатам или именам пользователей|Пошук чатів або імен користувачів
選擇聊天室後按轉傳，不會切換目前聊天室。|Choose a chat, then press Forward. Your current chat stays open.|选择聊天后按转发，不会切换当前聊天。|Elige un chat y pulsa Reenviar. Tu chat actual seguirá abierto.|Выберите чат и нажмите «Переслать». Текущий чат останется открытым.|Виберіть чат і натисніть «Переслати». Поточний чат залишиться відкритим.
轉傳至|Forward to|转发至|Reenviar a|Переслать в|Переслати до
轉傳至 {name}|Forward to {name}|转发至 {name}|Reenviar a {name}|Переслать в {name}|Переслати до {name}
已轉傳至 {name}|Forwarded to {name}|已转发至 {name}|Reenviado a {name}|Переслано в {name}|Переслано до {name}
正在轉傳…|Forwarding…|正在转发…|Reenviando…|Пересылается…|Пересилання…
無法轉傳。請檢查目的地與 Telegram 權限，再確認是否已送達。|Could not confirm forwarding. Check the destination and Telegram permissions, then check whether the message arrived.|无法确认转发。请检查目的地与 Telegram 权限，再确认是否已送达。|No se pudo confirmar el reenvío. Comprueba el destino y los permisos de Telegram y si llegó el mensaje.|Не удалось подтвердить пересылку. Проверьте получателя и разрешения Telegram, затем проверьте доставку.|Не вдалося підтвердити пересилання. Перевірте одержувача й дозволи Telegram, потім перевірте доставку.
無法載入轉傳目的地。|Could not load forwarding destinations.|无法加载转发目的地。|No se pudieron cargar los destinos del reenvío.|Не удалось загрузить получателей для пересылки.|Не вдалося завантажити одержувачів для пересилання.
正在同步完整資料夾，目前已檢查 {count} 個聊天室。|Syncing the full folder; {count} chats checked so far.|正在同步完整文件夹，目前已检查 {count} 个聊天。|Sincronizando la carpeta completa; {count} chats comprobados.|Синхронизация всей папки; проверено чатов: {count}.|Синхронізація всієї папки; перевірено чатів: {count}.
資料夾同步完成，共 {count} 個符合的聊天室。|Folder sync complete; {count} matching chats.|文件夹同步完成，共 {count} 个符合的聊天。|Carpeta sincronizada; {count} chats coincidentes.|Папка синхронизирована; подходящих чатов: {count}.|Папку синхронізовано; відповідних чатів: {count}.
資料夾尚未同步完成，已檢查 {count} 個聊天室。請按載入更多聊天繼續。|Folder sync is incomplete; {count} chats checked. Use Load more chats to continue.|文件夹尚未同步完成，已检查 {count} 个聊天。请按加载更多聊天继续。|La sincronización no ha terminado; {count} chats comprobados. Pulsa Cargar más chats para continuar.|Синхронизация не завершена; проверено {count} чатов. Нажмите «Загрузить другие чаты».|Синхронізацію не завершено; перевірено {count} чатів. Натисніть «Завантажити більше чатів».
資料夾同步中斷，清單可能不完整。請重新整理或載入更多聊天。|Folder sync interrupted; the list may be incomplete. Refresh or load more chats.|文件夹同步中断，列表可能不完整。请刷新或加载更多聊天。|Sincronización interrumpida; la lista podría estar incompleta. Actualiza o carga más chats.|Синхронизация прервана; список может быть неполным. Обновите или загрузите ещё чаты.|Синхронізацію перервано; список може бути неповним. Оновіть або завантажте більше чатів.
離線示範僅包含測試聊天室，並非您的 Telegram 資料。|The offline demo contains only sample chats, not your Telegram data.|离线演示仅包含测试聊天，并非您的 Telegram 数据。|La demostración sin conexión contiene solo chats de ejemplo, no tus datos de Telegram.|В автономной демонстрации только тестовые чаты, не ваши данные Telegram.|В автономній демонстрації лише тестові чати, а не ваші дані Telegram.`;
