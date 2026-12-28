import test from 'node:test';
import assert from 'node:assert/strict';
import {SETTINGS_FILENAME,SETTINGS_MARKER,SETTINGS_MAX_BYTES,SETTINGS_SEARCH_LIMIT,SETTINGS_VERSION,encodeSettings,decodeSettings,settingsCaption,isSettingsBackupMessage,createSettingsSync} from '../src/settings-sync.mjs';
import {demoAdapter} from '../src/demo.js';
const settings={language:'zh-Hant',layout:'auto',sounds:{scheme:'x32',volume:.45}};
const description='x32gram settings backup. No account login data.';
const encoded=encodeSettings(settings);
const caption=settingsCaption(description);
const doc={className:'Document',size:encoded.byteLength,mimeType:'application/json',attributes:[{className:'DocumentAttributeFilename',fileName:SETTINGS_FILENAME}]};
const peer={className:'PeerUser',userId:'42'};
const item=(id=12,patch={})=>({id,date:1760000000,peerId:peer,out:true,message:caption,media:{className:'MessageMediaDocument',document:doc},...patch});
test('Allowlisted settings schema round-trips all supported combinations; never serializes private fields',()=>{
 assert.deepEqual(decodeSettings(encoded),settings);
 assert.deepEqual(decodeSettings(encoded.buffer),settings);
 for(const language of ['auto','en','zh-Hant','zh-Hans','es','ru','uk'])for(const layout of ['auto','desktop','mobile'])for(const scheme of ['telegram','x32','off']){
  const value={language,layout,sounds:{scheme,volume:1}};
  assert.deepEqual(decodeSettings(encodeSettings(value)),value);
 }
 const parsed=JSON.parse(new TextDecoder().decode(encoded));
 assert.deepEqual(Object.keys(parsed),['format','version','settings']);
 assert.deepEqual(Object.keys(parsed.settings),['language','layout','sounds']);
 assert.throws(()=>encodeSettings({...settings,session:'sensitive'}));
 assert.throws(()=>encodeSettings({...settings,sounds:{...settings.sounds,notificationPermission:true}}));
 assert.throws(()=>encodeSettings({...settings,language:'unknown'}));
 assert.throws(()=>encodeSettings({...settings,sounds:{scheme:'off',volume:Infinity}}));
});
test('Decode rejects unknown/prototype keys, versions, invalid UTF8, malformed/oversized payloads',()=>{
 const raw=JSON.parse(new TextDecoder().decode(encoded));
 const asBytes=s=>new TextEncoder().encode(typeof s==='string'?s:JSON.stringify(s));
 for(const value of [
  {...raw,version:2},{...raw,format:'other'},
  {...raw,settings:{...settings,phone:'sensitive'}},
  {...raw,settings:{...settings,sounds:{scheme:'telegram',volume:-1}}},
  {...raw,settings:{...settings,sounds:{scheme:'telegram',volume:'0.5'}}},
  {...raw,settings:{...settings,layout:'__proto__'}},
  {...raw,settings:[]},
  {...raw,unknown:null},
  '{"format":"x32gram-settings","version":1,"settings":{"language":"auto","layout":"auto","sounds":{"scheme":"off","volume":0},"__proto__":{"polluted":true}}}',
  '{',
 ])assert.throws(()=>decodeSettings(asBytes(value)),/SETTINGS_BACKUP_INVALID/);
 assert.throws(()=>decodeSettings(new Uint8Array([0xff,0xfe])));
 assert.throws(()=>decodeSettings(new Uint8Array(SETTINGS_MAX_BYTES+1)));
 assert.equal({}.polluted,undefined);
});
test('Backup marker is exact and human description identifies x32gram',()=>{
 assert.equal(caption,SETTINGS_MARKER+'\n'+description);
 assert.throws(()=>settingsCaption('some backup'));
 assert.throws(()=>settingsCaption('x32gram\nextra control'));
 assert.throws(()=>settingsCaption('x32gram'+'a'.repeat(500)));
});
test('Only own unforwarded exact Saved Messages documents are eligible',()=>{
 assert.equal(isSettingsBackupMessage(item(),42),true);
 assert.equal(isSettingsBackupMessage(item(2,{out:false,senderId:'42'}),42),true);
 for(const patch of [
  {peerId:{className:'PeerUser',userId:99}},
  {peerId:{className:'PeerChannel',channelId:42}},
  {fromId:{className:'PeerUser',userId:99}},
  {senderId:'99'},
  {savedPeerId:{className:'PeerUser',userId:99}},
  {out:false},{fwdFrom:{}},{forward:{}},{viaBotId:'99'},{viaBusinessBotId:'99'},{noforwards:true},
  {message:'prefixed '+caption},
  {message:SETTINGS_MARKER+'\nother app'},
  {message:caption+'\n'},
  {media:{className:'MessageMediaPhoto',document:doc}},
  {media:{className:'MessageMediaDocument',document:{...doc,attributes:[{className:'DocumentAttributeFilename',fileName:'different.json'}]}}},
 ])assert.equal(isSettingsBackupMessage(item(13,patch),42),false,JSON.stringify(patch));
});
test('List validates own documents, newest first, skips malformed files and pages by message ID',async()=>{
 let searchArgs,downloads=[];
 const create=results=>createSettingsSync({selfId:'42',upload:async()=>{},search:async args=>{searchArgs=args;return results},download:async m=>{downloads.push(m.id);return encoded}});
 let sync=create([item(9),item(11,{fwdFrom:{}}),item(10)]);
 assert.deepEqual(await sync.listSettingsBackups(),{entries:[{settings,date:1760000000,id:10},{settings,date:1760000000,id:9}],nextOffset:null,skipped:0});
 assert.deepEqual(searchArgs,{marker:SETTINGS_MARKER,limit:SETTINGS_SEARCH_LIMIT,offsetId:0});
 assert.deepEqual(downloads,[10,9]);
 downloads=[];
 const invalid=item(11,{media:{className:'MessageMediaDocument',document:{...doc,size:SETTINGS_MAX_BYTES+1}}});
 sync=create([item(9),invalid]);
 assert.deepEqual(await sync.listSettingsBackups(),{entries:[{settings,date:1760000000,id:9}],nextOffset:null,skipped:1});
 assert.deepEqual(downloads,[9]);
 assert.deepEqual((await create([item(4,{fwdFrom:{}})]).listSettingsBackups()).entries,[]);
 sync=createSettingsSync({selfId:42,search:async()=>[item()],download:async()=>new Uint8Array(encoded.byteLength-1)});
 assert.equal((await sync.listSettingsBackups()).skipped,1);
 sync=createSettingsSync({selfId:42,search:async()=>[item()],download:async()=>{throw Error('NETWORK')}});
 await assert.rejects(sync.listSettingsBackups(),/NETWORK/);
 const many=Array.from({length:20},(_,i)=>item(30-i));
 assert.equal((await create(many).listSettingsBackups()).nextOffset,11);
 assert.deepEqual((await create([item(11),item(10)]).listSettingsBackups({offsetId:11})).entries.map(e=>e.id),[10]);
});
test('Backup upload only receives re-encoded data and marker caption; invalid imports do not upload',async()=>{
 let uploaded=[];
 const sync=createSettingsSync({selfId:42,upload:async(bytes,text)=>{uploaded.push([bytes,text]);return {id:8,date:new Date(1760000000000)}}});
 assert.deepEqual(await sync.backupSettings(encoded,description),{id:8,date:1760000000});
 assert.deepEqual(uploaded.map(([bytes,text])=>[decodeSettings(bytes),text]),[[settings,caption]]);
 await assert.rejects(sync.backupSettings(new Uint8Array([1]),description));
 await assert.rejects(sync.backupSettings(encoded,'unknown'));
 assert.equal(uploaded.length,1);
});
test('Demo writes and restores synthetic Saved Messages only',async()=>{
 const demo=demoAdapter();
 assert.deepEqual((await demo.listSettingsBackups()).entries,[]);
 await demo.backupSettings(encoded,description);
 const found=(await demo.listSettingsBackups()).entries[0];
 assert.deepEqual(found.settings,settings);
 const saved=(await demo.messages('2')).find(m=>m.id===found.id);
 assert.equal(saved.file.name,SETTINGS_FILENAME);
 assert.equal(saved.text,caption);
 assert.equal((await demo.messages('1')).some(m=>m.file?.name===SETTINGS_FILENAME),false);
 const other={...settings,layout:'mobile'};
 await demo.backupSettings(encodeSettings(other),description);
 assert.deepEqual((await demo.listSettingsBackups()).entries.map(e=>e.settings),[other,settings]);
});
test('V2 preserves event-specific x32, Android, Desktop and Off; v1 still readable',async()=>{
 const {soundPreset}=await import('../src/sounds.mjs');
 const v2={...settings,sounds:{volume:.5,choices:{...soundPreset('telegram'),sent:'off',received:'x32',call_connecting:'android'}}};
 const future={...v2,sounds:{volume:.5,choices:{...v2.sounds.choices,sent:'desktop',call_incoming:'unknown',received:'minimal'}}};
 const sanitized=decodeSettings(encodeSettings(future));assert.equal(sanitized.sounds.choices.sent,'android');assert.equal(sanitized.sounds.choices.call_incoming,'desktop');assert.equal(sanitized.sounds.choices.received,'x32');assert.equal(sanitized.sounds.choices.call_connecting,'android');
 const data=encodeSettings(v2);assert.equal(JSON.parse(new TextDecoder().decode(data)).version,SETTINGS_VERSION);
 assert.deepEqual(decodeSettings(data),v2);assert.deepEqual(decodeSettings(encoded),settings);
 for(const invalid of [{...v2.sounds.choices,foreign:'x32'},{...v2.sounds.choices,call_busy:['android']}])assert.throws(()=>encodeSettings({...v2,sounds:{volume:1,choices:invalid}}));
});

test('v3 preserves entry-focus preference while v1/v2 remain accepted',()=>{
 const v3={language:'en',layout:'desktop',entryFocus:'composer',sounds:{choices:{},volume:.45}};
 const doc=JSON.parse(new TextDecoder().decode(encodeSettings(v3)));assert.equal(doc.version,SETTINGS_VERSION);
 assert.equal(decodeSettings(encodeSettings(v3)).entryFocus,'composer');
 assert.throws(()=>encodeSettings({...v3,entryFocus:'invalid'}));
 assert.throws(()=>decodeSettings(new TextEncoder().encode(JSON.stringify({...doc,version:2}))));
 assert.deepEqual(decodeSettings(encodeSettings({...settings,entryFocus:'unread'})),{...settings,entryFocus:'unread'});
 assert.deepEqual(decodeSettings(new TextEncoder().encode(JSON.stringify({...doc,version:3}))),v3);
 assert.equal(decodeSettings(encoded).entryFocus,undefined);
});

test('Legacy V1 minimal and newly encoded x32 backup both restore canonical x32',()=>{
 const legacy={format:'x32gram-settings',version:1,settings:{...settings,sounds:{scheme:'minimal',volume:.45}}};
 const bytes=new TextEncoder().encode(JSON.stringify(legacy));
 assert.deepEqual(decodeSettings(bytes),settings);
 assert.equal(JSON.parse(new TextDecoder().decode(encodeSettings(legacy.settings))).settings.sounds.scheme,'x32');
});

test('Demo pages through more than one page of backups without overlap',async()=>{
 const demo=demoAdapter();
 for(let i=0;i<SETTINGS_SEARCH_LIMIT+1;i++)await demo.backupSettings(encoded,description);
 const first=await demo.listSettingsBackups();
 assert.equal(first.entries.length,SETTINGS_SEARCH_LIMIT);
 assert.equal(first.nextOffset,first.entries.at(-1).id);
 const second=await demo.listSettingsBackups({offsetId:first.nextOffset});
 assert.equal(second.entries.length,1);assert.equal(second.nextOffset,null);
 assert.ok(second.entries[0].id<first.entries.at(-1).id);
});
