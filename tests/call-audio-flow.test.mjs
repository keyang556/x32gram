import test from 'node:test';
import assert from 'node:assert/strict';
import {audioCounters,audioTraffic} from '../src/calls/weba/p2p/audioFlow.ts';
import {audioStatusKeys,callControls,callShortcut} from '../src/calls/ui.mjs';
const rows=(sent=0,received=0)=>[
 {id:'o',type:'outbound-rtp',kind:'audio',packetsSent:sent},
 {id:'i',type:'inbound-rtp',mediaType:'audio',packetsReceived:received},
 {id:'v',type:'outbound-rtp',kind:'video',packetsSent:1000},
 {id:'remote',type:'remote-inbound-rtp',kind:'audio',packetsReceived:9000},
 {id:'candidate',type:'candidate-pair',kind:'audio',packetsSent:3000,address:'private'},
];
test('Audio traffic evidence counts only changes in local audio RTP, no private candidate details or media content',()=>{
 const base=audioCounters(rows(10,10));
 assert.deepEqual([...base.keys()],['o','i']);
 assert.equal(audioTraffic(audioCounters(rows(10,10)),base),'none');
 assert.equal(audioTraffic(audioCounters(rows(11,10)),base),'outgoing');
 assert.equal(audioTraffic(audioCounters(rows(10,11)),base),'incoming');
 assert.equal(audioTraffic(audioCounters(rows(11,11)),base),'both');
 assert.equal(audioTraffic(audioCounters(rows(0,0)),base),'none');
 assert.equal(audioTraffic(audioCounters([{id:'new',type:'inbound-rtp',kind:'audio',packetsReceived:4}]),base),'incoming');
 assert.equal(audioCounters([{id:'bad',type:'inbound-rtp',kind:'audio',packetsReceived:NaN}]).size,0);
});
test('RTP notice distinguishes asymmetric traffic from verified bidirectional packets, and never declares muted audio as failure',()=>{
 assert.deepEqual(audioStatusKeys({phase:'connecting',audioFlow:'both'}),[]);
 assert.deepEqual(audioStatusKeys({phase:'reconnecting',audioFlow:'both'}),[]);
 assert.deepEqual(audioStatusKeys({phase:'active',audioFlow:'both'}),['已偵測到雙向音訊封包。']);
 assert.ok(audioStatusKeys({phase:'active',audioFlow:'none',remoteMuted:true})[0].includes('靜音'));
 assert.equal(callControls('reconnecting').hangup,true);
 assert.equal(callControls('reconnecting').mute,true);
 assert.equal(callShortcut({key:'n',altKey:true},'reconnecting'),'hangup');
});
test('Accessible diagnostics distinguish pre-ICE, encrypted media negotiation and pending remote audio',()=>{
 assert.deepEqual(audioStatusKeys({phase:'connecting',transportStage:'negotiating'}),[]);
 assert.deepEqual(audioStatusKeys({phase:'connecting',transportStage:'ice'}),['正在建立 ICE 網路連線。']);
 assert.deepEqual(audioStatusKeys({phase:'connecting',transportStage:'dtls'}),['正在建立加密媒體連線。']);
 assert.deepEqual(audioStatusKeys({phase:'connecting',transportStage:'media'}),['媒體連線已建立，等待對方音訊。']);
});
