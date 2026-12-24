import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {scopeFor,checkedRecord,restoreCredentials,appDescriptor,sealRecord,unsealRecord,createRememberStore,authorizeSession,setPasswordVisibility} from '../src/remember-session.mjs';
import {setLocale,t,LANGUAGES} from '../src/i18n.mjs';

const scope=scopeFor('/x32gram/index.html');
const fake='1'+'A'.repeat(352); // synthetic data; never a real authentication key
const builtin={apiId:42,apiHash:'a'.repeat(32),phone:'synthetic',password:'not stored'};
const descriptor=appDescriptor(builtin,false);
const record={...descriptor,version:1,optIn:true,session:fake};
function backend(){
 let value;
 return {read:async()=>value,write:async x=>{value=structuredClone(x)},clear:async()=>{value=undefined}};
}
test('Session record accepts only explicit opt-in and expected fields',()=>{
 assert.equal(scope,scopeFor('/x32gram/'));
 assert.equal(scope,scopeFor('/x32gram'));
 assert.equal(checkedRecord({...record,optIn:false}),null);
 assert.equal(checkedRecord({...record,session:'invalid'}),null);
 assert.deepEqual(checkedRecord({...record,password:'no',phone:'no',otp:'no',apiHash:'a'.repeat(32)}),record);
 assert.deepEqual(restoreCredentials(record,builtin),{apiId:42,apiHash:builtin.apiHash,session:fake});
 assert.equal(restoreCredentials(record,{...builtin,apiId:99}),null);
 const custom={...appDescriptor(builtin,true),optIn:true,version:1,session:fake};
 assert.deepEqual(restoreCredentials(custom,null),{apiId:42,apiHash:builtin.apiHash,session:fake});
});
test('AES-GCM encrypted record round-trips with nonextractable key, rejects other scope and tampering',async()=>{
 const sealed=await sealRecord(record,webcrypto,scope);
 assert.equal(sealed.key.extractable,false);
 assert.equal(new TextDecoder().decode(sealed.data).includes(fake),false);
 assert.deepEqual(await unsealRecord(sealed,webcrypto,scope),record);
 await assert.rejects(unsealRecord(sealed,webcrypto,scopeFor('/other/')));
 const changed=new Uint8Array(sealed.data);changed[0]^=1;
 await assert.rejects(unsealRecord({...sealed,data:changed.buffer},webcrypto,scope));
});
test('Store defaults to empty, requires opt-in, and clear wins over asynchronous save',async()=>{
 const db=backend(),store=createRememberStore(db,webcrypto,scope);
 assert.equal(await store.read(),null);
 await assert.rejects(store.save(descriptor,fake,false),/OPT_IN_REQUIRED/);
 assert.equal(await store.read(),null);
 await store.save(descriptor,fake,true);
 assert.deepEqual(await store.read(),record);
 const saving=store.save(descriptor,fake,true),clearing=store.clear();
 await Promise.all([saving,clearing]);
 assert.equal(await store.read(),null);
 await db.write({version:1,key:null});
 await assert.rejects(store.read(),/STORAGE_INVALID/);
 assert.equal(await db.read(),undefined);
});
test('Automatic restore never starts interactive login flow',async()=>{
 const methods=[];
 const client={connect:async()=>methods.push('connect'),checkAuthorization:async()=>{methods.push('checkAuthorization');return true},start:async()=>methods.push('start')};
 await authorizeSession(client,true,{phoneNumber:()=>{throw Error('Must not be called')}});
 assert.deepEqual(methods,['connect','checkAuthorization']);
 methods.length=0;
 await assert.rejects(authorizeSession({...client,checkAuthorization:async()=>false},true,{}),/SESSION_NOT_AUTHORIZED/);
 assert.deepEqual(methods,['connect']);
 await authorizeSession(client,false,{});
 assert.equal(methods.at(-1),'start');
});
test('Password control holds stable label and pressed state; hidden on non-password prompts',()=>{
 const input={},attrs={},button={setAttribute:(key,value)=>{attrs[key]=value}};
 setPasswordVisibility(input,button,true);assert.equal(input.type,'text');assert.equal(attrs['aria-pressed'],'true');
 setPasswordVisibility(input,button,false);assert.equal(input.type,'password');assert.equal(attrs['aria-pressed'],'false');
 setPasswordVisibility(input,button,true,false);assert.equal(button.hidden,true);assert.equal(input.type,'password');assert.equal(attrs['aria-pressed'],'false');
 for(const {code} of LANGUAGES){
  setLocale(code);assert.ok(t('保持登入狀態（自動登入）'));assert.ok(t('顯示密碼'));if(code!=='zh-Hant')assert.notEqual(t('顯示密碼'),'顯示密碼');
 }
 setLocale('zh-Hant');
});
