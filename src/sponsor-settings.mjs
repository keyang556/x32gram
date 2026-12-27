// Telegram's own account setting. Its API terms (3.3) forbid a local filter, so
// there is none: only Premium accounts can switch sponsored messages off.
export function createSponsorSettings({invoke,Api}){
 return {
  async sponsorSettings(){
   const {fullUser,users}=await invoke(new Api.users.GetFullUser({id:new Api.InputUserSelf()}));
   const canHide=!!users.find(u=>String(u.id)===String(fullUser.id))?.premium;
   return {canHide,shown:!canHide||!!fullUser.sponsoredEnabled};
  },
  async setSponsorsShown(enabled){
   if(!await invoke(new Api.account.ToggleSponsoredMessages({enabled})))throw Error('SPONSOR_SETTING_NOT_SAVED');
  }
 };
}
export const sponsorRows=`Telegram 贊助訊息|Telegram sponsored messages|Telegram 赞助消息|Mensajes patrocinados de Telegram|Спонсируемые сообщения Telegram|Спонсоровані повідомлення Telegram
在頻道顯示贊助訊息|Show sponsored messages in channels|在频道显示赞助消息|Mostrar mensajes patrocinados en los canales|Показывать спонсируемые сообщения в каналах|Показувати спонсоровані повідомлення в каналах
這是 Telegram 帳號的設定，會套用到您所有的 Telegram 應用程式。只有 Telegram Premium 帳號可以隱藏贊助訊息。|This is a setting of your Telegram account and applies to all your Telegram apps. Only Telegram Premium accounts can hide sponsored messages.|这是 Telegram 账号的设置，会应用到您所有的 Telegram 应用。只有 Telegram Premium 账号可以隐藏赞助消息。|Es un ajuste de tu cuenta de Telegram y se aplica a todas tus aplicaciones de Telegram. Solo las cuentas de Telegram Premium pueden ocultar los mensajes patrocinados.|Это настройка аккаунта Telegram, она действует во всех ваших приложениях Telegram. Скрыть спонсируемые сообщения могут только аккаунты Telegram Premium.|Це налаштування облікового запису Telegram, воно діє в усіх ваших застосунках Telegram. Приховати спонсоровані повідомлення можуть лише облікові записи Telegram Premium.
正在儲存贊助訊息設定…|Saving the sponsored message setting…|正在保存赞助消息设置…|Guardando el ajuste de mensajes patrocinados…|Сохранение настройки спонсируемых сообщений…|Збереження налаштування спонсорованих повідомлень…
贊助訊息會顯示。|Sponsored messages are shown.|赞助消息会显示。|Los mensajes patrocinados se muestran.|Спонсируемые сообщения показываются.|Спонсоровані повідомлення показуються.
贊助訊息已隱藏。|Sponsored messages are hidden.|赞助消息已隐藏。|Los mensajes patrocinados están ocultos.|Спонсируемые сообщения скрыты.|Спонсоровані повідомлення приховано.
無法讀取贊助訊息設定。|Could not read the sponsored message setting.|无法读取赞助消息设置。|No se pudo leer el ajuste de mensajes patrocinados.|Не удалось прочитать настройку спонсируемых сообщений.|Не вдалося прочитати налаштування спонсорованих повідомлень.
無法變更贊助訊息設定。|Could not change the sponsored message setting.|无法更改赞助消息设置。|No se pudo cambiar el ajuste de mensajes patrocinados.|Не удалось изменить настройку спонсируемых сообщений.|Не вдалося змінити налаштування спонсорованих повідомлень.`;
