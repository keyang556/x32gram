export const SPONSOR_DISPLAY_CHOICES = Object.freeze(['in_navigation', 'separate', 'off']);
export const DEFAULT_SPONSOR_DISPLAY = 'separate';
export const normalizeSponsorDisplay = value => SPONSOR_DISPLAY_CHOICES.includes(value) ? value : DEFAULT_SPONSOR_DISPLAY;
export const shouldLoadSponsors = mode => normalizeSponsorDisplay(mode) !== 'off';
export const sponsorsInMessageNavigation = mode => normalizeSponsorDisplay(mode) === 'in_navigation';

export const sponsorDisplayRows = `無障礙設定|Accessibility|无障碍设置|Accesibilidad|Специальные возможности|Доступність
贊助訊息顯示方式|Sponsored message display|赞助消息显示方式|Visualización de mensajes patrocinados|Отображение рекламных сообщений|Відображення рекламних повідомлень
載入並放入訊息導覽方向鍵|Load and include in message arrow-key navigation|加载并放入消息导航方向键|Cargar e incluir en la navegación con flechas|Загружать и включать в навигацию стрелками|Завантажувати й включати в навігацію стрілками
載入但不放在訊息導覽的方向鍵|Load separately from message arrow-key navigation|加载但不放在消息导航的方向键|Cargar fuera de la navegación con flechas|Загружать отдельно от навигации стрелками|Завантажувати окремо від навігації стрілками
不載入|Do not load|不加载|No cargar|Не загружать|Не завантажувати
控制贊助訊息是否載入，以及是否可透過訊息列表的方向鍵瀏覽。「不載入」不會向 Telegram 請求任何贊助訊息。Telegram Premium 帳號同步設定仍位於「我的帳號」。|Choose whether sponsored messages are loaded and included in message arrow-key navigation. "Do not load" skips Telegram sponsored-message requests. The Telegram Premium account setting remains in My Account.|控制赞助消息是否加载，以及是否可通过消息列表的方向键浏览。“不加载”不会向 Telegram 请求任何赞助消息。Telegram Premium 账号同步设置仍位于“我的账号”。|Elige si los mensajes patrocinados se cargan y se incluyen en la navegación con flechas. «No cargar» omite las solicitudes de anuncios de Telegram. El ajuste de cuenta de Telegram Premium sigue en Mi cuenta.|Выберите, загружать ли рекламные сообщения и включать ли их в навигацию стрелками. «Не загружать» отключает запросы рекламы к Telegram. Настройка аккаунта Telegram Premium остаётся в разделе «Мой аккаунт».|Виберіть, чи завантажувати рекламні повідомлення та чи включати їх у навігацію стрілками. «Не завантажувати» не надсилає запити реклами до Telegram. Налаштування акаунта Telegram Premium залишається в розділі «Мій акаунт».
已選取贊助訊息|Sponsored message selected|已选择赞助消息|Mensaje patrocinado seleccionado|Выбрано рекламное сообщение|Вибрано рекламне повідомлення`;
