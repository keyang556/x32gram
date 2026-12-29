// Single-call lifecycle, voice with optional camera, using official Telegram TL API and Web A 13.0.0 media.
import {Api,helpers} from 'teleproto';
import {Raw} from 'teleproto/events';
import {Buffer} from 'buffer';
import {fetchCallDhConfig,createCallerHandshake,createCalleeHandshake,verificationEmojiIndices} from './dh.mjs';
import {P2pCall} from './weba/p2p/p2pCall.ts';
import {SignalingChannel,MAX_INBOUND_PACKET_BYTES} from './weba/signaling/signalingChannel.ts';

const PROTOCOL_VERSION='13.0.0', MAX_QUEUED=64, MAX_QUEUED_BYTES=2*1024*1024;
const CALL_TIMEOUT=90000, CONNECT_TIMEOUT=45000;
const asId=value=>value==null?'':String(value);
const isLong=value=>/^-?[0-9]{1,20}$/.test(asId(value))&&BigInt(asId(value))>=-0x8000000000000000n&&BigInt(asId(value))<=0x7fffffffffffffffn;
const same=(a,b)=>asId(a)===asId(b);
const protocol=()=>new Api.PhoneCallProtocol({udpP2p:true,udpReflector:true,minLayer:65,maxLayer:92,libraryVersions:[PROTOCOL_VERSION]});
const isCompatible=value=>Array.isArray(value?.libraryVersions)&&value.libraryVersions.includes(PROTOCOL_VERSION);
const selectedProtocol=value=>Array.isArray(value?.libraryVersions)&&value.libraryVersions.length===1&&value.libraryVersions[0]===PROTOCOL_VERSION;
const safeError=e=>['NotAllowedError','PermissionDeniedError','NotFoundError','NotReadableError'].includes(e?.name)?'MICROPHONE_UNAVAILABLE':'CALL_FAILED';
const timer=(cb,ms)=>{const id=setTimeout(cb,ms);return ()=>clearTimeout(id);};
function stopStream(stream){try{stream?.getTracks().forEach(track=>track.stop())}catch{}}
function validHost(host){
 if(typeof host!=='string'||host.length>45)return false;
 if(/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(host))return host.split('.').every(part=>Number(part)<=255);
 if(!host.includes(':')||!/^[a-fA-F0-9:.]+$/.test(host))return false;
 try{return new URL('http://['+host+']/').hostname.startsWith('[')}catch{return false;}
}
export function iceConfiguration(call){
 const p2p=call.p2pAllowed===true,iceServers=[];let hasRelay=false;
 if(!Array.isArray(call.connections)||call.connections.length>64)throw Error('CALL_CONNECTIONS_INVALID');
 for(const item of call.connections){
  if(!(item instanceof Api.PhoneConnectionWebrtc)||!Number.isInteger(item.port)||item.port<1||item.port>65535)continue;
  const hosts=[...new Set([item.ip,item.ipv6].filter(validHost))];
  if(!hosts.length)continue;
  const url=(scheme,host)=>scheme+':'+(host.includes(':')?'['+host+']':host)+':'+item.port;
  if(item.turn&&typeof item.username==='string'&&item.username.length<=512&&typeof item.password==='string'&&item.password.length<=512){
   iceServers.push({urls:hosts.map(host=>url('turn',host)),username:item.username,credential:item.password});hasRelay=true;
  }
  if(item.stun&&p2p)iceServers.push({urls:hosts.map(host=>url('stun',host))});
 }
 if(!p2p&&!hasRelay)throw Error('CALL_RELAY_REQUIRED');
 if(!iceServers.length&&!p2p)throw Error('CALL_CONNECTIONS_INVALID');
 return {iceServers,iceTransportPolicy:p2p?'all':'relay'};
}
// Web A merges phone.getCallConfig with per-call customParameters;
// only validated, needed signaling fields cross this boundary. The per-call
// false flag is meaningful and must override a global true flag.
function parseCallConfig(data,maxBytes){
 if(typeof data!=='string'||data.length>maxBytes)throw Error('CALL_PARAMETERS_INVALID');
 const parsed=JSON.parse(data);
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('CALL_PARAMETERS_INVALID');
 return parsed;
}
export function signalingOptions(call,globalConfig){
 let global={};
 try{if(globalConfig instanceof Api.DataJSON)global=parseCallConfig(globalConfig.data,256*1024);}catch{} // optional server default
 const custom=call.customParameters?parseCallConfig(call.customParameters.data,16384):{};
 const boolean=value=>typeof value==='boolean'?value:undefined;
 const timeout=value=>typeof value==='number'&&Number.isFinite(value)?value:undefined;
 const option=(key,validate)=>validate(custom[key])??validate(global[key]);
 return {shouldUseSctp:option('network_signaling_nosctp',boolean)!==true,sctpTimeouts:{
  initMs:option('network_sctp_t1_init_ms',timeout),
  cookieMs:option('network_sctp_t1_cookie_ms',timeout),
  maxBackoffMs:option('network_sctp_max_backoff_ms',timeout)
 }};
}
function validateIdentity(s,c,selfId){
 if(!c||!isLong(c.id)||!isLong(c.accessHash))return false;
 if(!same(c.adminId,s.outgoing?selfId:s.peerId)||!same(c.participantId,s.outgoing?s.peerId:selfId))return false;
 if(s.callId!==undefined&&(!same(c.id,s.callId)||!same(c.accessHash,s.accessHash)))return false;
 return true;
}
function reason(type){return type==='missed'?new Api.PhoneCallDiscardReasonMissed():type==='disconnect'?new Api.PhoneCallDiscardReasonDisconnect():new Api.PhoneCallDiscardReasonHangup();}
export function createCallController({client,selfId,getDialog,getIncomingName=()=>'',mediaFactory=options=>new P2pCall(options),signalingFactory=options=>new SignalingChannel(options),getMicrophone=()=>navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false}),available=!!(globalThis.isSecureContext&&globalThis.crypto?.subtle&&globalThis.navigator?.mediaDevices?.getUserMedia&&globalThis.RTCPeerConnection),setTimer=timer,now=()=>Date.now()}){
 let enabled=false,disposed=false,current=null;
 let state=Object.freeze({phase:'idle',enabled,available,muted:false});
 const listeners=new Set(),closedIds=new Set();
 function rememberClosed(id){if(id===undefined)return;closedIds.add(String(id));if(closedIds.size>128)closedIds.delete(closedIds.values().next().value);}
 const event=new Raw({types:[Api.UpdatePhoneCall,Api.UpdatePhoneCallSignalingData]});
 const matches=s=>current===s&&!s.closed&&!disposed;
 function emit(patch){
  state=Object.freeze({...state,...patch,enabled,available});
  for(const fn of listeners){try{fn({...state})}catch{}}
 }
 function snapshot(s,phase,patch={}){
  if(!matches(s))return;
  s.phase=phase;
  emit({phase,peerId:s.peerId,peerName:s.peerName,muted:s.muted,emojiIndices:s.emojiIndices,remoteStream:s.remoteStream,audioFlow:s.audioFlow,transportStage:s.transportStage,remoteMuted:s.remoteMuted,videoCall:s.videoCall,camera:s.camera,cameraLive:s.cameraLive,cameraError:s.cameraError,ownVideo:s.ownVideo,remoteCamera:s.remoteCamera,remoteVideo:s.remoteVideo,error:undefined,endReason:undefined,...patch});
 }
 function newSession(peerId,peerName,outgoing,videoCall){
  const s={peerId:String(peerId),peerName:String(peerName||peerId),outgoing,videoCall,camera:false,cameraLive:false,cameraError:false,cameraRequest:0,cameraPending:0,remoteCamera:false,phase:'idle',muted:false,closed:false,pendingUpdates:[],pendingSignals:[],signalBytes:0,queuedPackets:0,updateChain:Promise.resolve(),signalChain:Promise.resolve(),packetChain:Promise.resolve()};
  current=s;return s;
 }
 function timeout(s,ms){s.cancelTimer?.();s.cancelTimer=setTimer(()=>{if(matches(s))void finish(s,'error',s.transportStage==='ice'?'CALL_ICE_FAILED':s.transportStage==='dtls'?'CALL_DTLS_FAILED':'CALL_TIMEOUT','disconnect');},ms);}
 const callPeer=s=>new Api.InputPhoneCall({id:helpers.returnBigInt(s.callId),accessHash:helpers.returnBigInt(s.accessHash)});
 function bind(s,c){
  if(!validateIdentity(s,c,selfId))throw Error('CALL_IDENTITY_INVALID');
  s.callId=asId(c.id);s.accessHash=asId(c.accessHash);if(s.closed)rememberClosed(s.callId);
 }
 async function discard(s,why){
  if(s.callId===undefined)return;
  const duration=s.connectedAt!==undefined?Math.min(0x7fffffff,Math.max(0,Math.floor((now()-s.connectedAt)/1000))):0;
  const req=new Api.phone.DiscardCall({video:s.videoCall,peer:callPeer(s),duration,reason:reason(why),connectionId:helpers.returnBigInt(0)});
  // Fail closed without keeping the microphone alive waiting for a remote acknowledgment.
  let cancel;try{await Promise.race([client.invoke(req).catch(()=>{}),new Promise(resolve=>{cancel=setTimer(resolve,3000)})]);}finally{cancel?.();}
 }
 function localClose(s){
  if(s.closed)return;
  s.closed=true;rememberClosed(s.callId);s.cancelTimer?.();s.cancelCallConfig?.();s.cancelCallConfig=undefined;s.handshake?.destroy();s.handshake=undefined;
  try{s.signaling?.destroy()}catch{}s.signaling=undefined;try{s.media?.destroy()}catch{}s.media=undefined;
  stopStream(s.mic);s.mic=undefined;stopStream(s.remoteStream);s.remoteStream=undefined;s.ownVideo=undefined;s.remoteVideo=undefined;
  s.pendingUpdates=[];s.pendingSignals=[];s.signalBytes=0;s.emojiIndices=undefined;s.commitment?.fill(0);s.commitment=undefined;
 }
 async function finish(s,phase='ended',error,why,endReason){
  if(s.closed)return;
  localClose(s);
  if(current===s){current=null;emit({phase,peerId:s.peerId,peerName:s.peerName,muted:false,emojiIndices:undefined,remoteStream:undefined,audioFlow:undefined,transportStage:undefined,remoteMuted:undefined,camera:false,cameraLive:false,cameraError:false,ownVideo:undefined,remoteCamera:false,remoteVideo:undefined,error,endReason});}
  if(why)await discard(s,why);
 }
 function fail(s,error='CALL_FAILED'){if(matches(s))void finish(s,'error',error,'disconnect');}
 function validDialog(id){
  const d=getDialog(String(id));
  return d?.inputUser&&d.userId&&d.allowed!==false&&!same(d.userId,selfId)?d:undefined;
 }
 function watchMicrophone(s,track){
  track.addEventListener('ended',()=>{if(s.track===track)fail(s,'MICROPHONE_UNAVAILABLE');},{once:true});
 }
 async function acquire(s){
  let mic;
  try{mic=await getMicrophone();}
  catch(e){if(matches(s))fail(s,safeError(e));return false;}
  if(!matches(s)){stopStream(mic);return false;}
  const tracks=mic?.getAudioTracks?.()||[];
  if(tracks.length!==1||tracks[0].readyState!=='live'){stopStream(mic);fail(s,'MICROPHONE_UNAVAILABLE');return false;}
  // A capture implementation must never silently include camera or screen tracks.
  for(const t of mic.getTracks())if(t!==tracks[0])t.stop();
  s.mic=mic;s.track=tracks[0];s.track.enabled=!s.muted;
  watchMicrophone(s,s.track);
  return true;
 }
 // The camera opens only once the call is connected. The newest request wins,
 // and a camera that cannot be used never ends the call.
 async function applyCamera(s){
  if(!matches(s)||s.connectedAt===undefined||!s.media)return;
  const request=++s.cameraRequest,media=s.media;s.cameraPending++;
  try{await media.setVideoSource(s.camera?'camera':'none');}
  catch{
   if(!matches(s)||request!==s.cameraRequest)return;
   s.camera=false;s.cameraError=true;snapshot(s,s.phase);
   await media.setVideoSource('none').catch(()=>{});
  }finally{s.cameraPending--;}
 }
 function enqueuePacket(s,packet){
  if(!matches(s)||!s.signaling||!(packet instanceof Uint8Array)||packet.length>MAX_INBOUND_PACKET_BYTES)return;
  if(s.queuedPackets>=MAX_QUEUED){fail(s);return;}
  s.queuedPackets++;
  const data=Buffer.from(packet);
  s.packetChain=s.packetChain.then(async()=>{
   if(matches(s)&&s.signaling){const ok=await client.invoke(new Api.phone.SendSignalingData({peer:callPeer(s),data}));if(ok!==true)throw Error('CALL_SIGNALING_FAILED');}
  }).catch(()=>fail(s)).finally(()=>{s.queuedPackets--;});
 }
 function receiveSignal(s,data){
  if(!(data instanceof Uint8Array)||data.length>MAX_INBOUND_PACKET_BYTES||data.length===0)return;
  if(!matches(s))return;
  if(!s.signaling){
   if(s.pendingSignals.length>=MAX_QUEUED||s.signalBytes+data.length>MAX_QUEUED_BYTES){fail(s);return;}
   s.pendingSignals.push(Uint8Array.from(data));s.signalBytes+=data.length;return;
  }
  if((s.inboundQueued||0)>=MAX_QUEUED||(s.inboundBytes||0)+data.length>MAX_QUEUED_BYTES){fail(s);return;}
  s.inboundQueued=(s.inboundQueued||0)+1;s.inboundBytes=(s.inboundBytes||0)+data.length;
  const packet=Uint8Array.from(data);
  s.signalChain=s.signalChain.then(async()=>{
   if(!matches(s)||!s.media||!s.signaling)return;
   const messages=await s.signaling.receive(packet);
   if(matches(s))for(const message of messages)s.media.receiveMessage(message);
  }).catch(()=>fail(s)).finally(()=>{s.inboundQueued--;s.inboundBytes-=packet.length;});
 }
 async function fetchGlobalConfig(s){
  let cancelTimer,cancel;
  try{
   return await Promise.race([
    Promise.resolve().then(()=>matches(s)?client.invoke(new Api.phone.GetCallConfig()):undefined).catch(()=>undefined),
    new Promise(resolve=>{cancel=()=>resolve(undefined);s.cancelCallConfig=cancel;cancelTimer=setTimer(cancel,3000);})
   ]);
  }finally{cancelTimer?.();if(s.cancelCallConfig===cancel)s.cancelCallConfig=undefined;}
 }
 async function startEngine(s,c,verified){
  try{
   if(!matches(s))return;
   if(!(c instanceof Api.PhoneCall)||!validateIdentity(s,c,selfId)||!selectedProtocol(c.protocol)||!s.track||s.track.readyState!=='live')throw Error('CALL_PROTOCOL_INVALID');
   const config=iceConfiguration(c),globalConfig=await fetchGlobalConfig(s);
   if(!matches(s))return;
   const options=signalingOptions(c,globalConfig);
   s.emojiIndices=verificationEmojiIndices(verified.emojiHash);s.handshake?.destroy();s.handshake=undefined;
   s.signaling=signalingFactory({key:verified.key,isOutgoing:s.outgoing,...options,setTimer,onPacket:packet=>enqueuePacket(s,packet)});
   s.media=mediaFactory({isOutgoing:s.outgoing,isVideo:false,audioTrack:s.track,...config,setTimer,
    onMessage:message=>{if(matches(s))s.signaling.send(message).catch(()=>fail(s));},
    onStateChange:mediaState=>{
     if(!matches(s))return;
     s.transportStage=mediaState.transportStage;
     if(mediaState.connection==='failed'){fail(s,s.transportStage==='ice'?'CALL_ICE_FAILED':s.transportStage==='dtls'?'CALL_DTLS_FAILED':'CALL_MEDIA_TRANSPORT_FAILED');return;}
     const streams=s.media?.getStreams(),remote=mediaState.remote,cameraLive=mediaState.local?.videoSource==='camera';
     s.remoteStream=streams?.remoteAudio;s.audioFlow=mediaState.audioFlow;s.remoteMuted=remote?.isMuted;
     s.remoteCamera=remote?.videoState==='active'||remote?.screencastState==='active';
     s.remoteVideo=s.remoteCamera?streams?.remoteVideo:undefined;
     // Unplugged or its permission withdrawn, not switched off here: while a
     // choice is still carried out, this can be the end of an earlier one.
     if(s.cameraLive&&!cameraLive&&s.camera&&!s.cameraPending){s.camera=false;s.cameraError=true;}
     s.cameraLive=cameraLive;s.ownVideo=cameraLive?streams?.ownVideo:undefined;
     // The locally requested state is authoritative; report upstream muted state only once mic is absent.
     if(s.track?.readyState==='ended')s.muted=true;
     if(mediaState.connection==='connected'&&mediaState.transportConnected===true&&s.remoteStream?.getAudioTracks?.().some(track=>track.readyState==='live')){
      const first=s.connectedAt===undefined;if(first)s.connectedAt=now();
      s.cancelTimer?.();s.cancelTimer=undefined;
      snapshot(s,'active');
      if(first&&s.camera)void applyCamera(s);
     }else{
      if(s.phase==='active')timeout(s,CONNECT_TIMEOUT);
      snapshot(s,s.connectedAt!==undefined?'reconnecting':'connecting');
     }
    }});
   verified.key.fill(0);verified.emojiHash.fill(0);
   snapshot(s,'connecting');timeout(s,CONNECT_TIMEOUT);
   const pending=s.pendingSignals.splice(0);s.signalBytes=0;
   for(const data of pending)receiveSignal(s,data);
   await s.media.start();
   if(matches(s)&&s.muted)await s.media.setMuted(true);
  }catch(e){fail(s,safeError(e));}
  finally{verified.key.fill(0);verified.emojiHash.fill(0);}
 }
 async function processCallUpdate(s,c){
  if(!matches(s))return;
  if(c instanceof Api.PhoneCallDiscarded){
   if(s.callId!==undefined&&same(c.id,s.callId))await finish(s,'ended',undefined,undefined,c.reason instanceof Api.PhoneCallDiscardReasonBusy?'busy':undefined);
   return;
  }
  if(!validateIdentity(s,c,selfId))return;
  if(s.callId===undefined){
   // A candidate update cannot reveal g_a or bind the placeholder call. It
   // may only be matched after the request RPC returns the actual ID/hash.
   if(s.outgoing&&s.pendingUpdates.length<8)s.pendingUpdates.push(c);
   return;
  }
  if(c instanceof Api.PhoneCallWaiting&&s.outgoing&&s.phase==='dialing'){
   if(c.receiveDate)snapshot(s,'ringing');
   return;
  }
  if(c instanceof Api.PhoneCallAccepted&&s.outgoing&&!s.confirming&&s.handshake&&(s.phase==='dialing'||s.phase==='ringing')){
   if(!isCompatible(c.protocol)){fail(s,'CALL_PROTOCOL_UNSUPPORTED');return;}
   s.confirming=true;snapshot(s,'connecting');
   try{
    const h=s.handshake,accepted=await h.acceptPeer(c.gB);
    if(!matches(s))return;
    const result=await client.invoke(new Api.phone.ConfirmCall({peer:callPeer(s),gA:Buffer.from(accepted.publicA),keyFingerprint:helpers.returnBigInt(accepted.fingerprint),protocol:protocol()}));
    if(!matches(s)){return;}
    const final=result?.phoneCall;
    if(!(final instanceof Api.PhoneCall)||!validateIdentity(s,final,selfId)||!selectedProtocol(final.protocol))throw Error('CALL_PROTOCOL_INVALID');
    const verified=h.confirmServer(final.keyFingerprint);
    await startEngine(s,final,verified);
   }catch(e){fail(s,safeError(e));}
   return;
  }
  if(c instanceof Api.PhoneCall&&!s.outgoing&&!s.confirming&&s.accepted&&s.handshake&&s.phase==='connecting'){
   if(!selectedProtocol(c.protocol)){fail(s,'CALL_PROTOCOL_UNSUPPORTED');return;}
   s.confirming=true;
   try{
    const verified=await s.handshake.verifyCaller(c.gAOrB,c.keyFingerprint);
    if(!matches(s)){verified.key.fill(0);verified.emojiHash.fill(0);return;}
    await startEngine(s,c,verified);
   }catch(e){fail(s,safeError(e));}
  }
 }
 function queueUpdate(s,c){s.updateChain=s.updateChain.then(()=>processCallUpdate(s,c)).catch(()=>fail(s));return s.updateChain;}
 function handleUpdate(update){
  if(disposed||!enabled||!available)return;
  if(update instanceof Api.UpdatePhoneCallSignalingData){
   const s=current;
   if(s&&s.callId!==undefined&&same(s.callId,update.phoneCallId))receiveSignal(s,update.data);
   return;
  }
  if(!(update instanceof Api.UpdatePhoneCall))return;
  const c=update.phoneCall,s=current;
  if(s){
   if(c instanceof Api.PhoneCallDiscarded&&s.callId!==undefined&&same(s.callId,c.id)){void finish(s,'ended',undefined,undefined,c.reason instanceof Api.PhoneCallDiscardReasonBusy?'busy':undefined);return;}
   // A discarded placeholder can occur before the request response.
   if(c instanceof Api.PhoneCallDiscarded&&s.callId===undefined&&s.outgoing&&s.pendingUpdates.length<8){s.pendingUpdates.push(c);return;}
   void queueUpdate(s,c);return;
  }
  if(!(c instanceof Api.PhoneCallRequested)||closedIds.has(asId(c.id))||!same(c.participantId,selfId)||same(c.adminId,selfId)||!isLong(c.adminId)||!isCompatible(c.protocol)||!(c.gAHash instanceof Uint8Array)||c.gAHash.length!==32)return;
  const age=now()/1000-Number(c.date);
  if(!Number.isFinite(age)||age>120||age< -30)return;
  const incoming=newSession(asId(c.adminId),getIncomingName(asId(c.adminId))||asId(c.adminId),false,c.video===true);
  try{bind(incoming,c);incoming.commitment=Uint8Array.from(c.gAHash);}
  catch{localClose(incoming);current=null;return;}
  snapshot(incoming,'incoming');timeout(incoming,CALL_TIMEOUT);
  // Explicit opt-in enables ringing acknowledgment; never auto-answer.
  void client.invoke(new Api.phone.ReceivedCall({peer:callPeer(incoming)})).catch(()=>{});
 }
 client.addEventHandler(handleUpdate,event);
 const controller={
  available,
  subscribe(fn){listeners.add(fn);fn({...state});return ()=>listeners.delete(fn);},
  setEnabled(value){
   if(disposed)return;
   enabled=!!value&&available;
   if(!enabled&&current)void finish(current,'ended',undefined,current.phase==='incoming'?'missed':'hangup');
   else emit({phase:current?state.phase:'idle',peerId:current?state.peerId:undefined,peerName:current?state.peerName:undefined,error:undefined});
  },
  canDial(id){return enabled&&available&&!disposed&&!current&&!!validDialog(id);},
  async dial(id,video=false){
   if(!controller.canDial(id))return;
   const d=validDialog(id),s=newSession(d.userId,d.name,true,video===true);s.camera=s.videoCall;
   snapshot(s,'dialing');timeout(s,CALL_TIMEOUT);
   try{
    if(!await acquire(s))return;
    const cfg=await fetchCallDhConfig(client);if(!matches(s))return;
    const h=await createCallerHandshake(cfg);if(!matches(s)){h.destroy();return;}s.handshake=h;
    const randomId=new DataView(crypto.getRandomValues(new Uint8Array(4)).buffer).getInt32(0,true);
    const result=await client.invoke(new Api.phone.RequestCall({video:s.videoCall,userId:d.inputUser,randomId,gAHash:Buffer.from(h.commitment()),protocol:protocol()}));
    const c=result?.phoneCall;
    if(!(c instanceof Api.PhoneCallWaiting)||!validateIdentity(s,c,selfId))throw Error('CALL_PROTOCOL_INVALID');
    bind(s,c);
    if(!isCompatible(c.protocol)){if(matches(s))fail(s,'CALL_PROTOCOL_UNSUPPORTED');else await discard(s,'missed');return;}
    if(!matches(s)){await discard(s,'missed');return;}
    snapshot(s,c.receiveDate?'ringing':'dialing');
    const pending=s.pendingUpdates.splice(0);
    // Early updates are considered only after binding the RPC's actual ID.
    for(const update of pending)if(same(update.id,s.callId))void queueUpdate(s,update);
   }catch(e){fail(s,safeError(e));}
  },
  async accept(camera=false){
   const s=current;if(!enabled||!s||s.phase!=='incoming'||s.outgoing)return;
   s.camera=camera===true;
   snapshot(s,'connecting');timeout(s,CONNECT_TIMEOUT);
   try{
    if(!await acquire(s))return;
    const cfg=await fetchCallDhConfig(client);if(!matches(s))return;
    const h=await createCalleeHandshake(cfg,s.commitment);if(!matches(s)){h.destroy();return;}s.handshake=h;s.accepted=true;
    const result=await client.invoke(new Api.phone.AcceptCall({peer:callPeer(s),gB:Buffer.from(h.publicB()),protocol:protocol()}));
    const c=result?.phoneCall;
    if(!matches(s))return;
    if(c instanceof Api.PhoneCallDiscarded){if(same(c.id,s.callId))await finish(s,'ended',undefined,undefined,c.reason instanceof Api.PhoneCallDiscardReasonBusy?'busy':undefined);return;}
    if(!validateIdentity(s,c,selfId)||!(c instanceof Api.PhoneCallAccepted||c instanceof Api.PhoneCall))throw Error('CALL_PROTOCOL_INVALID');
    if(c instanceof Api.PhoneCall)void queueUpdate(s,c);
   }catch(e){fail(s,safeError(e));}
  },
  decline(){const s=current;if(s?.phase==='incoming')return finish(s,'ended',undefined,'missed');},
  hangup(){const s=current;if(s)return finish(s,'ended',undefined,s.phase==='incoming'||s.phase==='dialing'||s.phase==='ringing'?'missed':'hangup');},
  async setMuted(value){
   const s=current;if(!s||s.phase==='incoming'||s.closed)return;
   s.muted=!!value;if(s.track)s.track.enabled=!s.muted;
   snapshot(s,s.phase);
   try{await s.media?.setMuted(s.muted);}catch{fail(s);}
  },
  async setCamera(value){
   const s=current;if(!s||s.phase==='incoming'||s.closed)return;
   s.camera=!!value;s.cameraError=false;snapshot(s,s.phase);
   await applyCamera(s);
  },
  async destroy(){
   if(disposed)return;
   enabled=false;
   const s=current;if(s)await finish(s,'ended',undefined,s.phase==='incoming'?'missed':'hangup');
   disposed=true;client.removeEventHandler(handleUpdate,event);listeners.clear();
  }
 };
 return controller;
}
