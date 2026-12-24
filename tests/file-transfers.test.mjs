import test from 'node:test';
import assert from 'node:assert/strict';
import {accountUploadBytes,PART_BYTES,BUFFERED_DOWNLOAD_BYTES,requiresSavePicker,uploadParts,writeDownload,sanitizeFilename} from '../src/file-transfers.mjs';
test('Telegram config and premium status determine upload cap, not a fixed 25 MiB',()=>{
 assert.equal(accountUploadBytes({upload_max_fileparts_default:4100,upload_max_fileparts_premium:8200}),4100*PART_BYTES);
 assert.equal(accountUploadBytes({upload_max_fileparts_default:4100,upload_max_fileparts_premium:8200},true),8200*PART_BYTES);
 assert.equal(accountUploadBytes(),4000*PART_BYTES);assert.equal(accountUploadBytes({},true),8000*PART_BYTES);
 assert.equal(accountUploadBytes({upload_max_fileparts_default:-1}),4000*PART_BYTES);
});
test('Upload reads exact part ranges and reports completion after each successful part, rejects too big/empty',async()=>{
 const size=2*PART_BYTES+123,ranges=[],sent=[],progress=[];
 const file={size,slice(start,end){ranges.push([start,end]);return new Blob([new Uint8Array(end-start)]);}};
 const count=await uploadParts(file,async(i,total,bytes)=>{sent.push([i,total,bytes.byteLength]);return true;},{maxBytes:3*PART_BYTES,progress:v=>progress.push(v)});
 assert.equal(count,3);assert.deepEqual(ranges,[[0,PART_BYTES],[PART_BYTES,2*PART_BYTES],[2*PART_BYTES,size]]);
 assert.deepEqual(sent.sort((a,b)=>a[0]-b[0]),[[0,3,PART_BYTES],[1,3,PART_BYTES],[2,3,123]]);assert.equal(progress.at(-1),1);
 await assert.rejects(uploadParts(file,()=>true,{maxBytes:size-1}));await assert.rejects(uploadParts({...file,size:0},()=>true,{maxBytes:size}));
});
test('Large downloads use a local streaming destination and verify file size',async()=>{
 assert.equal(requiresSavePicker(BUFFERED_DOWNLOAD_BYTES),false);assert.equal(requiresSavePicker(BUFFERED_DOWNLOAD_BYTES+1),true);
 const out=[],chunks=[new Uint8Array([1]),new Uint8Array([2,3])];
 assert.equal(await writeDownload(chunks,bytes=>out.push(...bytes),{size:3}),3);assert.deepEqual(out,[1,2,3]);
 await assert.rejects(writeDownload(chunks,()=>{}, {size:4}),/FILE_DOWNLOAD_SIZE_INVALID/);
 assert.equal(sanitizeFilename('a/b.txt'),'a_b.txt');
});
test('Cancellation prevents further file reads and reports no completion',async()=>{
 const a=new AbortController(),file=new Blob([new Uint8Array(PART_BYTES+1)]);let calls=0;
 await assert.rejects(uploadParts(file,async()=>{calls++;a.abort();return true;},{maxBytes:file.size,workers:1,signal:a.signal}),{name:'AbortError'});
 assert.equal(calls,1);
 const b=new AbortController();b.abort();await assert.rejects(writeDownload([new Uint8Array([1])],()=>assert.fail(),{signal:b.signal}),{name:'AbortError'});
});
