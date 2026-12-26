import test from 'node:test';
import assert from 'node:assert/strict';
import {ChannelTranslator} from '../src/calls/weba/p2p/channelTranslator.ts';
import {parseSdp,serializeSdp} from '../src/calls/weba/sdp/sdpModel.ts';
const video={type:'video',ssrc:'70001',ssrcGroups:[{semantics:'FID',ssrcs:['70001','70002']}],payloadTypes:[{id:96,name:'VP8',clockrate:90000,channels:0}],rtpExtensions:[]};
test('A paused remote camera keeps its SSRC lines, so Chromium shows it again when it resumes',()=>{
 const translator=new ChannelTranslator(true,()=>true);
 translator.setRemoteSetup({'@type':'InitialSetup',ufrag:'abcd',pwd:'a'.repeat(22),renomination:false,fingerprints:[{hash:'sha-256',setup:'passive',fingerprint:'AA'}]});
 let local;const section=contents=>{const sdp=serializeSdp(translator.buildRemoteOffer(contents,local));translator.commitRemoteDescription();local=parseSdp(sdp);return local.media.find(media=>media.kind==='video');};
 const states=[[video],[],[video]].map(section);
 assert.deepEqual(states.map(media=>media.direction),['sendonly','inactive','sendonly']);
 for(const media of states){assert.equal(media.mid,states[0].mid);assert.deepEqual(media.ssrcs,[70001,70002]);assert.deepEqual(media.ssrcGroups,[{semantics:'FID',ssrcs:[70001,70002]}]);}
});
