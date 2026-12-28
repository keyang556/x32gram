import test from 'node:test';
import assert from 'node:assert/strict';
import {LANGUAGES,OFFICIAL_KEYS,chooseLocale,setLocale,getLocale,t,applyOfficialStrings} from '../src/i18n.mjs';
import {messageSummary} from '../src/message-summary.mjs';
test('Language detection and six offline catalogs cover key settings',()=>{
 assert.equal(chooseLocale(['ja-JP','zh-TW']),'zh-Hant');
 assert.equal(chooseLocale(['zh-CN']),'zh-Hans');
 assert.equal(chooseLocale(['ru-RU']),'ru');
 assert.equal(chooseLocale(['es-MX']),'es');
 assert.equal(chooseLocale(['uk-UA']),'uk');
 assert.equal(chooseLocale(['ja-JP']),'en');
 assert.equal(LANGUAGES.length,6);
 for(const {code} of LANGUAGES){setLocale(code);assert.equal(getLocale(),code);assert.ok(t('音效方案'));assert.ok(t('已選取第 {index} 則，共 {total} 則已載入',{index:1,total:4}).includes('4'));}
 setLocale('en');assert.equal(t('語言'),'Language');
 setLocale('zh-Hant');
});
test('Official locale overlay only allows exact safe simple translations and resets',()=>{
 setLocale('en');assert.ok(OFFICIAL_KEYS.includes('Reply'));
 const n=applyOfficialStrings([{key:'Reply',value:'Respond'},{key:'Edit',value:'<script>'},{key:'Unknown',value:'no'}],'en');
 assert.equal(n,1);assert.equal(t('回覆'),'Respond');assert.notEqual(t('編輯'),'<script>');
 assert.equal(applyOfficialStrings([{key:'Reply',value:'wrong locale'}],'es'),0);
 assert.equal(t('回覆'),'Respond');setLocale('en');assert.equal(t('回覆'),'Reply');
 setLocale('zh-Hans');assert.equal(t('回覆'),'回复');setLocale('zh-Hant');
});
test('Message summaries localize metadata but preserve user text, file extensions and reply order',()=>{
 const q={id:1,sender:'Alice',text:'原始訊息'};
 const m={id:2,sender:'Bob',text:'我的訊息',file:{kind:'文件',name:'a.exe',size:12},replyTo:1};
 setLocale('en');const label=messageSummary(m,{type:'group'},[q]);
 assert.match(label,/Bob, Reply to Alice, .+a\.exe, 12 B, 我的訊息, Original message: 原始訊息/);
 setLocale('zh-Hant');
});
test('new keyboard help is translated in all six catalogs',()=>{
 const keys=['聚焦聊天室清單時，按聊天室名稱的首字母可跳轉；重複按同一字母可循環瀏覽符合的已載入聊天室。','訊息操作及聊天室選單：上／下鍵循環瀏覽選項，Home／End 移至首尾，Enter 或空白鍵啟用，Esc 關閉。'];
 for(const {code} of LANGUAGES){setLocale(code);for(const key of keys){assert.ok(t(key));if(code!=='zh-Hant')assert.notEqual(t(key),key)}}
 setLocale('zh-Hant');
});
