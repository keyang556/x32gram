import test from 'node:test';
import assert from 'node:assert/strict';
import {messageLinks} from '../src/message-links.mjs';
test('Telegram URL entities preserve UTF-16 offsets and expose safe destination',()=>{
 const text='😀 example.com click';
 assert.deepEqual(messageLinks(text,[{className:'MessageEntityUrl',offset:3,length:11},{className:'MessageEntityTextUrl',offset:15,length:5,url:'https://telegram.org/'},{className:'MessageEntityTextUrl',offset:15,length:5,url:'javascript:alert(1)'},{className:'MessageEntityTextUrl',offset:15,length:5,url:'https://user:pass@example.com/'}]),[
  {label:'example.com',url:'https://example.com/',host:'example.com'},{label:'click',url:'https://telegram.org/',host:'telegram.org'}]);
});
