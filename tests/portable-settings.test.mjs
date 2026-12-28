import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PORTABLE_SETTINGS,NONPORTABLE_PREFERENCES,createPortableSettingsController,mergePortableSettings,validatePortableSettings} from '../src/portable-settings.mjs';
import {encodeSettings,decodeSettings,createSettingsSync,SETTINGS_VERSION} from '../src/settings-sync.mjs';
import {soundPreset} from '../src/sounds.mjs';
import {defaultShortcuts} from '../src/shortcut-settings.mjs';
const full=()=>({language:'zh-Hant',layout:'mobile',entryFocus:'last',sounds:{volume:.3,choices:{...soundPreset('telegram'),reply_sent:'off',typing:'x32'}},shortcuts:{...defaultShortcuts(),saved:''},sponsorDisplayMode:'separate',bufferExportLimit:64,streamExportLimit:1024});
test('All current portable fields use the same v4 bytes for local and Saved Messages',async()=>{
 const value=full(),bytes=encodeSettings(value);
 assert.equal(JSON.parse(new TextDecoder().decode(bytes)).version,SETTINGS_VERSION);
 assert.deepEqual(Object.keys(value).sort(),Object.keys(PORTABLE_SETTINGS).sort());
 assert.deepEqual(decodeSettings(bytes),value);
 const sync=createSettingsSync({selfId:42,upload:async(uploaded)=>{assert.deepEqual(uploaded,bytes);return {id:1}}});
 await sync.backupSettings(bytes,'x32gram backup');
 for(const key of ['session','password','browserNotifications','experimentalVoiceCalls','cloudDraftEnabled','localLock','apiHash','sponsoredEnabled'])assert.throws(()=>encodeSettings({...value,[key]:true}));
});
test('Old versions preserve missing top-level settings and newly introduced sound events',()=>{
 const now=full(),utf8=x=>new TextEncoder().encode(JSON.stringify(x));
 const legacy=(version,settings)=>decodeSettings(utf8({format:'x32gram-settings',version,settings}));
 for(const version of [1,2,3]){
  const patch={language:'en',layout:'auto',sounds:version===1?{scheme:'off',volume:.8}:{choices:{sent:'off'},volume:.8},...(version===3?{entryFocus:'composer'}:{})};
  const merged=mergePortableSettings(now,legacy(version,patch));
  assert.equal(merged.language,'en');assert.equal(merged.layout,'auto');assert.equal(merged.entryFocus,version===3?'composer':'last');
  assert.equal(merged.sounds.volume,.8);assert.equal(merged.sounds.choices.sent,'off');
  assert.equal(merged.sounds.choices.typing,'x32');assert.equal(merged.sounds.choices.reply_sent,'off');
  for(const key of ['shortcuts','sponsorDisplayMode','bufferExportLimit','streamExportLimit'])assert.deepEqual(merged[key],now[key]);
 }
});
test('Partial nested patches and invalid shortcut conflicts are atomic',()=>{
 const now=full(),writes=[];
 const bindings=Object.fromEntries(Object.keys(now).map(key=>[key,{read:()=>now[key],write:value=>{writes.push(key);now[key]=value}}]));
 const controller=createPortableSettingsController(bindings);
 assert.throws(()=>controller.apply({language:'en',shortcuts:{saved:now.shortcuts.archive}}));
 assert.deepEqual(writes,[]);
 controller.apply({shortcuts:{saved:'Primary+Shift+1'},sounds:{choices:{sent:'off'}}});
 assert.deepEqual(writes,['shortcuts','sounds']);assert.equal(now.shortcuts.saved,'Primary+Shift+1');assert.equal(now.shortcuts.archive,'Primary+9');assert.equal(now.sounds.choices.typing,'x32');assert.equal(now.sounds.volume,.3);
 assert.throws(()=>createPortableSettingsController({...bindings,extra:{}}));
 assert.throws(()=>validatePortableSettings(JSON.parse('{"__proto__":{"polluted":true}}')));
});
test('Every preference read/write is classified portable or an explicit safety exclusion',()=>{
 const paths=['app.js','calls/ui.mjs','shortcut-settings.mjs'];
 const aliases={chatEntryFocus:'entryFocus'};
 const keys=new Set(paths.flatMap(path=>[...readFileSync(new URL('../src/'+path,import.meta.url),'utf8').matchAll(/\b(?:readPreference|writePreference|read|write)\(['"]([\w]+)['"]/g)].map(m=>m[1])));
 for(const key of ['bufferExportLimit','streamExportLimit','shortcuts'])keys.add(key);
 for(const key of keys)assert.ok(Object.hasOwn(PORTABLE_SETTINGS,aliases[key]||key)||NONPORTABLE_PREFERENCES.includes(key),'Unclassified preference: '+key);
 for(const key of Object.keys(PORTABLE_SETTINGS))assert.ok([...keys].some(k=>(aliases[k]||k)===key),'Missing preference: '+key);
});
