import test from 'node:test';
import assert from 'node:assert/strict';
import {countryOptions} from '../src/phone.mjs';
import {setLocale,t,OFFICIAL_KEYS,applyOfficialStrings} from '../src/i18n.mjs';

test('All six supported languages label Country and preserve short Hong Kong and Macau names',()=>{
 const cases=[
  ['en','Country','Hong Kong','Macau'],
  ['zh-Hant','國家','香港','澳門'],
  ['zh-Hans','国家','香港','澳门'],
  ['es','País','Hong Kong','Macao'],
  ['ru','Страна','Гонконг','Макао'],
  ['uk','Країна','Гонконг','Макао']
 ];
 for(const [locale,label,hk,mo] of cases){
  setLocale(locale);
  assert.equal(t('國家'),label);
  assert.equal(t('國家／地區與國碼（必填）'),label);
  const options=countryOptions(locale);
  assert.deepEqual(options.find(x=>x.code==='HK'),{code:'HK',name:hk,callingCode:'852'});
  assert.deepEqual(options.find(x=>x.code==='MO'),{code:'MO',name:mo,callingCode:'853'});
  assert.equal(options.find(x=>x.code==='TW').callingCode,'886');
 }
 assert.equal(countryOptions('zh-TW').find(x=>x.code==='MO').name,'澳門');
 assert.equal(countryOptions('zh-CN').find(x=>x.code==='MO').name,'澳门');
 setLocale('zh-Hant');
});
test('Traditional Chinese terminology is consistent and leaves supplied content untouched',()=>{
 setLocale('zh-Hant');
 assert.equal(t('聊天列表'),'聊天室清單');
 assert.equal(t('回到聊天列表'),'回到聊天室清單');
 assert.equal(t('已載入聊天列表'),'已載入聊天室清單');
 assert.equal(t('文件'),'檔案');
 assert.equal(t('相片'),'照片');
 assert.equal(t('回覆 {sender}：{text}',{sender:'聊天列表',text:'國家／地區'}),'回覆 聊天列表：國家／地區');
 assert.ok(!OFFICIAL_KEYS.includes('Message'));
 assert.equal(applyOfficialStrings([{key:'Message',value:'新訊息'}],'zh-Hant'),0);
 assert.equal(t('訊息'),'訊息');
 assert.equal(applyOfficialStrings([{key:'Chat.Input.Attach.Document',value:'檔案'}],'zh-Hant'),1);
 assert.equal(t('文件'),'檔案');
 setLocale('zh-Hant');
});
