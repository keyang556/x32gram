const bytes=n=>n? n<1024?n+' B':n<1024*1024?(n/1024).toFixed(1)+' KiB':(n/1024/1024).toFixed(1)+' MiB':'';
function when(epoch,now=new Date()){
 const t=new Date(epoch*1000);
 if(!Number.isFinite(t.getTime()))return '';
 const formatTime=t.toLocaleTimeString('zh-TW',{hour:'numeric',minute:'2-digit'});
 if(t.toDateString()===now.toDateString())return '今天 '+formatTime;
 const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
 if(t.toDateString()===yesterday.toDateString())return '昨天 '+formatTime;
 return t.toLocaleDateString('zh-TW',{dateStyle:'medium'})+' '+formatTime;
}
export function messageParts(message,chat,loaded=[],now=new Date()){
 const m=message,parts=[];
 const meta=text=>{if(text)parts.push({text,cls:'msgMeta'})};
 const body=text=>{if(text)parts.push({text,cls:'msgBody'})};
 // Group sender, reply recipient, current message, then original message.
 // Keep the body separate from the quoted message so the reply is not mistaken for the original.
 // Do not fabricate delivery state, replies, or inferred sender names.
 if(!m.out && (chat?.type==='group'||chat?.type==='channel'))meta(m.sender||'未知傳送者');
 const q=m.replyTo?loaded.find(x=>x.id===m.replyTo):null;
 if(m.replyTo)meta(q?'回覆 '+(q.out?'我':q.sender||'先前訊息'):'回覆先前訊息');
 if(m.forwardedFrom)meta('轉傳自 '+m.forwardedFrom);
 if(m.file)body([m.file.kind,m.file.name,bytes(m.file.size)].filter(Boolean).join('，'));
 if(m.text)body(m.text);
 if(!m.text&&!m.file)body('訊息內容');
 if(m.replyTo){
  const original=q?[q.file?[q.file.kind,q.file.name,bytes(q.file.size)].filter(Boolean).join('，'):'',q.text].filter(Boolean).join('，'):'';
  meta('原始訊息：'+(original||(q?'無文字內容':'尚未載入')));
 }
 if(m.edited)meta('已編輯');
 if(m.restricted)meta('禁止轉傳或儲存');
 const timestamp=when(m.date,now);if(timestamp)meta((m.out?'傳送於 ':'接收於 ')+timestamp);
 if(m.read===true&&m.out&&chat?.type!=='channel')meta('已讀');
 return parts;
}
export const messageSummary=(message,chat,loaded,now)=>messageParts(message,chat,loaded,now).map(p=>p.text).join('，');
