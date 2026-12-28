import {CHAT_ENTRY_CHOICES} from './chat-entry.mjs';
import {SOUND_EVENTS,SOUND_ID_PATTERN,canonicalSoundId,resolveSoundChoice,soundPreset,normalizeSoundSettings} from './sounds.mjs';
import {COMMANDS,SHORTCUT_OPTIONS,normalizeShortcuts} from './shortcut-settings.mjs';
import {BUFFER_EXPORT_CHOICES,STREAM_EXPORT_CHOICES} from './export-limits.mjs';
import {SPONSOR_DISPLAY_CHOICES} from './sponsor-display.mjs';

export const invalidSettings=()=>Error('SETTINGS_BACKUP_INVALID');
export const isRecord=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
export const exactKeys=(v,keys)=>isRecord(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const choice=options=>v=>{if(!options.includes(v))throw invalidSettings();return v};
const soundSchemes=['telegram','x32','teepee','signal','element','off'];
const volume=v=>{if(!Number.isFinite(v)||v<0||v>1)throw invalidSettings();return v};
const soundId=v=>{if(typeof v!=='string'||!SOUND_ID_PATTERN.test(v))throw invalidSettings();return v};
const shortcutIds=COMMANDS.map(([id])=>id);
function validateMap(v,keys,check){
 if(!isRecord(v))throw invalidSettings();
 const out={};
 for(const [id,value] of Object.entries(v)){
  if(!keys.includes(id))throw invalidSettings();
  out[id]=check(value,id);
 }
 return out;
}
export function validateSounds(v){
 if(exactKeys(v,['scheme','volume'])){
  const scheme=canonicalSoundId(soundId(v.scheme));
  return {scheme:soundSchemes.includes(scheme)?scheme:'telegram',volume:volume(v.volume)};
 }
 if(!isRecord(v)||!Object.keys(v).length||Object.keys(v).some(k=>!['choices','volume'].includes(k)))throw invalidSettings();
 const out={};
 if(Object.hasOwn(v,'volume'))out.volume=volume(v.volume);
 if(Object.hasOwn(v,'choices'))out.choices=validateMap(v.choices,SOUND_EVENTS,(id,event)=>resolveSoundChoice(event,soundId(id)));
 return out;
}
function validateShortcuts(v){
 const out=validateMap(v,shortcutIds,choice(['',...SHORTCUT_OPTIONS]));
 const active=Object.values(out).filter(Boolean);
 if(new Set(active).size!==active.length)throw invalidSettings();
 return out;
}
// The single portable schema. New preferences must be registered here and
// bound once in the UI. No arbitrary localStorage keys are serialized.
export const PORTABLE_SETTINGS=Object.freeze({
 language:choice(['auto','en','zh-Hant','zh-Hans','es','ru','uk']),
 layout:choice(['auto','desktop','mobile']),
 entryFocus:choice(CHAT_ENTRY_CHOICES),
 sounds:validateSounds,
 shortcuts:validateShortcuts,
 sponsorDisplayMode:choice(SPONSOR_DISPLAY_CHOICES),
 bufferExportLimit:choice(BUFFER_EXPORT_CHOICES),
 streamExportLimit:choice(STREAM_EXPORT_CHOICES)
});
// Security/permission opt-ins are deliberately NOT portable.
export const NONPORTABLE_PREFERENCES=Object.freeze(['browserNotifications','experimentalVoiceCalls']);
export function validatePortableSettings(v){
 if(!isRecord(v)||!Object.keys(v).length)throw invalidSettings();
 const out={};
 for(const [key,value] of Object.entries(v)){
  if(!Object.hasOwn(PORTABLE_SETTINGS,key))throw invalidSettings();
  out[key]=PORTABLE_SETTINGS[key](value);
 }
 return out;
}
// Legacy schemes predate per-event selection. Keep the historical sound
// events fixed so importing an old preset cannot reset later-added events.
const legacyPresetEvents=['sent','received','notification']; // Alpha 11's exact event set (91e3bff).
export function mergePortableSettings(current,patch){
 const valid=validatePortableSettings(patch),next={...current};
 for(const [key,value] of Object.entries(valid)){
  if(key==='sounds'){
   const prior=normalizeSoundSettings(current.sounds);
   const choices=Object.hasOwn(value,'scheme')?Object.fromEntries(legacyPresetEvents.filter(e=>SOUND_EVENTS.includes(e)).map(e=>[e,soundPreset(value.scheme)[e]])):value.choices||{};
   next.sounds={volume:value.volume??prior.volume,choices:{...prior.choices,...choices}};
  }else if(key==='shortcuts'){
   const merged=validateShortcuts({...current.shortcuts,...value});
   const normalized=normalizeShortcuts(merged);
   if(Object.entries(merged).some(([id,key])=>normalized[id]!==key))throw invalidSettings();
   next.shortcuts=merged;
  }else next[key]=value;
 }
 return next;
}
export function createPortableSettingsController(bindings){
 if(!exactKeys(bindings,Object.keys(PORTABLE_SETTINGS)))throw Error('SETTINGS_BINDINGS_MISMATCH');
 const snapshot=()=>validatePortableSettings(Object.fromEntries(Object.entries(bindings).map(([key,b])=>[key,b.read()])));
 return {snapshot,apply(patch){
  // Validate and merge before touching any UI or persistent preference.
  const valid=validatePortableSettings(patch),next=mergePortableSettings(snapshot(),valid);
  for(const key of Object.keys(valid))bindings[key].write(next[key]);
 }};
}
