// Local-only synthetic Telegram RPC server and actual browser WebRTC.
// No Telegram login, external account, network relay, or user audio.
import {Api,helpers} from 'teleproto';
import {Buffer} from 'buffer';
import {createCallController} from '../../src/calls/controller.mjs';
const L=v=>helpers.returnBigInt(v);
const prime=Buffer.from('c71caeb9c6b1c9048e6c522f70f13f73980d40238e3e21c14934d037563d930f48198a0aa7c14058229493d22530f4dbfa336f6e0ac925139543aed44cce7c3720fd51f69458705ac68cd4fe6b6b13abdc9746512969328454f18faf8c595f642477fe96bb2a941d5bcd1d4ac8cc49880708fa9b378e3c4f3a9060bee67cf9a4a4a695811051907e162753b56b0f6b410dba74d8a84b2a14b3144e0ef1284754fd17ed950d5965b4b9dd46582db1178d169c6bc465b0d6ff9ca3928fef5b9ae4e418fc15e83ebea0f87fa9ff5eed70050ded2849f47bf959d956850ce929851f0d8115f635b105ee2e4e15d04b2454bf6f4fadf034b10403119cd8e3b92fcc5b','hex');
const date=()=>Math.floor(Date.now()/1000);
const proto=()=>new Api.PhoneCallProtocol({udpP2p:true,udpReflector:true,minLayer:65,maxLayer:92,libraryVersions:['13.0.0']});
const base=()=>({id:L(1234),accessHash:L(8765),date:date(),adminId:L(1),participantId:L(2),protocol:proto()});
function fakeServer({badFingerprint=false,raw=false}={}){
 const clients=new Map(),requests=[],call=base();let gB;
 const notify=(id,update)=>queueMicrotask(()=>clients.get(String(id))?.handler?.(update));
 const result=phoneCall=>new Api.phone.PhoneCall({phoneCall,users:[]});
 const update=(id,c)=>notify(id,new Api.UpdatePhoneCall({phoneCall:c}));
 function client(id){
  const c={handler:null,addEventHandler(fn){this.handler=fn},removeEventHandler(fn){if(this.handler===fn)this.handler=null},
   async invoke(req){
    requests.push({id,name:req.className,req});
    if(req instanceof Api.phone.GetCallConfig)return new Api.DataJSON({data:JSON.stringify({network_signaling_nosctp:raw})});
    if(req instanceof Api.messages.GetDhConfig)return new Api.messages.DhConfig({p:prime,g:3,version:1,random:Buffer.alloc(256)});
    if(req instanceof Api.phone.RequestCall){if(id!==1||req.gAHash.length!==32)throw Error('unexpected call');
     update(2,new Api.PhoneCallRequested({...call,video:req.video,gAHash:req.gAHash}));return result(new Api.PhoneCallWaiting(call));}
    if(req instanceof Api.phone.ReceivedCall){update(1,new Api.PhoneCallWaiting({...call,receiveDate:date()}));return true;}
    if(req instanceof Api.phone.AcceptCall){gB=req.gB;const accepted=new Api.PhoneCallAccepted({...call,gB});update(1,accepted);return result(accepted);}
    if(req instanceof Api.phone.ConfirmCall){const final={...call,p2pAllowed:true,connections:[],startDate:date(),keyFingerprint:req.keyFingerprint};
     update(2,new Api.PhoneCall({...final,gAOrB:req.gA,keyFingerprint:badFingerprint?L(0):req.keyFingerprint}));
     return result(new Api.PhoneCall({...final,gAOrB:gB}));}
    if(req instanceof Api.phone.SendSignalingData){notify(id===1?2:1,new Api.UpdatePhoneCallSignalingData({phoneCallId:call.id,data:req.data}));return true;}
    if(req instanceof Api.phone.DiscardCall){update(1,new Api.PhoneCallDiscarded({id:call.id,reason:req.reason}));update(2,new Api.PhoneCallDiscarded({id:call.id,reason:req.reason}));return new Api.Updates({updates:[],users:[],chats:[],date:date(),seq:0});}
    throw Error('Unexpected '+req.className);
   }};clients.set(String(id),c);return c;
 }
 return {client,requests,update};
}

window.testLocalCall=async(raw=false)=>{
 const server=fakeServer({raw}),states=[{},{}],tracks=[[],[]];
 const all=[1,2].map((id,index)=>{
  const controller=createCallController({client:server.client(id),selfId:String(id),available:true,
   getDialog:()=>({inputUser:new Api.InputUser({userId:L(id===1?2:1),accessHash:L(5)}),userId:String(id===1?2:1),name:'Synthetic peer',allowed:true}),
   getIncomingName:()=> 'Synthetic peer',
   getMicrophone:async()=>{const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});tracks[index].push(...stream.getTracks());return stream;}});
  controller.subscribe(state=>states[index]=state);
  controller.setEnabled(true);
  return controller;
 });
 const until=async(fn,max=25000)=>{const start=Date.now();while(!fn()&&Date.now()-start<max)await new Promise(r=>setTimeout(r,100));return fn();};
 const snapshots=()=>states.map(s=>({phase:s.phase,flow:s.audioFlow||null,remoteTrack:!!s.remoteStream,remoteMuted:s.remoteMuted??null,muted:s.muted,error:s.error??null}));
 let connected=false,bidirectional=false,mutePreserved=false;
 try{
  await all[0].dial('other');if(!await until(()=>states[1].phase==='incoming'))return {error:'no incoming',states:snapshots()};
  await all[1].accept();
  connected=await until(()=>states.every(s=>s.phase==='active'),25000);
  bidirectional=connected&&await until(()=>states.every(s=>s.audioFlow==='both'),12000);
  if(connected){
   const a=states[0].muted;await all[0].setMuted(true);
   mutePreserved=states[0].muted===true&&tracks[0].at(-1).enabled===false;
   if(!a)await all[0].setMuted(false);
  }
  return {connected,bidirectional,mutePreserved,states:snapshots(),requests:server.requests.length};
 }finally{await all[0].hangup();await Promise.all(all.map(c=>c.destroy()));window.localCallTracksReleased=tracks.flat().every(t=>t.readyState==='ended');}
};
