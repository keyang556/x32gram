import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createCipheriv} from 'node:crypto';
import {Api} from 'teleproto';
import {createCallerHandshake,createCalleeHandshake,fetchCallDhConfig,verificationEmojiIndices} from '../src/calls/dh.mjs';
import {createSignalingCrypto,SIGNALING_MAX_PACKET} from '../src/calls/signaling-crypto.mjs';
// Telegram's public standard 2048-bit safe prime, also pinned in Teleproto.
const p=Uint8Array.from(Buffer.from('c71caeb9c6b1c9048e6c522f70f13f73980d40238e3e21c14934d037563d930f48198a0aa7c14058229493d22530f4dbfa336f6e0ac925139543aed44cce7c3720fd51f69458705ac68cd4fe6b6b13abdc9746512969328454f18faf8c595f642477fe96bb2a941d5bcd1d4ac8cc49880708fa9b378e3c4f3a9060bee67cf9a4a4a695811051907e162753b56b0f6b410dba74d8a84b2a14b3144e0ef1284754fd17ed950d5965b4b9dd46582db1178d169c6bc465b0d6ff9ca3928fef5b9ae4e418fc15e83ebea0f87fa9ff5eed70050ded2849f47bf959d956850ce929851f0d8115f635b105ee2e4e15d04b2454bf6f4fadf034b10403119cd8e3b92fcc5b','hex'));
const config={p,g:3};
test('Call DH uses fresh 256-byte key, exact commitment and signed little-endian fingerprint',async()=>{
 const caller=await createCallerHandshake(config),callee=await createCalleeHandshake(config,caller.commitment());
 const accepted=await caller.acceptPeer(callee.publicB());
 assert.equal(accepted.key,undefined);
 const a=caller.confirmServer(accepted.fingerprint),b=await callee.verifyCaller(accepted.publicA,accepted.fingerprint);
 assert.equal(a.key.length,256);assert.deepEqual(a.key,b.key);assert.deepEqual(a.emojiHash,b.emojiHash);
 assert.equal(a.fingerprint,createHash('sha1').update(a.key).digest().readBigInt64LE(12).toString());
 assert.deepEqual(Buffer.from(a.emojiHash),createHash('sha256').update(a.key).update(accepted.publicA).digest());
 assert.deepEqual(verificationEmojiIndices(a.emojiHash),verificationEmojiIndices(b.emojiHash));
 await assert.rejects(caller.acceptPeer(callee.publicB()),/consumed/);
 await assert.rejects(callee.verifyCaller(accepted.publicA,a.fingerprint),/consumed/);
 caller.destroy();callee.destroy();a.key.fill(0);b.key.fill(0);
});
test('Call DH fails closed on bad prime/generator, invalid public value, commitment, wrong key fingerprint or duplicate confirmation',async()=>{
 await assert.rejects(createCallerHandshake({p:new Uint8Array(256).fill(1),g:3}));
 await assert.rejects(createCallerHandshake({p,g:8}));
 const invalid=await createCallerHandshake(config);await assert.rejects(invalid.acceptPeer(new Uint8Array(256)),/range/);
 await assert.rejects(invalid.acceptPeer(new Uint8Array(256)),/consumed/);
 const caller=await createCallerHandshake(config),bad=await createCalleeHandshake(config,new Uint8Array(32));
 const a=await caller.acceptPeer(bad.publicB());await assert.rejects(bad.verifyCaller(a.publicA,a.fingerprint),/commitment/);
 const caller2=await createCallerHandshake(config),callee2=await createCalleeHandshake(config,caller2.commitment());
 const a2=await caller2.acceptPeer(callee2.publicB());await assert.rejects(callee2.verifyCaller(a2.publicA,'0'),/fingerprint/);
 await assert.rejects(callee2.verifyCaller(a2.publicA,a2.fingerprint),/consumed/);
 assert.throws(()=>caller2.confirmServer('0'),/fingerprint/);caller.destroy();bad.destroy();caller2.destroy();callee2.destroy();
});
test('DH config query uses Teleproto real TL schema and rejects a missing config',async()=>{
 const client={invoke:async req=>{assert.ok(req instanceof Api.messages.GetDhConfig);assert.equal(req.version,0);assert.equal(req.randomLength,256);return new Api.messages.DhConfig({g:3,p:Buffer.from(p),version:1,random:Buffer.alloc(256)})}};
 assert.deepEqual(await fetchCallDhConfig(client),config);
 await assert.rejects(fetchCallDhConfig({invoke:async()=>null}),/Missing/);
});
function nativeReference(key,payload,x,seq){
 const header=Buffer.alloc(4);header.writeUInt32BE(seq);
 const plain=Buffer.concat([header,payload]),sha=(...parts)=>createHash('sha256').update(Buffer.concat(parts)).digest();
 const msg=sha(key.subarray(x+88,x+120),plain).subarray(8,24);
 const a=sha(msg,key.subarray(x,x+36)),b=sha(key.subarray(x+40,x+76),msg);
 const aes=Buffer.concat([a.subarray(0,8),b.subarray(8,24),a.subarray(24,32)]);
 const iv=Buffer.concat([b.subarray(0,4),a.subarray(8,16),b.subarray(24,28)]);
 const cipher=createCipheriv('aes-256-ctr',aes,iv);
 return Buffer.concat([msg,cipher.update(plain),cipher.final()]);
}
test('Current Web K raw signaling crypto matches independent Node AES-CTR reference in both directions',async()=>{
 const key=Uint8Array.from({length:256},(_,i)=>i),payload=new TextEncoder().encode('hello signaling');
 const caller=createSignalingCrypto({key,outgoing:true}),callee=createSignalingCrypto({key,outgoing:false});
 const a=await caller.encrypt(payload),b=await callee.encrypt(payload);
 assert.deepEqual(Buffer.from(a),nativeReference(Buffer.from(key),payload,128,1));
 assert.deepEqual(Buffer.from(b),nativeReference(Buffer.from(key),payload,136,1));
 assert.deepEqual(await callee.decrypt(a),payload);assert.deepEqual(await caller.decrypt(b),payload);
 assert.equal(await caller.decrypt(a),undefined);assert.equal(await callee.decrypt(a),undefined);
 caller.destroy();callee.destroy();await assert.rejects(caller.encrypt(payload),/closed/);
});
test('Signaling rejects tampering, oversized/truncated input and counters outside the replay window',async()=>{
 const key=new Uint8Array(256).fill(91),payload=new Uint8Array([1,2,3]);
 const a=createSignalingCrypto({key,outgoing:true}),b=createSignalingCrypto({key,outgoing:false});
 const first=await a.encrypt(payload),tampered=first.slice();tampered[tampered.length-1]^=1;
 assert.equal(await b.decrypt(tampered),undefined);
 assert.equal(await b.decrypt(first.slice(0,20)),undefined);
 assert.equal(await b.decrypt(new Uint8Array(SIGNALING_MAX_PACKET+1)),undefined);
 await assert.rejects(a.encrypt(new Uint8Array(SIGNALING_MAX_PACKET)),/size/);
 let last;for(let i=0;i<64;i++)last=await a.encrypt(payload);
 assert.deepEqual(await b.decrypt(last),payload);
 assert.equal(await b.decrypt(first),undefined);
 a.destroy();b.destroy();
});
