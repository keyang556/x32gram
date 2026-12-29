import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceShortcut,stopAndSendVoice} from '../src/voice-shortcuts.mjs';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';
const key=(key,patch={})=>({key,ctrlKey:true,...patch});
const command=(k,phase,patch={},state={})=>voiceShortcut(key(k,patch),{inside:true,phase,canStart:true,...state});
test('Unigram Ctrl+R recording, stop-and-send, preview send; Ctrl+D only cancels an existing draft',()=>{
 assert.equal(command('r','idle'),'start');
 assert.equal(command('R','recording'),'stopAndSend');
 assert.equal(command('r','ready'),'send');
 for(const phase of ['requesting','recording','processing','ready']) assert.equal(command('d',phase),'cancel');
 assert.equal(command('d','idle'),null);
 assert.equal(command('r','idle',{}, {canStart:false}),'unavailable');
});
test('Shortcuts are guarded against repeats, IME, modifiers, modal and other panes; active conversion or upload cannot duplicate send',()=>{
 for(const phase of ['requesting','processing'])assert.equal(command('r',phase),'block');
 for(const phase of ['idle','recording','ready'])assert.equal(command('r',phase,{repeat:true}),'block');
 assert.equal(command('d','recording',{repeat:true}),'block');
 for(const k of ['r','d'])assert.equal(command(k,'ready',{}, {sending:true}),'block');
 for(const patch of [{defaultPrevented:true},{isComposing:true},{keyCode:229},{ctrlKey:false},{altKey:true},{shiftKey:true},{metaKey:true},{getModifierState:k=>k==='AltGraph'}])assert.equal(command('r','recording',patch),null);
 assert.equal(command('r','recording',{}, {inside:false}),null);
 assert.equal(command('d','recording',{}, {inModal:true}),null);
});
test('Async stop-and-send only sends exactly the current prepared recording once',async()=>{
 let owner={},phase='recording',prepared={blob:{}},resolve,sendCount=0;
 const recorder={stop(){phase='processing';return new Promise(r=>resolve=r)},getPhase:()=>phase,getPrepared:()=>prepared};
 const captured=owner;
 const send=()=>{sendCount++;return true};
 const task=stopAndSendVoice(recorder,captured,x=>x===owner,send);
 phase='ready';resolve(prepared);
 assert.equal(await task,true);assert.equal(sendCount,1);
 const stale=stopAndSendVoice(recorder,captured,x=>x===owner,send);
 owner={};phase='ready';resolve(prepared);
 assert.equal(await stale,false);assert.equal(sendCount,1);
 const canceled=stopAndSendVoice(recorder,owner,x=>x===owner,send);
 phase='idle';resolve(null);
 assert.equal(await canceled,false);assert.equal(sendCount,1);
 const replaced=stopAndSendVoice(recorder,owner,x=>x===owner,send);
 const old=prepared;prepared={blob:{}};phase='ready';resolve(old);
 assert.equal(await replaced,false);assert.equal(sendCount,1);
});
test('Voice shortcut help and unavailable text are translated into all app languages',()=>{
 for(const {code} of LANGUAGES){setLocale(code);for(const k of ['Ctrl+R 開始錄音，再按一次傳送；Ctrl+D 取消錄音。也可使用按鈕停止後試聽。瀏覽器可能攔截快捷鍵。','Ctrl+R 開始錄音，再按一次直接傳送；Ctrl+D 取消。也可停止後試聽，再按傳送。每則最長 10 分鐘。離線示範不會上傳。','目前無法開始錄音，請檢查輸入框與錄音按鈕。'])if(code!=='zh-Hant')assert.notEqual(t(k),k);}
 setLocale('zh-Hant');
});

test('Ctrl+P is reserved only for an existing supported recording; paused Ctrl+R sends explicitly',()=>{
 assert.equal(command('p','idle',{}, {canPause:true}),null);
 assert.equal(command('p','recording'),null);
 assert.equal(command('p','recording',{}, {canPause:true}),'togglePause');
 assert.equal(command('p','paused',{}, {canPause:true}),'togglePause');
 assert.equal(command('p','paused',{repeat:true}, {canPause:true}),'block');
 assert.equal(command('p','recording',{}, {canPause:true,inModal:true}),null);
 assert.equal(command('r','paused'),'stopAndSend');
 assert.equal(command('d','paused'),'cancel');
 assert.equal(command(' ', 'paused',{ctrlKey:false}, {canPause:true}),null);
});
