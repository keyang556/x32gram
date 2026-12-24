// Telegram one-to-one voice/video DH key exchange (not a media engine).
// Protocol: https://core.telegram.org/api/end-to-end/video-calls
// Reuse the pinned Teleproto SDK's MTProto DH validation and modular arithmetic.
// Reference: Web K e37907d1a27e39f07743571e68fbf13aa803f7c7
// src/lib/crypto/generateDh.ts, computeDhKey.ts; no app call/UI is wired here.
import {Api,helpers} from 'teleproto';
import {checkDhParams} from 'teleproto/network/Authenticator';
import {Buffer} from 'buffer';

const PRIMITIVE_BYTES=256;
const bytesToInt=x=>helpers.readBigIntFromBuffer(Buffer.from(x),false,false);
const nativeInt=x=>BigInt(x.toString());
const paddedInt=x=>new Uint8Array(helpers.readBufferFromBigInt(x,PRIMITIVE_BYTES,false,false));
export function concatBytes(...parts){
 const output=new Uint8Array(parts.reduce((total,p)=>total+p.byteLength,0));
 let i=0;for(const p of parts){output.set(p,i);i+=p.byteLength;}return output;
}
export function equalBytes(a,b){
 if(a.byteLength!==b.byteLength)return false;
 let diff=0;for(let i=0;i<a.byteLength;i++)diff|=a[i]^b[i];return diff===0;
}
export async function digest(name,value){
 return new Uint8Array(await crypto.subtle.digest(name,value));
}
function bytes(value,length,label){
 if(!(value instanceof Uint8Array)||value.byteLength!==length)throw new Error('Invalid '+label);
 return Uint8Array.from(value);
}
function peerBytes(value,label){
 // Native callers can omit leading zero bytes. Hash the exact received
 // representation for g_a commitment/SAS, then validate the numeric range.
 if(!(value instanceof Uint8Array)||value.byteLength===0||value.byteLength>PRIMITIVE_BYTES)throw new Error('Invalid '+label);
 return Uint8Array.from(value);
}
function validateConfig(raw){
 const p=bytes(raw?.p,PRIMITIVE_BYTES,'DH prime'),g=raw?.g;
 const n=bytesToInt(p),prime=nativeInt(n);
 // checkDhParams validates safe prime, generator and public-value range.
 // The midpoint is only a dummy range witness here; both actual DH public
 // values are checked independently before a shared key is ever derived.
 checkDhParams(prime,g,prime>>1n);
 return {p:n,prime,g};
}
export async function fetchCallDhConfig(client){
 // version 0 always asks for complete p and g. Do not rely on a missing cache.
 const config=await client.invoke(new Api.messages.GetDhConfig({version:0,randomLength:PRIMITIVE_BYTES}));
 if(!(config instanceof Api.messages.DhConfig))throw new Error('Missing call DH configuration');
 validateConfig(config);
 return {p:Uint8Array.from(config.p),g:config.g};
}
function generatePower(cfg){
 const {prime,p,g}=cfg;
 for(let n=0;n<64;n++){
  const random=crypto.getRandomValues(new Uint8Array(PRIMITIVE_BYTES));
  const exponent=bytesToInt(random);random.fill(0);
  if(nativeInt(exponent)<=1n||nativeInt(exponent)>=prime-1n)continue;
  const value=helpers.modExp(helpers.returnBigInt(g),exponent,p);
  try{checkDhParams(prime,g,nativeInt(value));}
  catch{continue;}
  return {exponent,publicBytes:paddedInt(value)};
 }
 throw new Error('Could not generate call DH public value');
}
async function derive(cfg,secret,peer){
 const value=bytesToInt(peer);
 checkDhParams(cfg.prime,cfg.g,nativeInt(value));
 const key=paddedInt(helpers.modExp(value,secret,cfg.p));
 const hash=await digest('SHA-1',key);
 // Telegram TL long is signed, little-endian low 64 bits of SHA-1.
 const fingerprint=helpers.readBigIntFromBuffer(Buffer.from(hash.subarray(12)),true,true).toString();
 return {key,fingerprint};
}
// The returned public bytes are copies. Each instance consumes its exponent
// on the first derivation attempt; duplicate/alternate updates cannot replay it.
// JS big-integer internals cannot guarantee zeroisation; release their reference.
export async function createCallerHandshake(config){
 const cfg=validateConfig(config);let {exponent,publicBytes}=generatePower(cfg);
 let state='awaiting-accept',pendingKey;
 const commitment=await digest('SHA-256',publicBytes);
 return Object.freeze({
  commitment:()=>commitment.slice(),
  async acceptPeer(publicB){
   if(state!=='awaiting-accept')throw new Error('Call handshake already consumed');
   state='deriving';const secret=exponent;exponent=undefined;
   let result;
   try{
    const b=peerBytes(publicB,'g_b');
    result=await derive(cfg,secret,b);
    if(state==='destroyed')throw new Error('Call closed');
    const emojiHash=await digest('SHA-256',concatBytes(result.key,publicBytes));
    if(state==='destroyed')throw new Error('Call closed');
    state='awaiting-server-confirm';pendingKey={...result,emojiHash};
    // Do not send g_a before validated g_b, or hand out a signaling key
    // before phone.confirmCall has returned its final fingerprint.
    return {fingerprint:result.fingerprint,publicA:publicBytes.slice()};
   }catch(e){if(result)result.key.fill(0);state='destroyed';throw e;}
  },
  confirmServer(finalFingerprint){
   if(state!=='awaiting-server-confirm'||!pendingKey)throw new Error('Call handshake already consumed');
   if(String(finalFingerprint)!==pendingKey.fingerprint){pendingKey.key.fill(0);pendingKey=undefined;state='destroyed';throw new Error('Call DH fingerprint mismatch');}
   const result=pendingKey;pendingKey=undefined;state='completed';return result;
  },
  destroy(){state='destroyed';exponent=undefined;pendingKey?.key.fill(0);pendingKey=undefined;publicBytes.fill(0);commitment.fill(0);}
 });
}
export async function createCalleeHandshake(config,originalCommitment){
 const cfg=validateConfig(config),commitment=bytes(originalCommitment,32,'g_a hash');
 let {exponent,publicBytes}=generatePower(cfg),state='awaiting-confirm';
 return Object.freeze({
  publicB:()=>publicBytes.slice(),
  async verifyCaller(publicA,serverFingerprint){
   if(state!=='awaiting-confirm')throw new Error('Call handshake already consumed');
   state='deriving';const secret=exponent;exponent=undefined;
   let result;
   try {
    const a=peerBytes(publicA,'g_a');
    if(!equalBytes(await digest('SHA-256',a),commitment))throw new Error('Call DH commitment mismatch');
    if(state==='destroyed')throw new Error('Call closed');
    result=await derive(cfg,secret,a);
    if(String(serverFingerprint)!==result.fingerprint)throw new Error('Call DH fingerprint mismatch');
    if(state==='destroyed')throw new Error('Call closed');
    const emojiHash=await digest('SHA-256',concatBytes(result.key,a));
    if(state==='destroyed')throw new Error('Call closed');
    state='completed';
    return {...result,emojiHash};
   }catch(e){if(result)result.key.fill(0);state='destroyed';throw e;}
  },
  destroy(){state='destroyed';exponent=undefined;publicBytes.fill(0);commitment.fill(0);}
 });
}
// For a future call dialog, the authenticated SHA-256 hash drives the official
// 333-element human verification table. Return indices only: never substitute
// a different table or imply users have already compared the emojis.
export function verificationEmojiIndices(hash){
 const input=bytes(hash,32,'emoji fingerprint'),view=new DataView(input.buffer,input.byteOffset,input.byteLength),out=[];
 for(let i=0;i<32;i+=8)out.push(Number((view.getBigUint64(i)&0x7fffffffffffffffn)%333n));
 return out;
}
