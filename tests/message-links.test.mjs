import test from 'node:test';
import assert from 'node:assert/strict';
import {isTelegramLink} from '../src/message-links.mjs';
import {messageLinks} from '../src/message-links.mjs';
test('Telegram URL entities preserve UTF-16 offsets and expose safe destination',()=>{
 const text='😀 example.com click';
 assert.deepEqual(messageLinks(text,[{className:'MessageEntityUrl',offset:3,length:11},{className:'MessageEntityTextUrl',offset:15,length:5,url:'https://telegram.org/'},{className:'MessageEntityTextUrl',offset:15,length:5,url:'javascript:alert(1)'},{className:'MessageEntityTextUrl',offset:15,length:5,url:'https://user:pass@example.com/'}]),[
  {label:'example.com',url:'https://example.com/',host:'example.com'},{label:'click',url:'https://telegram.org/',host:'telegram.org'}]);
});
import {reviewMessageLink} from '../src/message-links.mjs';
test('external link review never claims safety and distinguishes mismatched domain, HTTP and IDN',()=>{
 const a=reviewMessageLink({label:'https://telegram.org/',url:'http://example.invalid/path'});
 assert.equal(a.host,'example.invalid');
 assert.deepEqual(a.warnings,['顯示的網域與實際目的地不同。','此網址使用未加密的 HTTP。']);
 const idn=reviewMessageLink({label:'click\u202e',url:'https://例子.example/'});
 assert.match(idn.host,/xn--/);assert.match(idn.label,/U\+202E/);assert.equal(idn.warnings.length,3);
 assert.equal(reviewMessageLink({label:'bad',url:'https://evil.invalid@telegram.org/'}),null);
 assert.equal(reviewMessageLink({label:'bad',url:'javascript:alert(1)'}),null);
 assert.deepEqual(reviewMessageLink({label:'example.com',url:'https://example.com/'}).warnings,[]);
 assert.deepEqual(reviewMessageLink({label:'https://example.com/old',url:'https://example.com/new'}).warnings,['連結文字與實際網址不同，請確認目的地。']);
});
test('only Telegram hosts skip the confirmation for sponsored links',()=>{
 for(const url of ['https://t.me/durov','https://core.telegram.org/api','https://telegra.ph/x','https://te.legra.ph/x','https://FRAGMENT.com/'])assert.equal(isTelegramLink(url),true,url);
 for(const url of ['https://example.org/','https://at.me/','https://t.me.example.org/','https://example.org/t.me','https://telegram.org.evil.test/'])assert.equal(isTelegramLink(url),false,url);
});
