import {canVotePoll,pollSelection,normalizePollDraft,pollSelectionConfirmed} from './polls.mjs';

function timed(p,ms=25000){let timer;return Promise.race([p,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('POLL_TIMEOUT')),ms))]).finally(()=>clearTimeout(timer));}
export function createPollUI({$,t,getAdapter,getChat,isBusy,setBusy,onChanged,onCreated,focusFallback,say}){
 const voteD=$('pollDialog'),createD=$('createPollDialog');
 const voteForm=$('pollVoteForm'),createForm=$('pollCreateForm');
 let vote=null,creation=null;
 const valid=s=>s&&s.a===getAdapter()&&s.id===getChat()?.id;
 const restore=s=>{if(valid(s)){if(s.opener?.isConnected&&!s.opener.disabled)s.opener.focus();else focusFallback()}};
 const setStatus=(id,key)=>{$(id).textContent=key?t(key):'';};
 function voteStatus(s){
  if(!canVotePoll(s.poll)||s.uncertain||s.pending||s.loading||!s.ready)return false;
  return [...$('pollChoices').querySelectorAll('input:checked')].length>0;
 }
 function renderVote(s){
  const p=s.poll;
  $('pollQuestion').textContent=p.question;
  $('pollPrivacy').textContent=t(p.publicVoters?'非匿名投票，您的選擇可能與身分一起顯示。':'匿名投票');
  $('pollType').textContent=t(p.quiz?'測驗':p.multiple?'可複選':'單選');
  const notice=p.closed?'投票已結束。':p.options.some(x=>x.chosen)?'您已投票。':p.unsupported?'此投票包含尚未支援的功能，只能查看。':!p.selectionKnown?'無法確認您的投票狀態，請重新載入。':'';
  $('pollNotice').textContent=notice?t(notice):'';
  $('pollTotal').textContent=p.total===null?'':t('參與人數：{count}',{count:p.total});
  const results=p.options.some(a=>a.count!==null);
  $('pollResultsNotice').textContent=p.hiddenResults?t('此投票的結果會在結束後公開。'):results?'':t('Telegram 尚未提供投票結果。');
  const useInputs=canVotePoll(p)&&s.ready&&!s.uncertain;
  const options=$('pollChoices');options.replaceChildren();
  for(const a of p.options){
   const labelText=[a.text||(a.hasMedia?t('媒體選項'):t('訊息內容')),a.chosen?t('您的選擇'):'',a.count!==null?t('{count} 票',{count:a.count}):''].filter(Boolean).join(' · ');
   const li=document.createElement('li');
   if(useInputs){const label=document.createElement('label'),input=document.createElement('input');
    input.type=p.multiple?'checkbox':'radio';input.name='pollAnswer';input.value=a.key;
    input.addEventListener('change',()=>{$('pollVoteSubmit').disabled=!voteStatus(s)});label.append(input,document.createTextNode(' '+labelText));li.append(label);
   }else li.textContent=labelText;
   options.append(li);
  }
  $('pollVoteSubmit').hidden=!useInputs;$('pollVoteSubmit').disabled=!voteStatus(s);
  $('pollRefresh').disabled=s.pending||s.loading;$('closePoll').disabled=s.pending;
 }
 async function refreshVote(s){
  if(!valid(s)||s!==vote||s.pending||s.loading)return;
  s.loading=true;s.ready=false;renderVote(s);setStatus('pollStatus','載入中…');
  try{
   const m=await timed(s.a.getPoll(s.id,s.mid,s.poll.id));
   if(!valid(s)||s!==vote)return;
   if(m?.id!==s.mid||m.poll?.id!==s.poll.id)throw Error('POLL_NOT_AVAILABLE');
   s.poll=m.poll;s.ready=true;
   // Refresh after an uncertain submit resolves what is actually selected.
   // If the server cannot confirm, don't enable another attempt in this modal.
   if(s.uncertain&&s.poll.options.some(a=>a.chosen))s.uncertain=false;
   onChanged(m);setStatus('pollStatus',s.uncertain?'無法確認投票是否成功。請關閉後重新查看結果。':'');
  }catch{if(s===vote)setStatus('pollStatus','無法載入投票。請重試。');}
  finally{if(s===vote){s.loading=false;renderVote(s);if(document.activeElement===document.body||!voteD.contains(document.activeElement))$('closePoll').focus();}}
 }
 function openVote(message,opener){
  const a=getAdapter(),id=getChat()?.id;
  if(!id||!a?.getPoll||!message?.poll||isBusy()||document.querySelector('dialog[open]'))return;
  vote={a,id,mid:message.id,poll:message.poll,opener,pending:false,loading:false,ready:false,uncertain:false};
  setStatus('pollStatus','');renderVote(vote);voteD.showModal();$('pollTitle').focus();void refreshVote(vote);
 }
 voteForm.addEventListener('submit',async e=>{
  e.preventDefault();const s=vote;if(!valid(s)||s.pending||isBusy()||!voteStatus(s))return;
  const keys=[...$('pollChoices').querySelectorAll('input:checked')].map(x=>x.value);
  try{pollSelection(s.poll,keys);}catch{return;}
  s.pending=true;setBusy(true);$('pollVoteSubmit').disabled=$('pollRefresh').disabled=$('closePoll').disabled=true;
  for(const i of $('pollChoices').querySelectorAll('input'))i.disabled=true;
  setStatus('pollStatus','正在傳送投票…');$('pollStatus').focus();
  try{
   const m=await timed(s.a.votePoll(s.id,s.mid,s.poll.id,keys,s.poll));
   if(!valid(s)||s!==vote)return;
   if(m?.id!==s.mid||m.poll?.id!==s.poll.id||!pollSelectionConfirmed(m.poll,keys))throw Error('POLL_VOTE_UNCONFIRMED');
   s.poll=m.poll;onChanged(m);setStatus('pollStatus','投票已確認。');
  }catch{if(s===vote){s.uncertain=true;setStatus('pollStatus','無法確認投票是否成功。請重新載入投票結果。');}}
  finally{setBusy(false);if(s===vote){s.pending=false;renderVote(s);$('closePoll').focus();}}
 });
 $('pollRefresh').addEventListener('click',()=>{if(vote&&!vote.pending&&!vote.loading){$('pollTitle').focus();void refreshVote(vote)}});
 $('closePoll').addEventListener('click',()=>{if(!vote?.pending)voteD.close()});
 voteD.addEventListener('cancel',e=>{if(vote?.pending)e.preventDefault()});
 voteD.addEventListener('close',()=>{const s=vote;vote=null;restore(s);$('pollChoices').replaceChildren();setStatus('pollStatus','');});

 const fieldset=$('pollCreateAnswers');
 function addAnswer(focus=false){
  const answers=fieldset.querySelectorAll('input'),index=answers.length+1;
  if(index>10)return;
  const id='pollCreateAnswer'+index,label=document.createElement('label'),input=document.createElement('input');
  label.htmlFor=id;label.textContent=t('選項 {index}（必填）',{index});input.id=id;input.type='text';input.required=true;input.maxLength=100;input.autocomplete='off';
  const div=document.createElement('div');div.append(label,input);fieldset.insertBefore(div,$('pollCreateAdd'));
  updateCreateButtons();if(focus)input.focus();
 }
 function updateCreateButtons(){
  const n=fieldset.querySelectorAll('input').length,disabled=!!(creation?.pending||creation?.uncertain);
  $('pollCreateAdd').disabled=disabled||n>=10;$('pollCreateRemove').disabled=disabled||n<=2;
  $('pollCreateSubmit').disabled=disabled;$('closeCreatePoll').disabled=!!creation?.pending;
  $('pollCreateQuestion').disabled=$('pollCreateMultiple').disabled=disabled;
  for(const input of fieldset.querySelectorAll('input'))input.disabled=disabled;
 }
 function openCreate(opener){
  const a=getAdapter(),id=getChat()?.id;
  if(!id||!a?.createPoll||!a.canCreatePoll?.(id)||isBusy()||document.querySelector('dialog[open]'))return;
  creation={a,id,opener,pending:false,uncertain:false};createForm.reset();
  for(const input of fieldset.querySelectorAll('input'))input.parentElement.remove();
  $('pollCreateQuestion').value='';$('pollCreateMultiple').checked=false;
  addAnswer();addAnswer();setStatus('pollCreateStatus','');updateCreateButtons();createD.showModal();$('pollCreateQuestion').focus();
 }
 $('pollCreateAdd').addEventListener('click',()=>addAnswer(true));
 $('pollCreateRemove').addEventListener('click',()=>{
  const list=[...fieldset.querySelectorAll('input')];
  if(list.length>2){list.at(-1).parentElement.remove();list.at(-2).focus();updateCreateButtons();}
 });
 createForm.addEventListener('submit',async e=>{
  e.preventDefault();const s=creation;if(!valid(s)||s.pending||s.uncertain||isBusy())return;
  const q=$('pollCreateQuestion'),inputs=[...fieldset.querySelectorAll('input')];
  let draft;
  try{draft=normalizePollDraft({question:q.value,answers:inputs.map(x=>x.value),multiple:$('pollCreateMultiple').checked});}
  catch{setStatus('pollCreateStatus','請輸入問題及 2 至 10 個不同的非空白選項。');(q.value.trim()?inputs.find(x=>!x.value.trim()||inputs.some(y=>y!==x&&y.value.trim()===x.value.trim()))||inputs[0]:q).focus();return;}
  s.pending=true;setBusy(true);updateCreateButtons();setStatus('pollCreateStatus','正在建立投票…');$('pollCreateStatus').focus();
  try{
   const m=await timed(s.a.createPoll(s.id,draft));
   if(!valid(s)||s!==creation)return;
   if(!m?.out||!m.poll||m.poll.question!==draft.question)throw Error('POLL_CREATE_UNCONFIRMED');
   onCreated(m);s.pending=false;createD.close();say('投票已建立。');
  }catch{if(s===creation){s.uncertain=true;setStatus('pollCreateStatus','無法確認投票是否建立。請先關閉並重新整理聊天，避免重複建立。');}}
  finally{setBusy(false);if(s===creation){s.pending=false;updateCreateButtons();$('closeCreatePoll').focus();}}
 });
 $('closeCreatePoll').addEventListener('click',()=>{if(!creation?.pending)createD.close()});
 createD.addEventListener('cancel',e=>{if(creation?.pending)e.preventDefault()});
 createD.addEventListener('close',()=>{const s=creation;creation=null;restore(s);createForm.reset();for(const input of fieldset.querySelectorAll('input'))input.parentElement.remove();setStatus('pollCreateStatus','');});
 return {openVote,openCreate};
}
