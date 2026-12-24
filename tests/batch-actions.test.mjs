import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {BATCH_LIMIT,BATCH_BYTES,batchRows,validBatchIds,validateBatchRows,batchDownloadable,batchDeleteScopes,batchCanForward,unchangedBatchMedia,buildBatchArchive,executeBatchDelete,boundedBatchRequest} from '../src/batch-actions.mjs';
import {createBatchAdapter} from '../src/batch-adapter.mjs';
import {demoAdapter} from '../src/demo.js';
import {t,setLocale,LANGUAGES} from '../src/i18n.mjs';
const row=(id,name='one.txt',size=4)=>({id,file:{name,size},raw:{document:{id:id+100}},text:'demo'});
test('bounded selection rejects duplicates and window contains focused item',()=>{
 assert.throws(()=>validBatchIds([1,1]));assert.throws(()=>validBatchIds(Array.from({length:BATCH_LIMIT+1},(_,i)=>i+1)));
 const rows=Array.from({length:500},(_,i)=>({id:i+1}));assert.ok(batchRows(rows,420).some(m=>m.id===420));assert.equal(batchRows(rows,420).length,200);
 assert.throws(()=>validateBatchRows([1,2],[row(1)]));assert.deepEqual(validateBatchRows([2,1],[row(2),row(1)]).map(m=>m.id),[1,2]);
});
test('permissions require every selected item and intersect deletion scopes',()=>{
 assert.equal(batchCanForward([row(1),{...row(2),restricted:true}],{}),false);
 assert.deepEqual(batchDeleteScopes([row(1),row(2)],m=>m.id===1?['local','everyone']:['local']),['local']);
 assert.equal(batchDownloadable([row(1),row(2,'big.bin',BATCH_BYTES)],{}),false);
 assert.equal(batchDownloadable([row(1),{...row(2),restricted:true}],{}),false);
 assert.equal(unchangedBatchMedia([row(1)],[{...row(1),raw:{document:{id:999}}}]),false);
});
test('ZIP includes all files, avoids collisions and disallows incomplete output',async()=>{
 const rows=[row(1,'../same.txt'),row(2,'../same.txt')];
 const blob=await buildBatchArchive(rows,{},async()=>new Blob(['test']));
 const files=unzipSync(new Uint8Array(await blob.arrayBuffer()));
 assert.equal(Object.keys(files).length,2);assert.ok(Object.keys(files).every(name=>!name.includes('/')));
 assert.equal(new TextDecoder().decode(Object.values(files)[1]),'test');
 await assert.rejects(buildBatchArchive(rows,{},async m=>{if(m.id===2)throw Error('network');return new Blob(['test'])}));
 await assert.rejects(buildBatchArchive(rows,{},async()=>new Blob(['longer than expected'])));
});
test('deletion stops after uncertain result with verified count only',async()=>{
 const calls=[],confirmed=[];
 const outcome=await executeBatchDelete([row(1),row(2),row(3)],async m=>{calls.push(m.id);if(m.id===2)throw Error('network');return true},{onConfirmed:id=>confirmed.push(id)});
 assert.deepEqual(calls,[1,2]);assert.deepEqual(confirmed,[1]);assert.deepEqual(outcome,{confirmed:[1],uncertain:2,total:3});
 const timeout=await executeBatchDelete([row(1)],()=>new Promise(()=>{}),{timeoutMs:5});
 assert.deepEqual(timeout,{confirmed:[],uncertain:1,total:1});
 await assert.rejects(boundedBatchRequest(()=>new Promise(()=>{}),5));
});
test('adapter refuses mismatched peer and verifies forwarded result in destination',async()=>{
 const msg=(id,peer,out=true)=>({className:'Message',id,peerId:peer,out});
 const source={id:'1',entity:{}},target={id:'2',entity:{}};
 let wrong=false;
 const client={getEntity:async id=>({id}),getMessages:async(id,{ids})=>ids.map(mid=>msg(mid,wrong?'9':id)),forwardMessages:async()=>[msg(101,'2'),msg(102,'2')]};
 const adapter=createBatchAdapter({client,peer:id=>id,getDialog:id=>id==='1'?source:target,normalize:m=>m,peerId:p=>p?.id??p});
 assert.equal((await adapter.forwardBatch('1',[1,2],'2')).messages.length,2);
 wrong=true;await assert.rejects(adapter.batchMessages('1',[1]));
});
test('offline demo batch verifies and forwards multiple messages into same destination explicitly',async()=>{
 const a=demoAdapter(),rows=await a.messages('1'),ids=rows.slice(0,2).map(m=>m.id),initial=(await a.messages('2')).length;
 assert.equal((await a.batchMessages('1',ids)).length,2);
 const result=await a.forwardBatch('1',ids,'2');assert.equal(result.messages.length,2);assert.equal((await a.messages('2')).length,initial+2);
});
test('batch UI keys are translated for all supported locales',()=>{
 for(const {code} of LANGUAGES){setLocale(code);assert.notEqual(t('選取多則訊息'),'');assert.ok(t('已選取 {count} 則訊息，最多 20 則',{count:6}).includes('6'));if(code!=='zh-Hant')assert.notEqual(t('批次訊息操作'),'批次訊息操作')}
});
