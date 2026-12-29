import test from 'node:test';
import assert from 'node:assert/strict';
import {Api,helpers} from 'teleproto';
import {createCallController,iceConfiguration,signalingOptions} from '../src/calls/controller.mjs';
const L=v=>helpers.returnBigInt(v);
const prime=Buffer.from('c71caeb9c6b1c9048e6c522f70f13f73980d40238e3e21c14934d037563d930f48198a0aa7c14058229493d22530f4dbfa336f6e0ac925139543aed44cce7c3720fd51f69458705ac68cd4fe6b6b13abdc9746512969328454f18faf8c595f642477fe96bb2a941d5bcd1d4ac8cc49880708fa9b378e3c4f3a9060bee67cf9a4a4a695811051907e162753b56b0f6b410dba74d8a84b2a14b3144e0ef1284754fd17ed950d5965b4b9dd46582db1178d169c6bc465b0d6ff9ca3928fef5b9ae4e418fc15e83ebea0f87fa9ff5eed70050ded2849f47bf959d956850ce929851f0d8115f635b105ee2e4e15d04b2454bf6f4fadf034b10403119cd8e3b92fcc5b','hex');
const date=()=>Math.floor(Date.now()/1000);
const proto=()=>new Api.PhoneCallProtocol({udpP2p:true,udpReflector:true,minLayer:65,maxLayer:92,libraryVersions:['13.0.0']});
const base=()=>({id:L(1234),accessHash:L(8765),date:date(),adminId:L(1),participantId:L(2),protocol:proto()});
function fakeServer({badFingerprint=false,globalConfig={},customConfig,holdConfig}={}){
 const clients=new Map(),requests=[],call=base();let gB;
 const notify=(id,update)=>queueMicrotask(()=>clients.get(String(id))?.handler?.(update));
 const result=phoneCall=>new Api.phone.PhoneCall({phoneCall,users:[]});
 const update=(id,c)=>notify(id,new Api.UpdatePhoneCall({phoneCall:c}));
 function client(id){
  const c={handler:null,addEventHandler(fn){this.handler=fn},removeEventHandler(fn){if(this.handler===fn)this.handler=null},
   async invoke(req){
    requests.push({id,name:req.className,req});
    if(req instanceof Api.phone.GetCallConfig){if(holdConfig)await holdConfig();return new Api.DataJSON({data:JSON.stringify(globalConfig)});}
    if(req instanceof Api.messages.GetDhConfig)return new Api.messages.DhConfig({p:prime,g:3,version:1,random:Buffer.alloc(256)});
    if(req instanceof Api.phone.RequestCall){assert.equal(id,1);assert.equal(req.gAHash.length,32);assert.deepEqual(req.protocol.libraryVersions,['13.0.0']);
     update(2,new Api.PhoneCallRequested({...call,video:req.video,gAHash:req.gAHash}));return result(new Api.PhoneCallWaiting(call));}
    if(req instanceof Api.phone.ReceivedCall){update(1,new Api.PhoneCallWaiting({...call,receiveDate:date()}));return true;}
    if(req instanceof Api.phone.AcceptCall){gB=req.gB;const accepted=new Api.PhoneCallAccepted({...call,gB});update(1,accepted);return result(accepted);}
    if(req instanceof Api.phone.ConfirmCall){const final={...call,p2pAllowed:true,connections:[],startDate:date(),keyFingerprint:req.keyFingerprint,...(customConfig?{customParameters:new Api.DataJSON({data:JSON.stringify(customConfig)})}:{})};
     update(2,new Api.PhoneCall({...final,gAOrB:req.gA,keyFingerprint:badFingerprint?L(0):req.keyFingerprint}));
     return result(new Api.PhoneCall({...final,gAOrB:gB}));}
    if(req instanceof Api.phone.SendSignalingData){notify(id===1?2:1,new Api.UpdatePhoneCallSignalingData({phoneCallId:call.id,data:req.data}));return true;}
    if(req instanceof Api.phone.DiscardCall){update(1,new Api.PhoneCallDiscarded({id:call.id,reason:req.reason}));update(2,new Api.PhoneCallDiscarded({id:call.id,reason:req.reason}));return new Api.Updates({updates:[],users:[],chats:[],date:date(),seq:0});}
    throw Error('Unexpected '+req.className);
   }};clients.set(String(id),c);return c;
 }
 return {client,requests,update};
}
function track(){
 const t=new EventTarget();t.enabled=true;t.readyState='live';t.kind='audio';t.stop=()=>{t.readyState='ended';};return t;
}
const stream=t=>({getTracks:()=>[t],getAudioTracks:()=>[t]});
function createSide(server,id,{camera,deferTransport=false,...options}={}){
 const tracks=[],received=[],states=[],videoRequests=[];let mediaStarted=0,media;
 const controller=createCallController({client:server.client(id),selfId:String(id),available:true,
 getDialog:dialogId=>dialogId==='other'?{inputUser:new Api.InputUser({userId:L(id===1?2:1),accessHash:L(5)}),userId:String(id===1?2:1),name:'Test peer',allowed:true}:undefined,
 getIncomingName:()=> 'Test peer',
 getMicrophone:async()=>{const t=track();tracks.push(t);return stream(t);},
 mediaFactory:args=>{
  let remoteAudio,state={connection:'connecting',local:{isMuted:false}},closed=false;
  return media={async start(){mediaStarted++;args.onMessage({'@type':'Test','from':id})},receiveMessage(m){if(closed)return;received.push(m);remoteAudio=stream(track());state={...state,connection:'connected',transportConnected:!deferTransport};args.onStateChange(state)},
  getStreams(){return {remoteAudio,remoteVideo:'their video',ownVideo:'own video'}},setMuted(v){state={...state,local:{...state.local,isMuted:v}};args.onStateChange(state)},
  async setVideoSource(source){videoRequests.push(source);await camera?.(source);if(closed)return;state={...state,local:{...state.local,videoSource:source}};args.onStateChange(state)},
  transport(connected,flow){state={...state,transportConnected:connected,audioFlow:flow};args.onStateChange(state)},remote(remote){state={...state,remote};args.onStateChange(state)},unplug(){state={...state,local:{...state.local,videoSource:'none'}};args.onStateChange(state)},destroy(){closed=true;remoteAudio?.getTracks().forEach(t=>t.stop())}};
 },...options});
 controller.subscribe(s=>states.push(s));
 return {controller,tracks,received,states,videoRequests,media:()=>media,last:()=>states.at(-1),started:()=>mediaStarted};
}
async function until(fn,timeout=5000){const stop=Date.now()+timeout;while(!fn()){if(Date.now()>stop)throw Error('Timed out');await new Promise(r=>setTimeout(r,10));}}
test('Voice lifecycle connects two fake Telegram peers with real DH/SCTP signaling; microphone consent, mute and hangup',async()=>{
 const server=fakeServer(),a=createSide(server,1),b=createSide(server,2);
 try{
  assert.equal(a.controller.canDial('other'),false);await a.controller.dial('other');assert.equal(server.requests.length,0);
  a.controller.setEnabled(true);b.controller.setEnabled(true);assert.equal(a.controller.canDial('other'),true);
  await a.controller.dial('other');await until(()=>b.last().phase==='incoming');
  assert.equal(a.tracks.length,1);assert.equal(b.tracks.length,0);
  await b.controller.accept();await until(()=>a.last().phase==='active'&&b.last().phase==='active');
  assert.deepEqual(a.last().emojiIndices,b.last().emojiIndices);assert.equal(a.last().emojiIndices.length,4);
  assert.equal(a.received[0].from,2);assert.equal(b.received[0].from,1);
  assert.ok(a.last().remoteStream);await a.controller.setMuted(true);assert.equal(a.last().muted,true);assert.equal(a.tracks[0].enabled,false);
  await a.controller.hangup();await until(()=>b.last().phase==='ended');assert.equal(a.last().phase,'ended');assert.equal(a.tracks[0].readyState,'ended');assert.equal(b.tracks[0].readyState,'ended');
  assert.equal(server.requests.filter(q=>q.name==='phone.RequestCall').length,1);assert.equal(server.requests.filter(q=>q.name==='phone.ConfirmCall').length,1);
 }finally{await a.controller.destroy();await b.controller.destroy();}
});
test('Default disabled ignores incoming and unsupported peer; wrong verified fingerprint never opens callee media',async()=>{
 const server=fakeServer({badFingerprint:true}),a=createSide(server,1),b=createSide(server,2);
 try{
  server.update(2,new Api.PhoneCallRequested({...base(),gAHash:Buffer.alloc(32)}));await new Promise(r=>setTimeout(r,15));assert.equal(b.last().phase,'idle');assert.equal(server.requests.length,0);
  a.controller.setEnabled(true);b.controller.setEnabled(true);assert.equal(a.controller.canDial('bot'),false);
  await a.controller.dial('other');await until(()=>b.last().phase==='incoming');await b.controller.accept();await until(()=>b.last().phase==='error');
  assert.equal(b.started(),0);assert.equal(b.last().emojiIndices,undefined);assert.equal(b.tracks[0].readyState,'ended');
 }finally{await a.controller.destroy();await b.controller.destroy();}
});
test('Cancelling pending permission never dials; stale capture is stopped',async()=>{
 const server=fakeServer();let release;const t=track();
 const a=createSide(server,1,{getMicrophone:()=>new Promise(resolve=>{release=()=>resolve(stream(t));})});
 try{a.controller.setEnabled(true);const pending=a.controller.dial('other');await until(()=>!!release);await a.controller.hangup();release();await pending;assert.equal(t.readyState,'ended');assert.equal(server.requests.length,0);}
 finally{await a.controller.destroy();}
});
test('ICE policy excludes STUN when P2P forbidden, requires a TURN server and validates addresses',()=>{
 const turn=new Api.PhoneConnectionWebrtc({id:L(1),turn:true,stun:true,ip:'192.0.2.1',ipv6:'2001:db8::1',port:3478,username:'test',password:'test'});
 const c=iceConfiguration({connections:[turn],p2pAllowed:false});
 assert.equal(c.iceTransportPolicy,'relay');assert.deepEqual(c.iceServers[0].urls,['turn:192.0.2.1:3478','turn:[2001:db8::1]:3478']);assert.equal(c.iceServers.length,1);
 assert.throws(()=>iceConfiguration({connections:[],p2pAllowed:false}),/RELAY/);
 assert.equal(iceConfiguration({connections:[turn],p2pAllowed:true}).iceTransportPolicy,'all');
});
test('Mute intent before the permission prompt resolves survives engine negotiation callbacks',async()=>{
 const server=fakeServer();let release;const captured=track();let enabledAtMediaStart;
 const a=createSide(server,1,{
  getMicrophone:()=>new Promise(resolve=>{release=()=>resolve(stream(captured))}),
  mediaFactory:args=>{
   let remoteAudio;
   return {
    start(){enabledAtMediaStart=args.audioTrack.enabled;args.onMessage({'@type':'Test','from':1});args.onStateChange({connection:'connecting',local:{isMuted:false}});},
    receiveMessage(){remoteAudio=stream(track());args.onStateChange({connection:'connected',transportConnected:true,local:{isMuted:false}});},
    getStreams(){return {remoteAudio}},setMuted(v){args.audioTrack.enabled=!v;},destroy(){remoteAudio?.getTracks().forEach(t=>t.stop());}
   };
  }
 }),b=createSide(server,2);
 try{
  a.controller.setEnabled(true);b.controller.setEnabled(true);const dial=a.controller.dial('other');await until(()=>!!release);
  await a.controller.setMuted(true);release();await dial;await until(()=>b.last().phase==='incoming');assert.equal(captured.enabled,false);
  await b.controller.accept();await until(()=>a.last().phase==='active'&&b.last().phase==='active');
  assert.equal(enabledAtMediaStart,false);assert.equal(a.last().muted,true);assert.equal(captured.enabled,false);
 }finally{await a.controller.destroy();await b.controller.destroy();}
});
async function connect(a,b,video,answerWithCamera){
 a.controller.setEnabled(true);b.controller.setEnabled(true);
 await a.controller.dial('other',video);await until(()=>b.last().phase==='incoming');
 await b.controller.accept(answerWithCamera);await until(()=>a.last().phase==='active'&&b.last().phase==='active');
}
test('Video call: flagged for Telegram, caller camera opens only once connected, plain Answer keeps the camera off',async()=>{
 const server=fakeServer(),a=createSide(server,1),b=createSide(server,2);
 try{
  await connect(a,b,true,false);await until(()=>a.last().cameraLive);
  assert.equal(server.requests.find(q=>q.name==='phone.RequestCall').req.video,true);
  assert.equal(b.states.find(s=>s.phase==='incoming').videoCall,true);
  const opened=a.states.findIndex(s=>s.cameraLive);assert.ok(a.states.slice(0,opened).some(s=>s.phase==='active'));
  assert.ok(a.states.slice(0,opened).every(s=>!s.ownVideo));
  assert.deepEqual(a.videoRequests,['camera']);assert.deepEqual(b.videoRequests,[]);assert.equal(b.last().camera,false);
  b.media().remote({videoState:'active',screencastState:'inactive'});assert.equal(b.last().remoteCamera,true);assert.equal(b.last().remoteVideo,'their video');
  b.media().remote({videoState:'inactive',screencastState:'inactive'});assert.equal(b.last().remoteVideo,undefined);
  await a.controller.hangup();assert.equal(server.requests.find(q=>q.name==='phone.DiscardCall').req.video,true);
  assert.equal(a.last().ownVideo,undefined);assert.equal(a.last().cameraLive,false);
 }finally{await a.controller.destroy();await b.controller.destroy();}
});
test('Voice call: camera can go on and off later; Answer with camera opens it; an unplugged camera is reported',async()=>{
 const server=fakeServer(),a=createSide(server,1),b=createSide(server,2);
 try{
  await connect(a,b,false,true);await until(()=>b.last().cameraLive);
  assert.ok(!server.requests.find(q=>q.name==='phone.RequestCall').req.video);assert.deepEqual(a.videoRequests,[]);
  await a.controller.setCamera(true);assert.equal(a.last().ownVideo,'own video');
  await a.controller.setCamera(false);assert.equal(a.last().cameraLive,false);assert.equal(a.last().cameraError,false);assert.deepEqual(a.videoRequests,['camera','none']);
  b.media().unplug();assert.equal(b.last().camera,false);assert.equal(b.last().cameraError,true);assert.equal(b.last().phase,'active');
 }finally{await a.controller.destroy();await b.controller.destroy();}
});
test('Camera off and quickly on again: the late end of the first is not taken for an unplugged camera',async()=>{
 const waiting=[];let hold=false;const camera=()=>hold?new Promise(resolve=>waiting.push(resolve)):undefined;
 const server=fakeServer(),a=createSide(server,1,{camera}),b=createSide(server,2);
 try{
  await connect(a,b,true,false);await until(()=>a.last().cameraLive);
  hold=true;const off=a.controller.setCamera(false),on=a.controller.setCamera(true);
  waiting[0]();await off;assert.equal(a.last().cameraLive,false);assert.equal(a.last().camera,true);assert.equal(a.last().cameraError,false);
  waiting[1]();await on;assert.equal(a.last().cameraLive,true);assert.equal(a.last().camera,true);assert.equal(a.last().cameraError,false);
  a.media().unplug();assert.equal(a.last().camera,false);assert.equal(a.last().cameraError,true);
 }finally{await a.controller.destroy();await b.controller.destroy();}
});
test('Denied camera leaves the voice call running; a late denial does not undo a newer choice',async()=>{
 const denials=[],camera=source=>source==='camera'?new Promise((resolve,reject)=>denials.push({resolve,reject:()=>reject(Error('denied'))})):undefined;
 const server=fakeServer(),a=createSide(server,1,{camera}),b=createSide(server,2);
 try{
  await connect(a,b,false,false);
  const denied=a.controller.setCamera(true);denials[0].reject();await denied;
  assert.equal(a.last().phase,'active');assert.equal(a.last().camera,false);assert.equal(a.last().cameraError,true);
  const first=a.controller.setCamera(true);await a.controller.setCamera(false);const second=a.controller.setCamera(true);
  denials[1].reject();await first;assert.equal(a.last().camera,true);assert.equal(a.last().cameraError,false);
  denials[2].resolve();await second;assert.equal(a.last().cameraLive,true);
 }finally{await a.controller.destroy();await b.controller.destroy();}
});

test('ICE and a live remote track do not count as connected until actual transport is ready; reconnect retains controls and RTP state',async()=>{
 const server=fakeServer(),a=createSide(server,1,{deferTransport:true}),b=createSide(server,2);
 try{
  a.controller.setEnabled(true);b.controller.setEnabled(true);
  await a.controller.dial('other');await until(()=>b.last().phase==='incoming');await b.controller.accept();await until(()=>!!a.last().remoteStream);
  assert.equal(a.last().phase,'connecting');
  a.media().transport(true,'checking');assert.equal(a.last().phase,'active');assert.equal(a.last().audioFlow,'checking');
  a.media().transport(true,'outgoing');assert.equal(a.last().audioFlow,'outgoing');
  a.media().transport(false,'checking');assert.equal(a.last().phase,'reconnecting');
  await a.controller.setMuted(true);assert.equal(a.last().muted,true);
  a.media().transport(true,'both');assert.equal(a.last().phase,'active');assert.equal(a.last().audioFlow,'both');
  await a.controller.hangup();assert.equal(a.last().audioFlow,undefined);assert.equal(a.tracks[0].readyState,'ended');
 }finally{await a.controller.destroy();await b.controller.destroy();}
});

test('Server-wide signaling config defaults to SCTP and respects explicit per-call false and true flags',()=>{
 const data=v=>new Api.DataJSON({data:JSON.stringify(v)});
 assert.equal(signalingOptions({}).shouldUseSctp,true);
 const global=data({network_signaling_nosctp:true,network_sctp_t1_init_ms:500,network_sctp_t1_cookie_ms:250});
 assert.equal(signalingOptions({},global).shouldUseSctp,false);
 const result=signalingOptions({customParameters:data({network_signaling_nosctp:false,network_sctp_t1_cookie_ms:0})},global);
 assert.deepEqual(result,{shouldUseSctp:true,sctpTimeouts:{initMs:500,cookieMs:0,maxBackoffMs:undefined}});
 assert.equal(signalingOptions({customParameters:data({network_signaling_nosctp:true})},data({network_signaling_nosctp:false})).shouldUseSctp,false);
 assert.equal(signalingOptions({},new Api.DataJSON({data:'not JSON'})).shouldUseSctp,true);
 assert.throws(()=>signalingOptions({customParameters:new Api.DataJSON({data:'[]'})}),/CALL_PARAMETERS_INVALID/);
});
test('Two full controllers exchange raw encrypted signaling when global config disables SCTP',async()=>{
 const server=fakeServer({globalConfig:{network_signaling_nosctp:true}}),a=createSide(server,1),b=createSide(server,2);
 try{
  await connect(a,b,false,false);
  assert.deepEqual(a.last().emojiIndices,b.last().emojiIndices);
  assert.equal(server.requests.filter(x=>x.name==='phone.GetCallConfig').length,2);
  assert.ok(a.received.length&&b.received.length);
  await a.controller.hangup();await until(()=>b.last().phase==='ended');
 }finally{await a.controller.destroy();await b.controller.destroy();}
});

test('Hanging up while global call config is in flight never opens media or revives the old call',async()=>{
 const release=[];
 const server=fakeServer({holdConfig:()=>new Promise(r=>release.push(r))}),a=createSide(server,1),b=createSide(server,2);
 try{
  a.controller.setEnabled(true);b.controller.setEnabled(true);
  await a.controller.dial('other');await until(()=>b.last().phase==='incoming');await b.controller.accept();await until(()=>release.length===2);
  await a.controller.hangup();await until(()=>b.last().phase==='ended');
  for(const r of release)r();await new Promise(r=>setTimeout(r,20));
  assert.equal(a.started(),0);assert.equal(b.started(),0);assert.equal(a.last().phase,'ended');
  assert.ok(a.tracks.concat(b.tracks).every(t=>t.readyState==='ended'));
 }finally{for(const r of release)r();await a.controller.destroy();await b.controller.destroy();}
});
