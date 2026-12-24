import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {Api} from 'teleproto';
import {buildChatExport,exportOptions,safeExportPath,EXPORT_LIMITS} from '../src/chat-export.mjs';
import {describeExportChat,exportTelegramChat,projectTakeoutMessage} from '../src/telegram-export.mjs';
import {demoAdapter} from '../src/demo.js';
import {setLocale,t,LANGUAGES} from '../src/i18n.mjs';
const now=Math.floor(Date.now()/1000);
const opts={format:'json',media:[],fileMiB:8,from:'',to:'',ownOnly:false,locale:'en'};
const chat={id:'2',name:'<img src=https://example.invalid>',exportType:'personal_chat'};
const row=(id,override={})=>({id,date:now,out:true,sender:'<b>Name</b>',senderId:'user1',text:'<script>alert(1)</script>',...override});
function source(rows,download=async()=>new Uint8Array([1,2,3,4])){return {async *messages(){yield* rows},download};}
test('Date validation is strict and local inclusive end, public export forces own messages',()=>{
 assert.throws(()=>exportOptions({...opts,from:'2026-02-30'},chat));
 assert.throws(()=>exportOptions({...opts,from:'2026-03-02',to:'2026-03-01'},chat));
 const o=exportOptions({...opts,from:'2026-03-01',to:'2026-03-01'},{...chat,public:true});
 assert.equal(o.ownOnly,true);assert.equal(o.from,new Date(2026,2,1).getTime()/1000);assert.equal(o.until,new Date(2026,2,2).getTime()/1000);
 assert.throws(()=>exportOptions(opts,{...chat,restricted:true}));
});
test('Safe HTML, Telegram-style JSON, selected ZIP media and skipped restricted content',async()=>{
 const media={kind:'file',filename:'../../x<evil>.html',size:4,downloadable:true};
 const artifact=await buildChatExport({chat,options:{...opts,format:'both',media:['file']},source:source([row(3,{restricted:true,text:'PROTECTED_SECRET'}),row(2,{media}),row(1,{out:false})])});
 const zipped=unzipSync(new Uint8Array(await artifact.blob.arrayBuffer()));
 const data=JSON.parse(strFromU8(zipped['result.json'])),html=strFromU8(zipped['messages.html']);
 assert.deepEqual(data.messages.map(m=>m.id),[1,2]);assert.equal(artifact.protectedSkipped,1);
 assert.equal(data.type,'personal_chat');assert.equal(data.messages[0].text,'<script>alert(1)</script>');
 assert.equal(html.includes('<script>'),false);assert.equal(html.includes('<img src='),false);assert.equal(html.includes('PROTECTED_SECRET'),false);
 assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('default-src'));
 const path=data.messages[1].file;assert.ok(path.startsWith('files/2-'));assert.ok(!path.includes('../'));assert.deepEqual(zipped[path],new Uint8Array([1,2,3,4]));
 assert.equal(artifact.partial,false);assert.ok(safeExportPath('file',5,'../../evil').startsWith('files/5-'));
});
test('Limits explicitly mark partial; selected unknown media is reported without storage or download',async()=>{
 let downloads=0;
 const media={kind:'file',filename:'unknown',size:0,downloadable:false};
 const artifact=await buildChatExport({chat,options:{...opts,media:['file']},source:source([row(9,{media}),row(8),row(7)],async()=>{downloads++;return new Uint8Array()}),limits:{...EXPORT_LIMITS,messages:2}});
 assert.equal(artifact.partial,true);assert.match(artifact.filename,/-partial\.zip$/);assert.equal(artifact.mediaSkipped,1);assert.equal(downloads,0);
 const data=JSON.parse(strFromU8(unzipSync(new Uint8Array(await artifact.blob.arrayBuffer()))['result.json']));assert.equal(data.x32gram_export.partial,true);
});
test('Cancel stops collection, does not create artifact',async()=>{
 const c=new AbortController();
 await assert.rejects(buildChatExport({chat,options:opts,signal:c.signal,source:{async *messages(){yield row(1);c.abort();yield row(2)}}}),e=>e.name==='AbortError');
});
test('Demo exports only selected synthetic chat and explicitly saves generated ZIP to synthetic Saved Messages',async()=>{
 const demo=demoAdapter();
 const artifact=await demo.exportChat('1',{...opts,format:'both',media:['file']});
 assert.equal(artifact.messages,36);
 const zip=unzipSync(new Uint8Array(await artifact.blob.arrayBuffer()));
 assert.ok(zip['files/32-report.txt']);assert.ok(zip['messages.html']);assert.ok(zip['result.json']);
 assert.equal((await demo.messages('2')).some(m=>m.file?.name===artifact.filename),false);
 await demo.saveChatExport(artifact,'x32gram chat history export',undefined);
 assert.equal((await demo.messages('2')).some(m=>m.file?.name===artifact.filename),true);
});
const me={id:1n,firstName:'Me'};
const other=new Api.User({id:2n,firstName:'Other',accessHash:3n});
const dialog={id:'2',name:'Other',entity:other,inputEntity:new Api.InputPeerUser({userId:2n,accessHash:3n})};
const raw=(id,date=now,media,extra={})=>new Api.Message({id,peerId:new Api.PeerUser({userId:2n}),fromId:new Api.PeerUser({userId:1n}),out:true,date,message:'synthetic',media,...extra});
function mockClient({messages=[],ownOnly=false,denied=false,splitCount=1}={}){
 const calls=[];const client={invoke:async(request,dc,options)=>{
  calls.push({request,dc,options});
  assert.ok(request.getBytes().length>0); // actual installed TL serialization
  if(request.className==='account.InitTakeoutSession'){
   if(denied)throw Object.assign(Error('wait'),{errorMessage:'TAKEOUT_INIT_DELAY_86400'});
   return {id:123n};
  }
  assert.equal(request.className,'InvokeWithTakeout');assert.equal(String(request.takeoutId),'123');
  const query=request.query;
  switch(query.className){
   case 'messages.GetSplitRanges':return Array.from({length:splitCount},(_,i)=>new Api.MessageRange({minId:1+i*1000,maxId:1000+i*1000}));
   case 'InvokeWithMessagesRange':
    assert.equal(query.query.className,ownOnly?'messages.Search':'messages.GetHistory');
    if(ownOnly)assert.equal(query.query.fromId.className,'InputPeerSelf');
    return {messages:query.query.offsetId===0?messages:[],users:[other],chats:[]};
   case 'upload.GetFile':assert.equal(dc,4);return {bytes:new Uint8Array([1,2,3,4])};
   case 'account.FinishTakeoutSession':return true;
   default:throw Error('unexpected '+query.className);
  }
 }};
 return {client,calls};
}
test('Takeout requests serialize, wrap split ranges and route file downloads to the media DC',async()=>{
 const doc=new Api.Document({id:5n,accessHash:6n,fileReference:Buffer.from([1]),date:now,mimeType:'text/plain',size:4n,dcId:4,attributes:[new Api.DocumentAttributeFilename({fileName:'report.txt'})]});
 const media=new Api.MessageMediaDocument({document:doc});
 const {client,calls}=mockClient({messages:[raw(5,now,media),raw(4,now,undefined,{noforwards:true})]});
 const result=await exportTelegramChat({client,me,dialog,options:{...opts,media:['file']}});
 const init=calls[0].request;
 assert.equal(init.messageUsers,true);assert.equal(init.files,true);assert.equal(String(init.fileMaxSize),String(8*1024*1024));assert.ok(!init.contacts);
 assert.ok(calls.some(c=>c.request.query?.className==='upload.GetFile'));
 assert.equal(calls.at(-1).request.query.className,'account.FinishTakeoutSession');assert.equal(calls.at(-1).request.query.success,true);
 assert.ok(calls.every(c=>c.options.timeout===20000&&c.options.floodSleepThreshold===0));
 const files=unzipSync(new Uint8Array(await result.blob.arrayBuffer()));
 assert.deepEqual(files['files/5-report.txt'],new Uint8Array([1,2,3,4]));assert.equal(result.protectedSkipped,1);
});
test('Date-bounded Takeout stops at lower cutoff; security delay never falls back to normal history',async()=>{
 const day=new Date();const dt=day.getFullYear()+'-'+String(day.getMonth()+1).padStart(2,'0')+'-'+String(day.getDate()).padStart(2,'0');
 const start=exportOptions({...opts,from:dt},chat).from;
 const {client,calls}=mockClient({messages:[raw(5,start+30),raw(4,start-30)]});
 const result=await exportTelegramChat({client,me,dialog,options:{...opts,from:dt}});
 assert.equal(result.messages,1);
 assert.equal(calls.filter(c=>c.request.query?.className==='InvokeWithMessagesRange').length,1);
 const denied=mockClient({denied:true});
 await assert.rejects(exportTelegramChat({client:denied.client,me,dialog,options:opts}),/CHAT_EXPORT_TAKEOUT_DELAY/);
 assert.equal(denied.calls.length,1);
});
test('Own-only public channel policy and protected peer rejection',async()=>{
 const entity={className:'Channel',id:77n,title:'Public',username:'public',broadcast:true};
 const d={id:'-10077',entity,inputEntity:new Api.InputPeerChannel({channelId:77n,accessHash:9n})};
 const desc=describeExportChat(d,1);assert.equal(desc.public,true);assert.equal(desc.exportType,'public_channel');
 const own=new Api.Message({id:10,peerId:new Api.PeerChannel({channelId:77n}),fromId:new Api.PeerUser({userId:1n}),out:true,date:now,message:'mine'});
 const stranger=new Api.Message({id:9,peerId:new Api.PeerChannel({channelId:77n}),fromId:new Api.PeerUser({userId:3n}),out:false,date:now,message:'theirs'});
 const {client,calls}=mockClient({ownOnly:true,messages:[own,stranger],splitCount:2});
 const result=await exportTelegramChat({client,me,dialog:d,options:opts});
 assert.equal(result.messages,1);assert.ok(calls[0].request.messageChannels);assert.equal(calls[0].request.messageUsers,undefined);
 assert.ok(calls.some(c=>c.request.query?.query?.className==='messages.Search'));
 const json=JSON.parse(await result.blob.text());assert.equal(json.x32gram_export.own_only,true);assert.equal(json.messages[0].text,'mine');
 const protectedPeer={...d,entity:{...entity,noforwards:true}};
 const fail=mockClient();
 await assert.rejects(exportTelegramChat({client:fail.client,me,dialog:protectedPeer,options:opts}),/CHAT_EXPORT_RESTRICTED/);assert.equal(fail.calls.length,0);
});
test('All locales cover export labels and truncation notice',()=>{
 for(const {code} of LANGUAGES){setLocale(code);for(const key of ['匯出聊天紀錄','部分匯出：請縮小日期範圍後再匯出。','確認上傳至我的收藏']){assert.ok(t(key));if(code!=='zh-Hant')assert.notEqual(t(key),key);}}
 setLocale('zh-Hant');
});
test('Takeout bounds inspected server rows even when all fall outside selected dates',async()=>{
 let inspected=0,finished;
 const client={invoke:async(request)=>{
  if(request.className==='account.InitTakeoutSession')return {id:123n};
  const q=request.query;
  if(q.className==='messages.GetSplitRanges')return [new Api.MessageRange({minId:1,maxId:20000})];
  if(q.className==='account.FinishTakeoutSession'){finished=q;return true;}
  const page=q.query,limit=page.limit;const start=page.offsetId?page.offsetId-1:20000;
  inspected+=limit;return {messages:Array.from({length:limit},(_,i)=>raw(start-i,now)),users:[],chats:[]};
 }};
 const result=await exportTelegramChat({client,me,dialog,options:{...opts,to:'2000-01-01'}});
 const json=JSON.parse(await result.blob.text());assert.equal(inspected,5000);assert.equal(result.messages,0);assert.equal(result.partial,true);assert.equal(json.x32gram_export.scanned,5000);assert.ok(!finished.success);
});
