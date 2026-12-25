// Device-local settings: larger streamed exports never require a larger Blob.
// ZIP32 is deliberately capped below its 4 GiB offset/entry limits.
export const MIB=1024*1024;
export const BUFFER_EXPORT_CHOICES=Object.freeze([8,16,32,64]);
export const STREAM_EXPORT_CHOICES=Object.freeze([32,128,512,1024,2048]);
export const FILE_EXPORT_CHOICES=Object.freeze([1,4,8,16,32,64,128,512,1024,2048]);
export const DEFAULT_BUFFER_EXPORT_MIB=32,DEFAULT_STREAM_EXPORT_MIB=512;
export const normalizeBufferExportMiB=value=>BUFFER_EXPORT_CHOICES.includes(Number(value))?Number(value):DEFAULT_BUFFER_EXPORT_MIB;
export const normalizeStreamExportMiB=value=>STREAM_EXPORT_CHOICES.includes(Number(value))?Number(value):DEFAULT_STREAM_EXPORT_MIB;
export const MAX_BUFFER_ARCHIVE_BYTES=(Math.max(...BUFFER_EXPORT_CHOICES)+24)*MIB;
export function chatExportLimits({stream=false,mediaMiB}={}){
 const mediaBytes=(stream?normalizeStreamExportMiB(mediaMiB):normalizeBufferExportMiB(mediaMiB))*MIB;
 return {messages:2000,scanned:5000,metadataBytes:3*MIB,mediaBytes,fileBytes:mediaBytes,archiveBytes:mediaBytes+24*MIB};
}
export function supportsExportStream(browser=globalThis){return typeof browser?.showSaveFilePicker==='function';}
