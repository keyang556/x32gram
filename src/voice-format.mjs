// Telegram voice notes use Opus in a single-channel Ogg container.
// https://core.telegram.org/tdlib/docs/classtd_1_1td__api_1_1input_message_voice_note.html
export const VOICE_MAX_SECONDS=600;
export const VOICE_MAX_BYTES=16*1024*1024;
const starts=(a,offset,text)=>offset+text.length<=a.length&&[...text].every((c,i)=>a[offset+i]===c.charCodeAt(0));
export function inspectOggOpus(bytes){
 const a=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 const v=new DataView(a.buffer,a.byteOffset,a.byteLength);
 let pos=0,serial=null,sequence=0,preSkip=0,channels=0,lastGranule=0n,eos=false,pages=0;
 while(pos<a.length){
  if(!starts(a,pos,'OggS')||pos+27>a.length||a[pos+4]!==0||eos)return null;
  const flags=a[pos+5],granule=v.getBigUint64(pos+6,true),stream=v.getUint32(pos+14,true),seq=v.getUint32(pos+18,true),segments=a[pos+26];
  const firstData=pos+27+segments;
  if(firstData>a.length)return null;
  let len=0;for(let i=0;i<segments;i++)len+=a[pos+27+i];
  if(firstData+len>a.length)return null;
  if(!pages){
   if(!(flags&2)||!segments||a[pos+27]<19||!starts(a,firstData,'OpusHead'))return null;
   channels=a[firstData+9];preSkip=v.getUint16(firstData+10,true);serial=stream;sequence=seq;
  }else if(serial!==stream||seq!==((sequence+1)>>>0)||(flags&2))return null;
  sequence=seq;pages++;
  if(granule!==0xffffffffffffffffn){if(granule<lastGranule)return null;lastGranule=granule;}
  eos=!!(flags&4);pos=firstData+len;
 }
 if(!eos||pages<2||channels!==1||lastGranule<BigInt(preSkip))return null;
 const duration=Number(lastGranule-BigInt(preSkip))/48000;
 if(!Number.isFinite(duration)||duration<=0||duration>VOICE_MAX_SECONDS+2)return null;
 return {channels,duration,durationSeconds:Math.max(1,Math.round(duration))};
}
export const RECORD_MIME_TYPES=['audio/ogg;codecs=opus','audio/webm;codecs=opus'];
export function voiceMimeType(MediaRecorderClass=globalThis.MediaRecorder){
 if(!MediaRecorderClass||typeof MediaRecorderClass.isTypeSupported!=='function')return null;
 return RECORD_MIME_TYPES.find(type=>{try{return MediaRecorderClass.isTypeSupported(type)}catch{return false}})||null;
}
function abortIf(signal){if(signal?.aborted)throw new DOMException('Aborted','AbortError')}
export async function prepareVoiceNote(blob,{signal}={}){
 abortIf(signal);
 if(!(blob instanceof Blob)||!blob.size||blob.size>VOICE_MAX_BYTES)throw Error('VOICE_FILE_INVALID');
 // Do not trust a MIME label. Validate Ogg packet/header pages, mono and duration.
 let output=new Uint8Array(await blob.arrayBuffer()),info=inspectOggOpus(output);
 if(!info){
  // Chrome/Edge encode WebM Opus despite lacking Ogg recording. Remux existing
  // voice packets locally rather than changing the file extension or uploading
  // a WebM file mislabeled as Ogg. Stereo inputs must be downmixed if supported.
  const format=starts(output,0,'OggS')?'ogg':output[0]===0x1a&&output[1]===0x45&&output[2]===0xdf&&output[3]===0xa3?'webm':null;
  if(!format)throw Error('VOICE_FORMAT_UNSUPPORTED');
  const {Input,BlobSource,OGG,WEBM,Output,OggOutputFormat,BufferTarget,Conversion,EncodedPacketSink,EncodedAudioPacketSource}=await import('mediabunny');
  abortIf(signal);const input=new Input({formats:[format==='ogg'?OGG:WEBM],source:new BlobSource(blob)});
  let conversion,mux;const cancel=()=>{if(conversion)conversion.cancel().catch(()=>{});else if(mux)mux.cancel().catch(()=>{})};
  try{
   const audio=await input.getPrimaryAudioTrack();
   if(!audio||await audio.getCodec()!=='opus')throw Error('VOICE_FORMAT_UNSUPPORTED');
   abortIf(signal);
   const target=new BufferTarget();mux=new Output({format:new OggOutputFormat(),target});
   signal?.addEventListener('abort',cancel,{once:true});abortIf(signal);
   if(await audio.getNumberOfChannels()===1){
    // Exact packet copy (no WebCodecs encoder dependency for mono WebM).
    const source=new EncodedAudioPacketSource('opus'),config=await audio.getDecoderConfig();
    if(!config)throw Error('VOICE_FORMAT_UNSUPPORTED');
    const sink=new EncodedPacketSink(audio);mux.addAudioTrack(source);await mux.start();
    let first=true;
    for await(const packet of sink.packets()){
     abortIf(signal);await source.add(packet,first?{decoderConfig:config}:undefined);first=false;
    }
    if(first)throw Error('VOICE_EMPTY');
    await mux.finalize();
   }else{
    // Some hardware ignores requested mono. Downmix only if WebCodecs can
    // really decode/encode this content; otherwise do not send it.
    conversion=await Conversion.init({input,output:mux,tracks:'primary',video:{discard:true},audio:{codec:'opus',numberOfChannels:1}});
    if(!conversion.isValid||!conversion.utilizedTracks.includes(audio))throw Error('VOICE_FORMAT_UNSUPPORTED');
    abortIf(signal);await conversion.execute();
   }
   abortIf(signal);
   if(!target.buffer)throw Error('VOICE_FORMAT_UNSUPPORTED');
   output=new Uint8Array(target.buffer);info=inspectOggOpus(output);
  }finally{signal?.removeEventListener('abort',cancel);if(mux&&mux.state!=='finalized'&&mux.state!=='canceled')await mux.cancel().catch(()=>{});input.dispose()}
 }
 if(!info||output.length>VOICE_MAX_BYTES)throw Error('VOICE_FORMAT_UNSUPPORTED');
 abortIf(signal);
 return {blob:new Blob([output],{type:'audio/ogg'}),duration:info.durationSeconds,preciseDuration:info.duration};
}
