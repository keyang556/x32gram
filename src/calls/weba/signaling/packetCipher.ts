// Web A packet cipher interface backed by x32gram's tested Web Crypto implementation.
// Packet format and directional key offsets identical to pinned Web A/Web K.
import {createSignalingCrypto} from '../../signaling-crypto.mjs';
export class PacketCipher {
 private cipher;
 constructor(key: Uint8Array,isOutgoing: boolean){this.cipher=createSignalingCrypto({key,outgoing:isOutgoing});}
 encrypt(payload:Uint8Array){return this.cipher.encrypt(payload);}
 decrypt(packet:Uint8Array){return this.cipher.decrypt(packet);}
 destroy(){this.cipher.destroy();}
}
