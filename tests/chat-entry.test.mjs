import test from 'node:test';
import assert from 'node:assert/strict';
import {unreadSnapshot,unreadBoundary,normalizeChatEntry} from '../src/chat-entry.mjs';
const rows=[{id:8,out:false},{id:9,out:true},{id:10,out:false},{id:12,out:false}];
test('unread boundary uses pre-read count and server watermark; ignores own messages',()=>{
 const snap=unreadSnapshot({unread:2,readInboxMaxId:8});
 assert.deepEqual(unreadBoundary(rows,snap),{id:10,partial:false});
 assert.deepEqual(unreadBoundary(rows,unreadSnapshot({unread:2})),{id:10,partial:false});
 assert.equal(unreadSnapshot({unread:0,unreadMark:true}),null);
 assert.equal(unreadSnapshot({unread:3,isSelf:true}),null);
});
test('partial history is accurately labeled; unsupported preferences reset',()=>{
 assert.deepEqual(unreadBoundary(rows.slice(2),{count:9,watermark:1}),{id:10,partial:true});
 assert.equal(unreadBoundary([{id:9,out:true}],{count:1,watermark:8}),null);
 for(const v of ['last','composer','unread'])assert.equal(normalizeChatEntry(v),v);
 assert.equal(normalizeChatEntry('unknown'),'unread');
});
