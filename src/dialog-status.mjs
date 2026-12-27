// Dialog badges use the actual server flags, not names or message text.
// https://core.telegram.org/constructor/dialog and /constructor/{user,channel}
const positiveInt=value=>Number.isInteger(value)&&value>0?value:0;
const nonzero=value=>value!=null&&String(value)!=='0';
export function normalizeDialogStatus(wrapper, now=Date.now()/1000){
 const d=wrapper.dialog||{}, entity=wrapper.entity||{};
 return {
  pinned:!!wrapper.pinned, unreadMark:!!d.unreadMark, unread:positiveInt(d.unreadCount??wrapper.unreadCount),
  unreadMentions:positiveInt(d.unreadMentionsCount),unreadReactions:positiveInt(d.unreadReactionsCount),
  muted:Number(d.notifySettings?.muteUntil||0)>now,
  verified:!!entity.verified,scam:!!entity.scam,fake:!!entity.fake,premium:!!entity.premium,
  bot:!!entity.bot,thirdPartyVerified:nonzero(entity.botVerificationIcon),
  archived:d.folderId===1,forum:!!entity.forum,forumUnreadUnknown:!!entity.forum&&!!wrapper.forumUnreadUnknown,
  readOutboxMaxId:Number.isInteger(d.readOutboxMaxId)?d.readOutboxMaxId:null,
  readInboxMaxId:Number.isInteger(d.readInboxMaxId)?d.readInboxMaxId:null,
  latest:wrapper.message?.id&&wrapper.message.id===d.topMessage?{id:wrapper.message.id,out:!!wrapper.message.out}:null,
 };
}
// The latest outgoing receipt is private-chat only. It cannot be inferred from
// unreadCount=0, and a group/broadcast receipt does not mean everyone has read.
export function lastOutgoingRead(dialog){
 const d=dialog||{};
 if(d.type!=='user'||d.isSelf||d.bot||!d.latest?.out||!Number.isInteger(d.readOutboxMaxId))return null;
 return d.latest.id<=d.readOutboxMaxId;
}
export function dialogBadges(dialog,t,{includeUnread=true}={}){
 const d=dialog||{}, labels=[];
 // Warnings take precedence over trust badges, as in Android's DialogCell.
 if(d.scam)labels.push(t('詐騙'));
 if(d.fake)labels.push(t('假冒'));
 if(!d.scam&&!d.fake){
  if(d.verified)labels.push(t('已驗證'));
  if(d.thirdPartyVerified)labels.push(t('第三方驗證'));
 }
 if(d.pinned)labels.push(t('已置頂'));
 if(d.muted)labels.push(t('已靜音'));
 if(d.archived)labels.push(t('已封存'));
 if(d.premium&&!d.isSelf)labels.push('Premium');
 if(d.bot)labels.push(t('機器人'));
 if(d.forum)labels.push(t('論壇'));
 if(includeUnread){
  if(d.forum&&d.forumUnreadUnknown)labels.push(t('未讀數量更新中'));
  else if(d.unread>0)labels.push(t('{count} 則未讀',{count:d.unread}));
  else if(d.unreadMark)labels.push(t('標記為未讀'));
  else if(Number.isInteger(d.unread))labels.push(t('沒有未讀訊息'));
  if(d.unreadMentions>0)labels.push(t('有未讀提及'));
  if(d.unreadReactions>0)labels.push(t('有未讀表情回應'));
  const read=lastOutgoingRead(d);
  if(read!==null)labels.push(t(read?'最新傳送訊息已讀':'最新傳送訊息未讀'));
 }
 return labels;
}
// A duplicate send event must not increase the count or replace a newer message.
export function noteDialogMessage(dialog,message,{visible=false}={}){
 if(!dialog||!Number.isInteger(message?.id)||message.id<=(dialog.latest?.id||0))return false;
 dialog.latest={id:message.id,out:!!message.out};
 if(!message.out){
  if(dialog.forum)dialog.forumUnreadUnknown=true;
  else if(message.id>(dialog.readInboxMaxId||0))dialog.unread=(dialog.unread||0)+1;
 }
 return true;
}
export function noteDialogRead(dialog,maxId){
 if(!dialog||!Number.isInteger(maxId)||dialog.forum)return;
 dialog.readInboxMaxId=Math.max(dialog.readInboxMaxId||0,maxId);
 if(maxId>=(dialog.latest?.id||0))dialog.unread=0;
}
// Reducer for exactly the verified Telegram TL updates used by the adapter.
export function dialogUpdatePatch(update,now=Date.now()/1000){
 switch(update?.className){
  case 'UpdateReadHistoryOutbox':
  case 'UpdateReadChannelOutbox':return {readOutboxMaxId:update.maxId};
  case 'UpdateReadHistoryInbox':
  case 'UpdateReadChannelInbox':return update.topMsgId?null:{readInboxMaxId:update.maxId,unread:update.stillUnreadCount};
  case 'UpdateDialogUnreadMark':return update.savedPeerId?null:{unreadMark:!!update.unread};
  case 'UpdateDialogPinned':return {pinned:!!update.pinned};
  case 'UpdateNotifySettings':return {muted:Number(update.notifySettings?.muteUntil||0)>now};
  default:return null;
 }
}
export function applyDialogPatch(dialog,patch){
 if(!dialog||!patch)return false;
 // Stale outbox/inbox updates must never move the read cursor backwards.
 for(const key of ['readInboxMaxId','readOutboxMaxId']){
  if(Object.hasOwn(patch,key)&&(!Number.isInteger(patch[key])||patch[key]<(dialog[key]||0)))return false;
 }
 const changed=Object.entries(patch).some(([key,value])=>dialog[key]!==value);
 if(changed)Object.assign(dialog,patch);
 return changed;
}
// Extra local catalog rows; preserve native text labels in all layouts.
export const DIALOG_STATUS_ROWS = `詐騙|Scam|诈骗|Estafa|Мошенничество|Шахрайство
假冒|Fake|冒充|Falso|Поддельный|Фальшивий
已驗證|Verified|已验证|Verificado|Подтверждённый|Підтверджено
第三方驗證|Third-party verification|第三方验证|Verificación de terceros|Сторонняя верификация|Стороння верифікація
已置頂|Pinned|已置顶|Fijado|Закреплено|Закріплено
已靜音|Muted|已静音|Silenciado|Без звука|Без звуку
已封存|Archived|已归档|Archivado|В архиве|Архівовано
機器人|Bot|机器人|Bot|Бот|Бот
論壇|Forum|论坛|Foro|Форум|Форум
標記為未讀|Marked unread|标记为未读|Marcado como no leído|Отмечено как непрочитанное|Позначено непрочитаним
沒有未讀訊息|No unread messages|没有未读消息|Sin mensajes sin leer|Нет непрочитанных сообщений|Немає непрочитаних повідомлень
有未讀提及|Unread mentions|有未读提及|Menciones sin leer|Непрочитанные упоминания|Непрочитані згадки
有未讀表情回應|Unread reactions|有未读回应|Reacciones sin leer|Непрочитанные реакции|Непрочитані реакції
最新傳送訊息已讀|Latest sent message read|最新发送消息已读|Último mensaje enviado leído|Последнее отправленное сообщение прочитано|Останнє надіслане повідомлення прочитано
最新傳送訊息未讀|Latest sent message unread|最新发送消息未读|Último mensaje enviado sin leer|Последнее отправленное сообщение не прочитано|Останнє надіслане повідомлення не прочитано`;
