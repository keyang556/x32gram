import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {countryOptions,defaultCountry,normalizePhone} from '../src/phone.mjs';
import {messageSummary} from '../src/message-summary.mjs';
const {readAppConfig}=createRequire(import.meta.url)('../scripts/app-config.cjs');
test('Country picker includes Taiwan and normalizes national / international numbers',()=>{
 assert.ok(countryOptions().length>200);assert.equal(countryOptions().find(x=>x.code==='TW').callingCode,'886');
 assert.equal(defaultCountry(['zh-TW']),'TW');assert.equal(defaultCountry(['ja-JP']),'JP');
 assert.equal(normalizePhone('0912 345 678','TW'),'+886912345678');
 assert.equal(normalizePhone('+886 912 345 678','US'),'+886912345678');
 assert.equal(normalizePhone('abc0912345678','TW'),null);
});
test('Build credentials are optional for independent builds and require both valid inputs',()=>{
 assert.equal(readAppConfig({}),null);assert.throws(()=>readAppConfig({REQUIRE_APP_CREDENTIALS:'true'}));
 assert.throws(()=>readAppConfig({TELEGRAM_API_ID:'123'}));assert.throws(()=>readAppConfig({TELEGRAM_API_ID:'abc',TELEGRAM_API_HASH:'0'.repeat(32)}));
 assert.deepEqual(readAppConfig({TELEGRAM_API_ID:'123',TELEGRAM_API_HASH:'0'.repeat(32)}),{apiId:123,apiHash:'0'.repeat(32)});
});
test('Message summary reads reply recipient, current message, then original; preserves extension',()=>{
 const q={id:2,sender:'甲',text:'原始訊息'};
 const m={id:3,sender:'乙',text:'附件',file:{kind:'文件',name:'test.exe',size:100},replyTo:2,date:1760000000,out:false};
 const summary=messageSummary(m,{type:'group'},[q],new Date(1760000000000));
 assert.match(summary,/^乙，回覆 甲，文件，test\.exe，100 B，附件，原始訊息：原始訊息，接收於 今天/);
 assert.ok(!summary.includes('已讀'));assert.match(messageSummary({...m,out:true,read:true},{type:'user'},[q]),/傳送於.+已讀$/);
 assert.ok(!messageSummary(m,{type:'user'},[q]).startsWith('乙'));
});

test('Replies distinguish unloaded originals and file-only originals',()=>{
 const m={id:3,sender:'乙',text:'新的內容',replyTo:2,out:false};
 assert.equal(messageSummary(m,{type:'user'},[]),'回覆先前訊息，新的內容，原始訊息：尚未載入');
 assert.equal(messageSummary(m,{type:'user'},[{id:2,out:true,file:{name:'old.pdf',kind:'文件',size:10}}]),'回覆 我，新的內容，原始訊息：文件，old.pdf，10 B');
});
