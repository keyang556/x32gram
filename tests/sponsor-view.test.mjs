import test from 'node:test';
import assert from 'node:assert/strict';
import {sponsorViewWatch} from '../src/sponsor-view.mjs';
test('a view needs both ends of the text on screen, and counts once',t=>{
 let notify;const seen=[];
 globalThis.document={createElement:()=>({})};
 globalThis.IntersectionObserver=class{constructor(callback){notify=callback}observe(){}unobserve(){}disconnect(){}};
 t.after(()=>{delete globalThis.document;delete globalThis.IntersectionObserver;});
 const watch=sponsorViewWatch(ad=>seen.push(ad)),[start,end]=watch.marks('one'),[other]=watch.marks('two');
 const at=(target,isIntersecting=true)=>({target,isIntersecting});
 notify([at(start,false),at(end,false)]);assert.deepEqual(seen,[]);
 notify([at(start),at(start,false),at(start)]);notify([at(start),at(other)]);assert.deepEqual(seen,[]);
 notify([at(end)]);assert.deepEqual(seen,['one']);
 notify([at(end),at(start)]);assert.deepEqual(seen,['one']);
});
