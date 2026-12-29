import {publicMessageText} from './message-spoilers.mjs';
import {reactionSummary} from './message-reactions.mjs';
import {richMessageText} from './rich-message.mjs';
import {t,getLocale} from './i18n.mjs';
const separator=()=>getLocale().startsWith('zh')?'，':', ';
const messageText=m=>m.serviceAction?t('服務訊息：{text}',{text:m.serviceAction}):publicMessageText(m,t);
const senderName=m=>m.out?t('我'):!m.sender||m.sender==='未知傳送者'?t('未知傳送者'):m.sender;
const bytes=n=>n? n<1024?n+' B':n<1024*1024?(n/1024).toFixed(1)+' KiB':(n/1024/1024).toFixed(1)+' MiB':'';
function when(epoch,now=new Date()){
 const date=new Date(epoch*1000);
 if(!Number.isFinite(date.getTime()))return '';
 const formatTime=date.toLocaleTimeString(getLocale(),{hour:'numeric',minute:'2-digit'});
 if(date.toDateString()===now.toDateString())return t('今天 {time}',{time:formatTime});
 const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
 if(date.toDateString()===yesterday.toDateString())return t('昨天 {time}',{time:formatTime});
 return date.toLocaleDateString(getLocale(),{dateStyle:'medium'})+' '+formatTime;
}
export function messageParts(message,chat,loaded=[],now=new Date()){
 const m=message,parts=[];
 const meta=text=>{if(text)parts.push({text,cls:'msgMeta'})};
 const body=text=>{if(text)parts.push({text,cls:'msgBody'})};
 // Group sender, reply recipient, current message, then original message.
 // Keep the body separate from the quoted message so the reply is not mistaken for the original.
 // Do not fabricate delivery state, replies, or inferred sender names.
 if(!m.out && (chat?.type==='group'||chat?.type==='channel'))meta(senderName(m));
 const q=m.replyTo&&!m.replyOutsideChat?loaded.find(x=>x.id===m.replyTo):null;
 if(m.replyTo)meta(m.replyOutsideChat?t('原始訊息位於其他聊天室'):q?t('回覆 {sender}',{sender:senderName(q)}):t('回覆先前訊息'));
 if(m.forwardedFrom)meta(t('轉傳自 {sender}',{sender:m.forwardedFrom}));
 if(m.groupedId)meta(t('群組附件'));
 if(m.poll)body(t('投票：{question}',{question:m.poll.question}));
 if(m.file)body([t(m.file.kind),m.file.name,bytes(m.file.size)].filter(Boolean).join(separator()));
 if(m.rich){const preview=richMessageText(m.rich,t).replace(/\s+/g,' ').slice(0,240);body(t('豐富訊息'));if(preview)body(preview+(richMessageText(m.rich,t).length>240?'…':''));}
 else if(m.text||m.serviceAction)body(messageText(m));
 if(!m.rich&&!m.poll&&!m.text&&!m.file)body(t('訊息內容'));
 if(m.replyTo){
  const original=q?[q.poll?t('投票：{question}',{question:q.poll.question}):'',q.file?[t(q.file.kind),q.file.name,bytes(q.file.size)].filter(Boolean).join(separator()):'',q.rich?richMessageText(q.rich,t).replace(/\s+/g,' ').slice(0,240)+(richMessageText(q.rich,t).length>240?'…':''):messageText(q)].filter(Boolean).join(separator()):'';
  meta(t('原始訊息：{text}',{text:original||t(q?'無文字內容':'尚未載入')}));
 }
 meta(reactionSummary(m.reactions,t,getLocale()));
 if(m.pinned)meta(t('已置頂訊息'));
 if(m.edited)meta(t('已編輯'));
 if(m.restricted)meta(t('禁止轉傳或儲存'));
 const timestamp=when(m.date,now);if(timestamp)meta(t(m.out?'傳送於 {time}':'接收於 {time}',{time:timestamp}));
 if(m.read===true&&m.out&&chat?.type!=='channel')meta(t('已讀'));
 return parts;
}
export const messageSummary=(message,chat,loaded,now)=>messageParts(message,chat,loaded,now).map(p=>p.text).join(separator());
