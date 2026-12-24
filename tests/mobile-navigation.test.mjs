import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveLayout,canDownload,canJumpToOriginal,createLongPress} from '../src/mobile-navigation.mjs';
test('Layout selection responds to screen size while allowing manual override',()=>{
 assert.equal(resolveLayout('auto',true),'mobile');assert.equal(resolveLayout('auto',false),'desktop');
 assert.equal(resolveLayout('desktop',true),'desktop');assert.equal(resolveLayout('mobile',false),'mobile');
});
test('Only eligible file and loaded quote controls are exposed',()=>{
 assert.equal(canDownload({file:{name:'a.txt',size:1}}),true);assert.equal(canDownload({file:{name:'a.txt',size:28*1024*1024}}),false);
 assert.equal(canDownload({file:{name:'a.txt'},restricted:true}),false);assert.equal(canDownload({text:'a'}),false);
 assert.equal(canJumpToOriginal({replyTo:3},[{id:3}]),true);assert.equal(canJumpToOriginal({replyTo:3},[{id:5}]),false);
});
test('Long-press opens once, scroll cancels, accessible activation stays available',()=>{
 let time=1000,timer=null,actions=0;
 const p=createLongPress(()=>actions++,{now:()=>time,setTimer:cb=>{timer=cb;return 1},clearTimer:()=>{timer=null}});
 const e={pointerType:'touch',pointerId:1,isPrimary:true,clientX:5,clientY:6};
 p.down(e);assert.ok(timer);time+=550;timer();assert.equal(actions,1);
 p.up(e);p.click({detail:1,preventDefault(){}});assert.equal(actions,1);
 time+=1000;p.down(e);p.move({...e,clientY:100});assert.equal(timer,null);p.click({detail:1});assert.equal(actions,1);
 time+=1000;p.down(e);p.up(e);assert.equal(timer,null);p.click({detail:1});assert.equal(actions,2);
 p.click({detail:0});assert.equal(actions,3);
});
