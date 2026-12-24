// Native label text is intentionally concise, following LINE MR and
// UnigramPlus fork 6.1.8beta1: recipient for a normal message, author of the
// replied-to message for a reply, and an explicit editing state.
export function composerFieldName({chatName='',replying=false,replySender='',editing=false}={},t){
 const chat=typeof chatName==='string'?chatName.trim():'';
 const sender=typeof replySender==='string'?replySender.trim():'';
 if(replying)return sender?t('回覆 {sender}',{sender}):t('回覆');
 const recipient=chat?t('傳訊息給 {name}',{name:chat}):t('輸入訊息');
 return editing?(chat?t('正在編輯，{recipient}',{recipient}):t('正在編輯')):recipient;
}
