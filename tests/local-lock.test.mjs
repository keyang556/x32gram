import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {lockRecord,idleLockDue,makeLockRecord,verifyLock} from '../src/local-lock.mjs';
test('local lock stores only salted hash, validates timeouts and verifies passcode',async()=>{
 assert.equal(lockRecord('invalid'),null);assert.equal(idleLockDue(0,0,100000000),false);
 assert.equal(idleLockDue(1,1000,60999),false);assert.equal(idleLockDue(1,1000,61000),true);
 const r=await makeLockRecord(webcrypto,'six-char',15);
 assert.deepEqual(lockRecord(JSON.stringify(r)),r);assert.ok(!JSON.stringify(r).includes('six-char'));assert.equal(lockRecord({...r,minutes:2}),null);
 assert.equal(await verifyLock(webcrypto,r,'wrong!'),false);assert.equal(await verifyLock(webcrypto,r,'six-char'),true);
 assert.notEqual((await makeLockRecord(webcrypto,'six-char')).salt,r.salt);
 await assert.rejects(makeLockRecord(webcrypto,'short'));
});
