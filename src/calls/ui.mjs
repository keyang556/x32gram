import {callCueForTransition} from '../sounds.mjs';
import {callFingerprint} from './emoji-table.mjs';

export const TERMINAL_CALL_PHASES = Object.freeze(['idle','ended','error']);
export const isOngoingCall = phase=>!TERMINAL_CALL_PHASES.includes(phase||'idle');
export function callControls(phase){
 return {incoming:phase==='incoming',hangup:['dialing','ringing','connecting','active','reconnecting'].includes(phase),mute:['active','connecting','reconnecting'].includes(phase),camera:['dialing','ringing','connecting','active','reconnecting'].includes(phase),dismiss:phase==='ended'||phase==='error'};
}
// Match the author's Telegram Desktop NVDA add-on call commands. Only
// consume these chords when a matching live action is actually present.
export function callShortcut(event,phase,{modal=false}={}){
 if(modal||event.defaultPrevented||event.isComposing||event.keyCode===229||event.repeat||!event.altKey||event.ctrlKey||event.shiftKey||event.metaKey||event.getModifierState?.('AltGraph'))return null;
 const key=event.key?.toLowerCase(),controls=callControls(phase);
 if(key==='y'&&controls.incoming)return 'accept';
 if(key==='n')return controls.incoming?'decline':controls.hangup?'hangup':null;
 if(key==='a'&&controls.mute)return 'mute';
 if(key==='v'&&controls.camera)return 'camera';
 return null;
}
export function audioStatusKeys(state){
 if(['connecting','reconnecting'].includes(state.phase)){
  if(state.transportStage==='ice')return ['正在建立 ICE 網路連線。'];
  if(state.transportStage==='dtls')return ['正在建立加密媒體連線。'];
  if(state.transportStage==='media')return ['媒體連線已建立，等待對方音訊。'];
  return [];
 }
 if(state.phase!=='active')return [];
 const result=[];
 if(state.audioFlow==='both')result.push('已偵測到雙向音訊封包。');
 else if(state.audioFlow==='incoming')result.push('偵測到接收音訊封包，尚未偵測到傳送。');
 else if(state.audioFlow==='outgoing')result.push('偵測到傳送音訊封包，尚未偵測到接收。');
 else if(state.audioFlow==='none')result.push('目前未偵測到音訊封包。靜音時可能沒有封包。');
 else if(state.audioFlow==='checking')result.push('正在確認音訊封包。');
 else if(state.audioFlow==='unavailable')result.push('此瀏覽器無法確認音訊封包。');
 if(state.remoteMuted===true)result.push('對方已靜音。');
 return result;
}
const errorKeys={
 MICROPHONE_UNAVAILABLE:'無法使用麥克風。',
 CALL_PROTOCOL_UNSUPPORTED:'對方的通話協定不支援。',
 CALL_TIMEOUT:'通話連線逾時。',
 CALL_MEDIA_TRANSPORT_FAILED:'音訊連線失敗。',
 CALL_ICE_FAILED:'無法建立 ICE 網路連線。',
 CALL_DTLS_FAILED:'無法建立加密媒體連線。'
};
const phaseKey={incoming:'語音來電：{name}',dialing:'正在撥打 {name}',ringing:'等待 {name} 接聽',connecting:'正在與 {name} 建立通話',active:'與 {name} 通話中',reconnecting:'與 {name} 通話中斷，正在重新連線…',ended:'通話已結束',error:'通話失敗。請檢查麥克風、網路或對方的 Telegram 版本。'};
// What the camera status says; empty until a call has anything to do with video.
export function videoStatusKeys(state,used){
 if(state.phase==='incoming')return state.videoCall?['接聽時你的鏡頭會保持關閉。要開啟鏡頭，請使用開啟鏡頭接聽。']:[];
 if(!used||!isOngoingCall(state.phase))return [];
 const own=state.cameraError?'無法使用你的鏡頭，通話會繼續。':state.cameraLive?'你的鏡頭已開啟。':!state.camera?'你的鏡頭已關閉。':state.phase==='active'?'正在開啟你的鏡頭。':'通話接通後會開啟你的鏡頭。';
 return state.phase==='active'?[own,state.remoteCamera?'{name} 的鏡頭已開啟。':'{name} 的鏡頭已關閉。']:[own];
}
// Clearly labelled offline demo. No call API, microphone, camera, network or media
// engine. This is never used for a logged-in Telegram account.
export function demoCallController(getName){
 let timer,listener=new Set(),state={phase:'idle',enabled:false,available:true,peerId:null,peerName:'',muted:false,videoCall:false,camera:false,cameraLive:false,remoteStream:null};
 const emit=patch=>{state={...state,endReason:undefined,...patch};for(const f of listener)f({...state});};
 const active=()=>isOngoingCall(state.phase);
 const complete=()=>{clearTimeout(timer);emit({phase:'ended',remoteStream:null,muted:false,camera:false,cameraLive:false,emojiIndices:undefined})};
 const connect=()=>{emit({phase:'connecting'});timer=setTimeout(()=>emit({phase:'active',cameraLive:state.camera,emojiIndices:[0,80,160,240]}),350)};
 return {available:true,subscribe(fn){listener.add(fn);fn({...state});return()=>listener.delete(fn)},
  setEnabled(value){if(!value&&active())complete();emit({enabled:!!value,phase:value?state.phase:'idle'})},
  canDial(id){return state.enabled&&!active()&&String(id)==='3'},
  dial(id,video=false){if(!this.canDial(id))return;emit({phase:'dialing',peerId:String(id),peerName:getName(id),muted:false,videoCall:video,camera:video});timer=setTimeout(()=>{emit({phase:'ringing'});timer=setTimeout(connect,500)},350)},
  simulateIncoming(video=false){if(state.enabled&&!active())emit({phase:'incoming',peerId:'3',peerName:getName('3'),muted:false,videoCall:video,camera:false})},
  accept(camera=false){if(state.phase==='incoming'){emit({camera});connect()}},decline(){if(state.phase==='incoming')complete()},hangup(){if(active())complete()},
  setMuted(muted){if(active())emit({muted:!!muted})},
  setCamera(on){if(active()&&state.phase!=='incoming')emit({camera:!!on,cameraLive:!!on&&state.phase==='active'})},destroy(){clearTimeout(timer);listener.clear();}
 };
}

export function createCallUI({$,t,getLocale,getChat,dialogName,sounds,onPhase,shouldRing=()=>true,notifyIncoming,onError,readPreference,writePreference}){
 const enabled=$('callEnabled'),settingStatus=$('callSettingStatus'),dial=$('voiceCall'),videoDial=$('videoCall'),panel=$('callPanel'),status=$('callStatus'),focus=$('focusCall'),demoIncoming=$('demoIncomingCall'),audio=$('callAudio'),fingerprint=$('callFingerprint'),emojiList=$('callEmojis');
 const accept=$('callAccept'),decline=$('callDecline'),hangup=$('callHangup'),mute=$('callMute'),acceptVideo=$('callAcceptVideo'),camera=$('callCamera'),videoStatus=$('callVideoStatus'),remoteVideo=$('callRemoteVideo'),ownVideo=$('callOwnVideo'),demoVideo=$('demoIncomingVideoCall'),play=$('callPlayAudio'),dismiss=$('callDismiss');
 let ctrl=null,unsubscribe=null,isDemo=false,state={phase:'idle',enabled:false,available:false},dismissed=false,audioBlocked=false,callSoundBlocked=false,videoUsed=false,epoch=0,pending=false,actionPending=false;
 const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 const show=(el,yes)=>{el.hidden=!yes;};
 const getName=()=>isDemo?t(state.peerName||'測試好友'):state.peerName||getChat()?.name||t('聊天');
 const phase=()=>state.phase||'idle';
 const available=()=>!!(ctrl?.available&&state.available!==false);
 function stopRing(){sounds.stopCall();callSoundBlocked=false;}
 function stopAudio(){try{audio.pause();audio.srcObject=null}catch{}audioBlocked=false;}
 // Muted on purpose: the sound of the call comes from callAudio alone.
 function showVideo(el,stream,label){
  el.setAttribute('aria-label',label);
  if(el.srcObject!==(stream||null)){el.srcObject=stream||null;if(stream)void el.play().catch(()=>{});}
  show(el,!!stream);
 }
 function render(){
  const ongoing=isOngoingCall(phase()),controls=callControls(phase()),chat=getChat(),pname=getName();
  if(!pending)enabled.checked=!!state.enabled;enabled.disabled=!available()||pending||ongoing;
  setText(settingStatus,!ctrl?t('登入後可啟用通話。'):!available()?t('此瀏覽器不支援通話。'):state.enabled?t('通話已啟用'):t('通話已停用'));
  let canDial=false;try{canDial=!!(chat&&ctrl&&state.enabled&&!ongoing&&ctrl.canDial(chat.id))}catch{}
  show(dial,canDial);dial.disabled=pending||actionPending;
  dial.setAttribute('aria-label',t('語音通話：{name}',{name:chat?dialogName(chat):t('聊天')}));
  show(videoDial,canDial);videoDial.disabled=pending||actionPending;
  videoDial.setAttribute('aria-label',t('視訊通話：{name}',{name:chat?dialogName(chat):t('聊天')}));
  for(const button of [demoIncoming,demoVideo]){show(button,isDemo&&state.enabled&&!ongoing);button.disabled=pending||actionPending;}
  const showPanel=phase()!=='idle'&&(!dismissed||ongoing);
  const wasFocused=panel.contains(document.activeElement);
  show(panel,showPanel);show(focus,showPanel);if($('settingsOpenCall'))show($('settingsOpenCall'),showPanel);
  show($('callDemoLabel'),isDemo&&showPanel);
  if(showPanel)setText(status,t(state.endReason==='busy'&&phase()==='ended'?'對方忙線中':phase()==='incoming'&&state.videoCall?'視訊來電：{name}':(phase()==='error'&&errorKeys[state.error])||phaseKey[phase()]||'語音通話',{name:pname}));
  else setText(status,'');
  show(accept,controls.incoming);show(acceptVideo,controls.incoming&&!!state.videoCall);show(camera,controls.camera);show(decline,controls.incoming);show(hangup,controls.hangup);show(mute,controls.mute);show(dismiss,controls.dismiss);show(play,audioBlocked&&!!state.remoteStream);show($('callRetrySound'),callSoundBlocked&&showPanel);setText($('callSoundStatus'),callSoundBlocked&&showPanel?t('瀏覽器阻擋通話提示音。可按播放通話提示音。'):'');
  setText($('callAudioStatus'),showPanel?audioStatusKeys(state).map(key=>t(key)).join(' '):'');
  setText(videoStatus,showPanel?videoStatusKeys(state,videoUsed).map(key=>t(key,{name:pname})).join(' '):'');
  showVideo(remoteVideo,ongoing?state.remoteVideo:null,t('{name} 的視訊畫面',{name:pname}));showVideo(ownVideo,ongoing?state.ownVideo:null,t('你的鏡頭預覽'));
  acceptVideo.disabled=actionPending;camera.setAttribute('aria-pressed',String(!!state.camera));
  accept.disabled=actionPending;decline.disabled=actionPending;hangup.disabled=false;mute.disabled=false;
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
  const prior=phase(),stream=state.remoteStream,wasDialFocused=[dial,videoDial].includes(document.activeElement);
  state={...state,...next};

  if(!isOngoingCall(phase())||!isOngoingCall(prior))videoUsed=false;
  videoUsed||=!!(state.videoCall||state.camera||state.remoteCamera||state.cameraError);
  const current=phase();if(current!==prior)onPhase?.(current);if(current!=='idle'&&current!==prior)dismissed=false;
  const cue=callCueForTransition(prior,current,state.endReason);
  if(cue===null)stopRing();else if(cue!==undefined)sounds.setCallCue(cue,{allowed:shouldRing,onBlocked:value=>{callSoundBlocked=value;render()}});
  if(prior!=='incoming'&&current==='incoming'){
   if(!isDemo)notifyIncoming?.(()=>phase()==='incoming'&&!!state.enabled,!!state.videoCall);
  }
  if(current==='active'){if(callSoundBlocked&&prior!==current)stopRing();sounds.finishConnecting({connected:prior!==current&&prior!=='reconnecting',allowed:shouldRing,onBlocked:value=>{callSoundBlocked=value;render()}});}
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
  if(actionPending&&method!=='hangup'&&method!=='setMuted')return;
  const callAction=method!=='setMuted',action=Symbol(method);
  if(callAction)actionPending=action;
  // Dial/accept publish their phase synchronously. Let the focused trigger
  // remain available until that phase update can move focus into the panel.
  try{const result=c[method](...args);render();await result}
  catch{if(token===epoch)onError?.()}
  finally{if(token===epoch&&actionPending===action){actionPending=false;render()}}

 }
 // Not act(): the browser's camera question may stay open, and Mute must work meanwhile.
 function toggleCamera(){Promise.resolve(ctrl?.setCamera(!state.camera)).catch(()=>onError?.());}
 enabled.addEventListener('change',toggle);
 dial.addEventListener('click',()=>{const chat=getChat();if(chat)void act('dial',chat.id)});
 videoDial.addEventListener('click',()=>{const chat=getChat();if(chat)void act('dial',chat.id,true)});
 acceptVideo.addEventListener('click',()=>void act('accept',true));camera.addEventListener('click',toggleCamera);
 demoVideo.addEventListener('click',()=>void act('simulateIncoming',true));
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
  if(command==='mute')void act('setMuted',!state.muted);else if(command==='camera')toggleCamera();else void act(command);
 });
 render();
 return {bind,detach,render,getPhase:phase};
}
