import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Api} from 'teleproto';
import {createVideoParts,createVideoStreams,loadWhole} from '../src/video-stream.mjs';
const MIB=1024*1024,scope='https://unit.test/x32gram/';
// The real worker file, joined to a page that has the real stream code.
function browser({old=false}={}){
 const handlers={},page=new EventTarget();let claims=0;
 const client={postMessage:(data,ports)=>page.dispatchEvent(Object.assign(new Event('message'),{data,ports}))};
 const self={registration:{scope},skipWaiting(){},addEventListener:(type,f)=>{handlers[type]=f;},clients:{get:async id=>id==='page'?client:undefined,claim:async()=>{claims++;page.controller=worker;}}};
 const worker=Object.assign(new EventTarget(),{state:'activated',postMessage:(data,ports)=>{if(!old)handlers.message({data,ports,waitUntil(){}});}});
 vm.runInNewContext(readFileSync(new URL('../static/notification-worker.js',import.meta.url),'utf8'),{self,URL,Response,MessageChannel,Promise,Number,String,Infinity,setTimeout,clearTimeout});
 const registration={scope,active:worker,update:async()=>{old=false;}};
 Object.assign(page,{startMessages(){},register:async()=>registration});
 const get=async(url,range,clientId='page')=>{let answer;handlers.fetch({clientId,request:{url,headers:new Headers(range?{Range:range}:{})},respondWith:r=>{answer=r;}});return answer;};
 return {page,get,claims:()=>claims,streams:createVideoStreams({serviceWorker:page,baseURI:scope+'?v=1',retryMs:1})};
}
test('the player gets exactly the requested bytes, at most one part at a time',async()=>{
 const b=browser(),size=2.5*MIB,asked=[];
 const s=await b.streams.open({size,type:'video/webm',part:async(start,length)=>{asked.push([start,length]);return new Uint8Array(length).fill(7);}});
 assert.ok(s.url.startsWith(scope+'video-stream/'));assert.equal(b.claims(),1);assert.equal(s.used(),false);
 const check=async(range,start,length)=>{
  const r=await b.get(s.url,range);assert.equal(r.status,206);assert.equal(r.headers.get('Content-Type'),'video/webm');
  assert.equal(r.headers.get('Content-Range'),`bytes ${start}-${start+length-1}/${size}`);assert.equal((await r.arrayBuffer()).byteLength,length);assert.deepEqual(asked.pop(),[start,length]);
 };
 await check(undefined,0,MIB);await check('bytes=0-1',0,2);await check('bytes=1048000-',1048000,MIB-1048000);await check(`bytes=${2*MIB}-`,2*MIB,MIB/2);
 assert.equal((await b.get(s.url,`bytes=${size}-`)).status,503);assert.equal((await b.get(s.url,'bytes=-5')).status,416);
 assert.equal((await b.get(s.url,'bytes=0-','other')).status,404);assert.equal(await b.get(scope+'version.json'),undefined);
 assert.equal(s.used(),true);s.close();assert.equal((await b.get(s.url,'bytes=0-')).status,503);assert.deepEqual(asked,[]);
});
test('a failed part is tried again, and closing stops one on its way',async()=>{
 const b=browser();let tries=0;
 const s=await b.streams.open({size:4,type:'text/html',part:async(start,length)=>{if(++tries<3)throw Error('offline');return new Uint8Array(length);}});
 const r=await b.get(s.url);assert.deepEqual([r.status,r.headers.get('Content-Type'),tries],[206,'video/mp4',3]);
 const slow=await b.streams.open({size:4,type:'video/mp4',part:(start,length,signal)=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))))});
 const answer=b.get(slow.url);setTimeout(slow.close,20);assert.equal((await answer).status,503);
});
test('an old worker is updated, and without a worker there is no stream',async()=>{
 const b=browser({old:true});assert.ok(await b.streams.open({size:1,type:'video/mp4'}));
 for(const serviceWorker of [undefined,Object.assign(new EventTarget(),{startMessages(){},register:async()=>{throw Error('denied');}})])
  assert.equal(await createVideoStreams({serviceWorker:serviceWorker??null,baseURI:scope}).open({size:1,type:'video/mp4'}),null);
});
test('Telegram parts are cut to size, and an expired file permission is renewed once',async()=>{
 const raw=(fileReference,id=9n)=>({id:5,media:{document:{id,accessHash:1n,fileReference:Buffer.from([fileReference]),dcId:2}}}),asked=[];let fresh=raw(2),fetched=0;
 const client={getMessages:async()=>{fetched++;return [fresh];},iterDownload:async function*(file,options){
  asked.push([file.className,file.fileReference[0],options.dcId,options.offset,options.limit]);
  if(file.fileReference[0]===1)throw Object.assign(Error('expired'),{errorMessage:'FILE_REFERENCE_EXPIRED'});
  yield Buffer.from([1,2,3]);yield Buffer.from([4,5,6]);
 }};
 const {videoPart}=createVideoParts({client,Api,peer:id=>id}),m={id:5,raw:raw(1)};
 assert.deepEqual([...await videoPart('1',m,10,4)],[1,2,3,4]);assert.deepEqual(asked,[['InputDocumentFileLocation',1,2,10,4],['InputDocumentFileLocation',2,2,10,4]]);
 await videoPart('1',m,0,2);assert.equal(fetched,1);
 await assert.rejects(videoPart('1',m,0,9),/INCOMPLETE/);
 fresh=raw(2,8n);await assert.rejects(videoPart('1',{id:5,raw:raw(1)},0,2),/expired/);
 await assert.rejects(videoPart('1',{...m,restricted:true},0,2),/RESTRICTED/);
});
test('without streaming a video of any size is loaded in order, and a failure stops the rest',async()=>{
 const size=6*MIB+5,seen=[],asked=[],never=new AbortController().signal;let failures=1;
 const part=async(start,length)=>{asked.push(length);if(start===MIB&&failures-->0)throw Error('offline');return new Uint8Array(length).fill(start/MIB);};
 const blob=await loadWhole({size,type:'video/mp4',part},never,v=>seen.push(v),1),bytes=new Uint8Array(await blob.arrayBuffer());
 assert.deepEqual([blob.size,blob.type,seen.at(-1),Math.max(...asked)],[size,'video/mp4',1,MIB]);
 for(let i=0;i<=6;i++)assert.equal(bytes[i*MIB],i);
 let calls=0;await assert.rejects(loadWhole({size:100*MIB,type:'video/mp4',part:async()=>{calls++;throw Error('offline');}},never,()=>{},1),/offline/);assert.ok(calls<=12);
 const stop=new AbortController();const loading=loadWhole({size:9,type:'video/mp4',part:(a,b,signal)=>new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason)))},stop.signal,()=>{});stop.abort();await assert.rejects(loading,{name:'AbortError'});
});

test('audio MIME uses shared worker ranges; aborting closes only the selected stream',async()=>{
 const b=browser(),abort=new AbortController(),size=40*MIB+13,asked=[];
 const audio=await b.streams.open({size,type:'audio/mpeg',signal:abort.signal,part:async(start,length)=>{asked.push(length);return new Uint8Array(length);}});
 const video=await b.streams.open({size:12,type:'video/mp4',part:async(start,length)=>new Uint8Array(length)});
 const result=await b.get(audio.url,'bytes='+40*MIB+'-');
 assert.equal(result.headers.get('Content-Type'),'audio/mpeg');assert.equal(result.headers.get('Cache-Control'),'no-store');assert.equal((await result.arrayBuffer()).byteLength,13);
 abort.abort();assert.equal((await b.get(audio.url,'bytes=0-')).status,503);assert.equal((await b.get(video.url,'bytes=0-')).status,206);
 video.close();assert.deepEqual(asked,[13]);assert.equal(await b.streams.open({size,type:'audio/mpeg',part:async()=>{},signal:abort.signal}),null);
});
test('raw message constraints and restrictions returned on file-reference refresh are honored',async()=>{
 let reads=0;const raw={id:5,media:{document:{id:9n,accessHash:1n,fileReference:Buffer.from([1]),dcId:2}}};
 const client={getMessages:async()=>[{...raw,noforwards:true}],iterDownload:async function*(){reads++;throw Object.assign(Error('file-ref'),{errorMessage:'FILE_REFERENCE_EXPIRED'});}};
 const {videoPart}=createVideoParts({client,Api,peer:id=>id,allowed:id=>id==='allowed'});
 await assert.rejects(videoPart('denied',{id:5,raw},0,2),/RESTRICTED/);assert.equal(reads,0);
 await assert.rejects(videoPart('allowed',{id:5,raw:{...raw,ttlPeriod:1}},0,2),/RESTRICTED/);assert.equal(reads,0);
 await assert.rejects(videoPart('allowed',{id:5,raw},0,2),/RESTRICTED/);assert.equal(reads,1);
});
