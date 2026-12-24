import test from 'node:test';
import assert from 'node:assert/strict';
import {searchRequest,searchPage,searchTelegramChat,SEARCH_PAGE_SIZE} from '../src/chat-search.mjs';
import {chatSearchRows} from '../src/chat-search-i18n.mjs';
import {demoAdapter} from '../src/demo.js';
import {setLocale,t,LANGUAGES} from '../src/i18n.mjs';

test('Scoped Telegram search uses trimmed query and bounded offset, rejecting wrong peers and malformed rows',async()=>{
 let args;const messages=Array.from({length:30},(_,i)=>({id:100-i,peerId:'a',className:'Message',message:'Hello'}));
 messages[1].peerId='b';messages[2].className='MessageEmpty';messages[3].id=101;messages[4].id=messages[5].id;
 const client={getMessages:async(...input)=>{args=input;return messages}};
 const result=await searchTelegramChat({client,inputPeer:{p:'a'},id:'a',peerId:p=>p,normalize:m=>({id:m.id,text:m.message}),query:' Hello ',before:101});
 assert.deepEqual(args,[{p:'a'},{search:'Hello',offsetId:101,limit:SEARCH_PAGE_SIZE}]);
 assert.equal(result.matches.length,26);assert.equal(result.next,71);
 assert.ok(result.matches.every(m=>m.id<101&&!['99','98','97'].includes(String(m.id))));
 assert.equal(searchPage([{id:1},{id:2}],{before:2}).next,0);
 assert.throws(()=>searchRequest('   '));assert.throws(()=>searchRequest('x'.repeat(257)));assert.throws(()=>searchRequest('x',-1));assert.throws(()=>searchRequest('x',2147483647));
});

test('Demo search finds unloaded history, paginates, limits to selected chat, preserves exact jump',async()=>{
 const a=demoAdapter();
 const first=await a.searchMessages('1','測試');
 assert.equal(first.matches.length,30);assert.ok(first.next);
 const second=await a.searchMessages('1','測試',first.next);
 assert.ok(second.matches.length);assert.ok(second.matches.every(m=>m.id<first.next));assert.equal(second.next,0);
 assert.ok(!first.matches.some(m=>second.matches.some(n=>n.id===m.id)));
 const fifth=await a.searchMessages('1','第 5 則');assert.equal(fifth.matches[0].id,5);
 assert.ok(!(await a.messages('1')).some(m=>m.id===5));
 assert.deepEqual((await a.replyContext('1',5)).map(m=>m.id),[1,2,3,4,5]);
 assert.deepEqual(await a.searchMessages('3','測試'),{matches:[],next:0});
 assert.deepEqual(await a.searchMessages('1','missing'),{matches:[],next:0});
 assert.equal((await a.searchMessages('1','report.txt')).matches[0].file.name,'report.txt');
});

test('Every search label and message has all six local languages',()=>{
 for(const {code} of LANGUAGES){setLocale(code);for(const row of chatSearchRows.split('\n')){
  const key=row.split('|')[0],translated=t(key,{count:30});
  assert.ok(translated);if(code!=='zh-Hant')assert.notEqual(translated,key);
  if(key.includes('{count}'))assert.match(translated,/30/);
 }}
 setLocale('zh-Hant');
});
