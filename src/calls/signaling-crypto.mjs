/*
 * Telegram tgcalls 13.0.0 raw signaling packet crypto.
 * Adapted from Telegram Web K (GPL v3) p2PEncryptor.ts, revision
 * e37907d1a27e39f07743571e68fbf13aa803f7c7, originally from
 * https://github.com/evgeny-nadymov/telegram-react (Copyright 2018 Evgeny Nadymov).
 * Uses Web Crypto for SHA-256/AES-CTR and the same directional key offsets,
 * message key, sequence encoding and 64-counter replay window as Web K.
 * This handles opaque raw packets only; it does not implement SCTP, gzip,
 * SDP negotiation, or media. It is deliberately not exposed to live calls.
 */
import {concatBytes,digest,equalBytes} from './dh.mjs';
export const SIGNALING_MAX_PACKET=128*1024;
const RECEIVE_WINDOW=64;
async function prepareKeyIv(key,msgKey,x){
 const [a,b]=await Promise.all([
  digest('SHA-256',concatBytes(msgKey,key.subarray(x,x+36))),
  digest('SHA-256',concatBytes(key.subarray(x+40,x+76),msgKey))
 ]);
 return {key:concatBytes(a.subarray(0,8),b.subarray(8,24),a.subarray(24,32)),
         iv:concatBytes(b.subarray(0,4),a.subarray(8,16),b.subarray(24,28))};
}
async function aesCtr(mode,material,data){
 const handle=await crypto.subtle.importKey('raw',material.key,{name:'AES-CTR'},false,[mode]);
 try{return new Uint8Array(await crypto.subtle[mode]({name:'AES-CTR',counter:material.iv,length:128},handle,data));}
 finally{material.key.fill(0);material.iv.fill(0);}
}
export function createSignalingCrypto({key,outgoing}){
 if(!(key instanceof Uint8Array)||key.byteLength!==256||typeof outgoing!=='boolean')throw new Error('Invalid signaling key or role');
 const secret=Uint8Array.from(key),incoming=new Set();
 let sequence=0,largest=0,closed=false;
 function assertOpen(){if(closed)throw new Error('Signaling closed');}
 function register(n){
  if(n===0||incoming.has(n)||n+RECEIVE_WINDOW<=largest)return false;
  largest=Math.max(largest,n);
  for(const v of incoming)if(v+RECEIVE_WINDOW<=largest)incoming.delete(v);
  incoming.add(n);return true;
 }
 return Object.freeze({
  async encrypt(payload){
   assertOpen();
   if(!(payload instanceof Uint8Array)||payload.byteLength===0||payload.byteLength>SIGNALING_MAX_PACKET-20)throw new Error('Invalid signaling payload size');
   if(sequence>=0xffffffff)throw new Error('Signaling sequence exhausted');
   const prefix=new Uint8Array(4);new DataView(prefix.buffer).setUint32(0,++sequence,false);
   const packet=concatBytes(prefix,payload),x=(outgoing?0:8)+128;
   try{
    const msgKey=(await digest('SHA-256',concatBytes(secret.subarray(x+88,x+120),packet))).slice(8,24);
    assertOpen();const material=await prepareKeyIv(secret,msgKey,x);const encrypted=await aesCtr('encrypt',material,packet);
    assertOpen();return concatBytes(msgKey,encrypted);
   }finally{packet.fill(0);}
  },
  async decrypt(buffer){
   assertOpen();
   if(!(buffer instanceof Uint8Array)||buffer.byteLength<21||buffer.byteLength>SIGNALING_MAX_PACKET)return undefined;
   const input=Uint8Array.from(buffer),x=(outgoing?8:0)+128,msgKey=input.subarray(0,16);
   let packet;
   try{
    const material=await prepareKeyIv(secret,msgKey,x);
    packet=await aesCtr('decrypt',material,input.subarray(16));assertOpen();
    const expected=(await digest('SHA-256',concatBytes(secret.subarray(x+88,x+120),packet))).subarray(8,24);
    assertOpen();
    if(!equalBytes(expected,msgKey))return undefined;
    const n=new DataView(packet.buffer,packet.byteOffset,packet.byteLength).getUint32(0,false);
    if(!register(n))return undefined;
    return packet.slice(4);
   }finally{packet?.fill(0);}
  },
  destroy(){closed=true;secret.fill(0);incoming.clear();}
 });
}
