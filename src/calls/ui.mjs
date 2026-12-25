import {callCueForTransition} from '../sounds.mjs';
import {callFingerprint} from './emoji-table.mjs';

export const TERMINAL_CALL_PHASES = Object.freeze(['idle','ended','error']);
export const isOngoingCall = phase=>!TERMINAL_CALL_PHASES.includes(phase||'idle');
export function callControls(phase){
 return {incoming:phase==='incoming',hangup:['dialing','ringing','connecting','active'].includes(phase),mute:phase==='active'||phase==='connecting',dismiss:phase==='ended'||phase==='error'};
}
// Match the author's Telegram Desktop NVDA add-on call commands. Only
// consume these chords when a matching live action is actually present.
export function callShortcut(event,phase,{modal=false}={}){
 if(modal||event.defaultPrevented||event.isComposing||event.keyCode===229||event.repeat||!event.altKey||event.ctrlKey||event.shiftKey||event.metaKey||event.getModifierState?.('AltGraph'))return null;
 const key=event.key?.toLowerCase(),controls=callControls(phase);
 if(key==='y'&&controls.incoming)return 'accept';
 if(key==='n')return controls.incoming?'decline':controls.hangup?'hangup':null;
 if(key==='a'&&controls.mute)return 'mute';
 return null;
}
const phaseKey={incoming:'語音來電：{name}',dialing:'正在撥打 {name}',ringing:'等待 {name} 接聽',connecting:'正在與 {name} 建立通話',active:'與 {name} 通話中',ended:'通話已結束',error:'通話失敗。請檢查麥克風、網路或對方的 Telegram 版本。'};
// Clearly labelled offline demo. No call API, microphone, network or media
// engine. This is never used for a logged-in Telegram account.
export function demoCallController(getName){
 let timer,listener=new Set(),state={phase:'idle',enabled:false,available:true,peerId:null,peerName:'',muted:false,remoteStream:null};
 const emit=patch=>{state={...state,endReason:undefined,...patch};for(const f of listener)f({...state});};
 const active=()=>isOngoingCall(state.phase);
 const complete=()=>{clearTimeout(timer);emit({phase:'ended',remoteStream:null,muted:false,emojiIndices:undefined})};
 const connect=()=>{emit({phase:'connecting'});timer=setTimeout(()=>emit({phase:'active',emojiIndices:[0,80,160,240]}),350)};
 return {available:true,subscribe(fn){listener.add(fn);fn({...state});return()=>listener.delete(fn)},
  setEnabled(value){if(!value&&active())complete();emit({enabled:!!value,phase:value?state.phase:'idle'})},
  canDial(id){return state.enabled&&!active()&&String(id)==='3'},
  dial(id){if(!this.canDial(id))return;emit({phase:'dialing',peerId:String(id),peerName:getName(id),muted:false});timer=setTimeout(()=>{emit({phase:'ringing'});timer=setTimeout(connect,500)},350)},
  simulateIncoming(){if(state.enabled&&!active())emit({phase:'incoming',peerId:'3',peerName:getName('3'),muted:false})},
  accept(){if(state.phase==='incoming')connect()},decline(){if(state.phase==='incoming')complete()},hangup(){if(active())complete()},
  setMuted(muted){if(active())emit({muted:!!muted})},destroy(){clearTimeout(timer);listener.clear();}
 };
}

export function createCallUI({$,t,getLocale,getChat,dialogName,sounds,onPhase,shouldRing=()=>true,notifyIncoming,onError,readPreference,writePreference}){
 const enabled=$('callEnabled'),settingStatus=$('callSettingStatus'),dial=$('voiceCall'),panel=$('callPanel'),status=$('callStatus'),focus=$('focusCall'),demoIncoming=$('demoIncomingCall'),audio=$('callAudio'),fingerprint=$('callFingerprint'),emojiList=$('callEmojis');
 const accept=$('callAccept'),decline=$('callDecline'),hangup=$('callHangup'),mute=$('callMute'),play=$('callPlayAudio'),dismiss=$('callDismiss');
 let ctrl=null,unsubscribe=null,isDemo=false,state={phase:'idle',enabled:false,available:false},dismissed=false,audioBlocked=false,callSoundBlocked=false,epoch=0,pending=false,actionPending=false;
 const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 const show=(el,yes)=>{el.hidden=!yes;};
 const getName=()=>isDemo?t(state.peerName||'測試好友'):state.peerName||getChat()?.name||t('聊天');
 const phase=()=>state.phase||'idle';
 const available=()=>!!(ctrl?.available&&state.available!==false);
 function stopRing(){sounds.stopCall();callSoundBlocked=false;}
 function stopAudio(){try{audio.pause();audio.srcObject=null}catch{}audioBlocked=false;}
 function render(){
  const ongoing=isOngoingCall(phase()),controls=callControls(phase()),chat=getChat(),pname=getName();
  if(!pending)enabled.checked=!!state.enabled;enabled.disabled=!available()||pending||ongoing;
  setText(settingStatus,!ctrl?t('登入後可啟用通話。'):!available()?t('此瀏覽器不支援語音通話。'):state.enabled?t('語音通話已啟用'):t('語音通話已停用'));
  let canDial=false;try{canDial=!!(chat&&ctrl&&state.enabled&&!ongoing&&ctrl.canDial(chat.id))}catch{}
  show(dial,canDial);dial.disabled=pending||actionPending;
  dial.setAttribute('aria-label',t('語音通話：{name}',{name:chat?dialogName(chat):t('聊天')}));
  show(demoIncoming,isDemo&&state.enabled&&!ongoing);demoIncoming.disabled=pending||actionPending;
  const showPanel=phase()!=='idle'&&(!dismissed||ongoing);
  const wasFocused=panel.contains(document.activeElement);
  show(panel,showPanel);show(focus,showPanel);if($('settingsOpenCall'))show($('settingsOpenCall'),showPanel);
  show($('callDemoLabel'),isDemo&&showPanel);
  if(showPanel)setText(status,t(state.endReason==='busy'&&phase()==='ended'?'對方忙線中':phaseKey[phase()]||'語音通話',{name:pname}));
  else setText(status,'');
  show(accept,controls.incoming);show(decline,controls.incoming);show(hangup,controls.hangup);show(mute,controls.mute);show(dismiss,controls.dismiss);show(play,audioBlocked&&!!state.remoteStream);show($('callRetrySound'),callSoundBlocked&&showPanel);setText($('callSoundStatus'),callSoundBlocked&&showPanel?t('瀏覽器阻擋通話提示音。可按播放通話提示音。'):'');
  accept.disabled=actionPending;decline.disabled=actionPending;hangup.disabled=false;mute.disabled=actionPending;
  mute.setAttribute('aria-pressed',String(!!state.muted));setText(mute,t('麥克風靜音'));
  const symbols=callFingerprint(state.emojiIndices,getLocale());
  show(fingerprint,!!symbols&&ongoing);
  if(symbols&&ongoing){
   const signature=JSON.stringify(symbols);
   if(emojiList.dataset.signature!==signature){
    emojiList.dataset.signature=signature;emojiList.replaceChildren();
    for(const {symbol,name} of symbols){
     const li=document.createElement('li'),icon=document.createElement('span'),label=document.createElement('span');
     icon.textContent=symbol;icon.setAttribute('aria-hidden','true');label.textContent=name;li.append(icon,document.createTextNode(' '),label);emojiList.append(li);
    }
   }
  }else{emojiList.replaceChildren();delete emojiList.dataset.signature;}
  // Incoming events announce status but never interrupt user focus. Only
  // repair focus when the user's currently focused call control disappears.
  const focused=document.activeElement;
  if(wasFocused&&(!showPanel||!panel.contains(focused)||!focused?.getClientRects().length)){
   if(showPanel)(controls.dismiss?dismiss:controls.hangup?hangup:controls.incoming?accept:status).focus();
   else if(!dial.hidden)dial.focus();else{const fallback=$('toCompose')?.getClientRects().length?$('toCompose'):$('filter')?.getClientRects().length?$('filter'):$('demoBtn');fallback?.focus();}
  }
 }
 async function playAudio(){
  const token=epoch,stream=state.remoteStream;if(!stream)return;
  try{await audio.play();if(token!==epoch||stream!==state.remoteStream)return;audioBlocked=false}
  catch{if(token===epoch&&stream===state.remoteStream)audioBlocked=true}
  render();
 }
 function receive(next){
  const prior=phase(),stream=state.remoteStream,wasDialFocused=document.activeElement===dial;
  state={...state,...next};
  const current=phase();if(current!==prior)onPhase?.(current);if(current!=='idle'&&current!==prior)dismissed=false;
  const cue=callCueForTransition(prior,current,state.endReason);
  if(cue===null)stopRing();else if(cue!==undefined)sounds.setCallCue(cue,{allowed:shouldRing,onBlocked:value=>{callSoundBlocked=value;render()}});
  if(prior!=='incoming'&&current==='incoming'){
   if(!isDemo)notifyIncoming?.(()=>phase()==='incoming'&&!!state.enabled);
  }
  if(current==='active'){if(callSoundBlocked&&prior!==current)stopRing();sounds.finishConnecting({connected:prior!==current,allowed:shouldRing,onBlocked:value=>{callSoundBlocked=value;render()}});}
  if(TERMINAL_CALL_PHASES.includes(current))stopAudio();
  else if(state.remoteStream&&state.remoteStream!==stream){audio.srcObject=state.remoteStream;void playAudio();}
  render();
  if(wasDialFocused&&current==='dialing'&&!panel.hidden)status.focus();
 }
 function detach(){
  epoch++;unsubscribe?.();unsubscribe=null;stopRing();stopAudio();if(isDemo)ctrl?.destroy?.();ctrl=null;isDemo=false;state={phase:'idle',enabled:false,available:false};dismissed=false;pending=false;actionPending=false;render();
 }
 async function bind(adapter){
  detach();if(!adapter)return;
  isDemo=!!adapter.demo;ctrl=isDemo?demoCallController(()=>getNameForDemo()):adapter.calls;
  if(!ctrl){render();return;}
  unsubscribe=ctrl.subscribe(receive);
  if(!isDemo&&ctrl.available&&readPreference('experimentalVoiceCalls','false')==='true'){
   try{await ctrl.setEnabled(true)}catch{onError?.()}
  }
  render();
 }
 function getNameForDemo(){return '測試好友';}
 async function toggle(){
  const token=epoch,selected=enabled.checked,c=ctrl;if(!c||pending)return;
  pending=true;render();
  try{await c.setEnabled(selected);if(token!==epoch)return;if(!isDemo)writePreference('experimentalVoiceCalls',String(!!state.enabled))}
  catch{onError?.()}
  finally{if(token===epoch){pending=false;render()}}
 }
 async function act(method,...args){
  const token=epoch,c=ctrl;if(!c||typeof c[method]!=='function')return;
  if(actionPending&&method!=='hangup')return;
  actionPending=true;render();
  try{await c[method](...args)}catch{if(token===epoch)onError?.()}
  finally{if(token===epoch){actionPending=false;render()}}
 }
 enabled.addEventListener('change',toggle);
 dial.addEventListener('click',()=>{const chat=getChat();if(chat)void act('dial',chat.id)});
 accept.addEventListener('click',()=>void act('accept'));decline.addEventListener('click',()=>void act('decline'));
 hangup.addEventListener('click',()=>void act('hangup'));mute.addEventListener('click',()=>void act('setMuted',!state.muted));
 play.addEventListener('click',()=>void playAudio());$('callRetrySound').addEventListener('click',()=>void sounds.retryCall());demoIncoming.addEventListener('click',()=>void act('simulateIncoming'));
 dismiss.addEventListener('click',()=>{dismissed=true;render()});
 focus.addEventListener('click',()=>{if(!panel.hidden)status.focus()});
 window.addEventListener('pagehide',()=>{if(ctrl&&isOngoingCall(phase())){try{Promise.resolve(ctrl.hangup()).catch(()=>{})}catch{}stopRing();stopAudio();}});
 document.addEventListener('keydown',event=>{
  if(!ctrl||!state.enabled||panel.hidden)return;
  const command=callShortcut(event,phase(),{modal:!!document.querySelector('dialog[open]')});
  if(!command)return;
  event.preventDefault();
  if(command==='mute')void act('setMuted',!state.muted);else void act(command);
 });
 render();
 return {bind,detach,render,getPhase:phase};
}
