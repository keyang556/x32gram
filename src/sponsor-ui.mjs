export const sponsorTitle=(t,ad,name)=>t(ad.recommended?'推薦訊息：{name}':'贊助訊息：{name}',{name});
export function sponsorInfo(t,ad){
 const lines=[ad.sponsorInfo,ad.additionalInfo].filter(Boolean);if(!lines.length)return [];
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=t('贊助者資訊');
 details.append(summary,...lines.map(text=>{const p=document.createElement('p');p.textContent=text;return p}));
 return [details];
}
export function sponsorText(t,ad,watch){
 const h=document.createElement('strong'),p=document.createElement('p'),[start,end]=watch.marks(ad);
 h.textContent=sponsorTitle(t,ad,ad.title);p.textContent=ad.message;
 return [start,h,p,end];
}
// Telegram sends the questions. Results stay in the dialog, because the page's
// status line cannot be read while a dialog is open.
export function createSponsorReportUI({$,t,getAdapter,onHidden,focusFallback}){
 const dialog=$('sponsorReportDialog'),title=$('sponsorReportTitle'),list=$('sponsorReportOptions'),status=$('sponsorReportStatus'),close=$('sponsorReportClose');
 const errors={AD_EXPIRED:'此贊助訊息已過期，無法檢舉。',PREMIUM_ACCOUNT_REQUIRED:'只有 Telegram Premium 帳號可以隱藏贊助訊息。'};
 let state=null;
 async function send(s,option){
  if(s.pending)return;
  s.pending=true;status.textContent=t('正在傳送檢舉…');
  let result=null,problem='無法檢舉贊助訊息，請稍後再試。';
  try{result=await s.adapter.reportSponsor(s.ad,option)}catch(e){problem=errors[e?.errorMessage]||problem}
  s.pending=false;
  // Hiding applies to the account, so also when the dialog was closed meanwhile.
  if(result?.done==='hidden'&&s.adapter===getAdapter())onHidden();
  if(state!==s||s.adapter!==getAdapter())return;
  if(!result){status.textContent=t(problem);return;}
  list.replaceChildren();
  if(result.done){
   status.textContent=t(result.done==='hidden'?'已隱藏贊助訊息。':'已檢舉贊助訊息，謝謝。');close.focus();
   return;
  }
  status.textContent='';title.textContent=result.title;
  list.append(...result.options.map(o=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.textContent=o.text;b.addEventListener('click',()=>void send(s,o.option));li.append(b);return li}));
  title.focus();
 }
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{const opener=state?.opener;state=null;list.replaceChildren();status.textContent='';if(opener?.isConnected)opener.focus();else if(opener)focusFallback()});
 return {
  button(ad){
   const b=document.createElement('button');b.type='button';b.textContent=t('檢舉贊助訊息');b.setAttribute('aria-haspopup','dialog');
   b.addEventListener('click',()=>{
    if(dialog.open)return;
    state={ad,opener:b,adapter:getAdapter(),pending:false};title.textContent=t('檢舉贊助訊息');dialog.showModal();title.focus();void send(state);
   });
   return b;
  },
  close:()=>{if(dialog.open)dialog.close()}
 };
}
export const sponsorRows=`推薦訊息：{name}|Recommended message: {name}|推荐消息：{name}|Mensaje recomendado: {name}|Рекомендуемое сообщение: {name}|Рекомендоване повідомлення: {name}
贊助結果：{name}|Sponsored result: {name}|赞助结果：{name}|Resultado patrocinado: {name}|Реклама: {name}|Реклама: {name}
贊助者資訊|Sponsor info|赞助者信息|Información del patrocinador|О рекламодателе|Про рекламодавця
贊助訊息的圖片|Picture in the sponsored message|赞助消息的图片|Imagen del mensaje patrocinado|Изображение в рекламном сообщении|Зображення в рекламному повідомленні
贊助影片的靜態畫面|Still picture of the sponsored video|赞助视频的静态画面|Imagen fija del vídeo patrocinado|Кадр из рекламного видео|Кадр із рекламного відео
檢舉贊助訊息|Report sponsored message|举报赞助消息|Denunciar mensaje patrocinado|Пожаловаться на рекламу|Поскаржитися на рекламу
正在傳送檢舉…|Sending the report…|正在发送举报…|Enviando la denuncia…|Отправка жалобы…|Надсилання скарги…
已檢舉贊助訊息，謝謝。|Sponsored message reported. Thank you.|已举报赞助消息，谢谢。|Mensaje patrocinado denunciado. Gracias.|Жалоба на рекламу отправлена. Спасибо.|Скаргу на рекламу надіслано. Дякуємо.
已隱藏贊助訊息。|Sponsored messages are now hidden.|已隐藏赞助消息。|Los mensajes patrocinados están ocultos.|Рекламные сообщения скрыты.|Рекламні повідомлення приховано.
此贊助訊息已過期，無法檢舉。|This sponsored message has expired and cannot be reported.|此赞助消息已过期，无法举报。|Este mensaje patrocinado ha caducado y no se puede denunciar.|Срок действия этого рекламного сообщения истёк, пожаловаться нельзя.|Термін дії цього рекламного повідомлення минув, поскаржитися не можна.
只有 Telegram Premium 帳號可以隱藏贊助訊息。|Only Telegram Premium accounts can hide sponsored messages.|只有 Telegram Premium 账号可以隐藏赞助消息。|Solo las cuentas de Telegram Premium pueden ocultar los mensajes patrocinados.|Скрыть рекламные сообщения могут только аккаунты Telegram Premium.|Приховати рекламні повідомлення можуть лише облікові записи Telegram Premium.
無法檢舉贊助訊息，請稍後再試。|Could not report the sponsored message. Try again later.|无法举报赞助消息，请稍后再试。|No se pudo denunciar el mensaje patrocinado. Inténtalo más tarde.|Не удалось отправить жалобу. Повторите попытку позже.|Не вдалося надіслати скаргу. Спробуйте пізніше.`;
