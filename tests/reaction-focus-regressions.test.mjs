import test from 'node:test';
import assert from 'node:assert/strict';
import {createReactionUI} from '../src/reaction-ui.mjs';

// Minimal native DOM behavior needed by the controller. In particular,
// removing or disabling a focused button resets activeElement to body, as
// Chromium does. Control network replies independently of user navigation.
function fixture(){
 const doc={activeElement:null,createElement:tag=>new Element(tag),querySelector:s=>s==='dialog[open]'&&dialog.open?dialog:null};
 class Element extends EventTarget{
  constructor(tag,id=''){super();this.tag=tag;this.id=id;this.dataset={};this.children=[];this.parent=null;this._disabled=false;this._hidden=false;}
  get isConnected(){return this===doc.body||!!this.parent?.isConnected;}
  get disabled(){return this._disabled;}
  set disabled(v){this._disabled=v;if(v&&doc.activeElement===this)doc.activeElement=doc.body;}
  get hidden(){return this._hidden;}
  set hidden(v){this._hidden=v;if(v&&this.contains(doc.activeElement))doc.activeElement=doc.body;}
  get lastElementChild(){return this.children.at(-1)||null;}
  append(...els){for(const el of els){el.parent=this;this.children.push(el);}}
  replaceChildren(...els){if(this!==doc.activeElement&&this.contains(doc.activeElement))doc.activeElement=doc.body;for(const el of this.children)el.parent=null;this.children=[];this.append(...els);}
  contains(el){return !!el&&(this===el||this.children.some(c=>c.contains(el)));}
  closest(selector){return selector==='[hidden]'&&this.hidden?this:this.parent?.closest(selector)||null;}
  querySelectorAll(selector){assert.equal(selector,'button');return this.children.flatMap(c=>[...(c.tag==='button'?[c]:[]),...c.querySelectorAll(selector)]);}
  setAttribute(){}
  focus(){if(this.isConnected&&!this.disabled&&!this.closest('[hidden]'))doc.activeElement=this;}
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatchEvent(new Event('close'));}
  click(){this.focus();if(!this.disabled)this.dispatchEvent(new Event('click'));}
 }
 doc.body=new Element('body');doc.activeElement=doc.body;
 const els={};
 const add=(parent,id,tag='div')=>{const el=new Element(tag,id);els[id]=el;parent.append(el);return el;};
 const dialog=add(doc.body,'reactionDialog','dialog'),opener=add(doc.body,'opener','button');
 for(const id of ['reactionTitle','reactionMessage','reactionNotice','reactionStatus','reactionChoices'])add(dialog,id);
 for(const id of ['reactionRefresh','reactionClose','reactionViewList'])add(dialog,id,'button');
 const list=add(dialog,'reactionList');
 for(const id of ['reactionReactorsTitle','reactionListStatus','reactionReactors'])add(list,id);
 add(list,'reactionMore','button');list.hidden=true;els.reactionMore.hidden=true;
 const oldDocument=globalThis.document;globalThis.document=doc;
 const symbol=emoji=>({kind:'emoji',emoji,key:'e:'+emoji});
 const available=['👍','❤️','🔥'].map(symbol);
 const model={selectionKnown:true,canSeeList:true,tags:false,results:[{...available[0],count:2,order:null}]};
 function details(){return {mid:42,reactions:model,available,canMutate:true,canList:true,limit:3,uniqueLimit:10};}
 const waits=[];
 const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});waits.push({resolve,reject});return promise;};
 let nextDetails=null;
 const message={id:42};
 let changed=0;
 const adapter={getReactionDetails:()=>nextDetails??Promise.resolve(details()),listReactors:()=>defer(),
  changeReaction:async()=>({mid:42,reactions:model})};
 const ui=createReactionUI({$:id=>els[id],t:(str,params={})=>str.replace(/\{(\w+)\}/g,(_,k)=>params[k]),getLocale:()=> 'en',
  getAdapter:()=>adapter,getChat:()=>({id:'7'}),getMessage:()=>message,getGeneration:()=>1,isBusy:()=>false,setBusy:()=>{},onChanged:()=>{changed++;},focusFallback:()=>opener.focus()});
 const button=emoji=>els.reactionChoices.querySelectorAll('button').find(b=>b.dataset.reactionKey==='e:'+emoji);
 const row=id=>({...available[0],key:'r'+id,name:'Reader '+id});
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 return {doc,els,ui,message,opener,button,waits,row,tick,model,details,adapter,
  setNextDetails:promise=>{nextDetails=promise;},changed:()=>changed,
  cleanup:()=>{ui.close();globalThis.document=oldDocument;}};
}
async function open(f){f.opener.focus();f.ui.open(f.message,f.opener,()=> 'Message');await f.tick();assert.ok(f.button('👍'));}
test('Reactor list completes while a reaction button is focused: preserve the key through DOM replacement',async t=>{
 const f=fixture();t.after(f.cleanup);await open(f);
 f.els.reactionViewList.click();
 assert.equal(f.doc.activeElement,f.els.reactionReactorsTitle);
 const previous=f.button('❤️');previous.focus();
 f.waits[0].resolve({rows:[f.row(1)],count:2,next:'next'});
 await f.tick();
 assert.notEqual(f.button('❤️'),previous);
 assert.equal(f.doc.activeElement,f.button('❤️'));
 assert.equal(f.els.reactionReactors.children.length,1);
});
test('Later page preserves user navigation away, while an explicit paging focus moves to first newly loaded row',async t=>{
 const f=fixture();t.after(f.cleanup);await open(f);
 f.els.reactionViewList.click();f.waits[0].resolve({rows:[f.row(1)],count:3,next:'next'});await f.tick();
 f.els.reactionMore.click();
 assert.equal(f.doc.activeElement,f.els.reactionReactors.lastElementChild);
 f.els.reactionClose.focus();
 f.waits[1].resolve({rows:[f.row(2)],count:3,next:'next2'});await f.tick();
 assert.equal(f.doc.activeElement,f.els.reactionClose);
 f.els.reactionMore.click();
 f.waits[2].resolve({rows:[f.row(3)],count:3,next:null});await f.tick();
 assert.equal(f.doc.activeElement,f.els.reactionReactors.lastElementChild);
 assert.ok(f.els.reactionMore.hidden);
});
test('A failed first reactor read never steals focus from a different reaction button; revoked list returns to usable control',async t=>{
 const f=fixture();t.after(f.cleanup);await open(f);
 f.els.reactionViewList.click();
 f.button('🔥').focus();
 f.waits[0].reject(Error('network'));
 await f.tick();
 assert.equal(f.doc.activeElement,f.button('🔥'));
 f.els.reactionViewList.click();f.waits[1].resolve({rows:[f.row(1)],count:1,next:null});await f.tick();
 assert.equal(f.doc.activeElement,f.els.reactionReactorsTitle);
 f.ui.notify(42,{...f.model,canSeeList:false});
 assert.equal(f.doc.activeElement,f.els.reactionRefresh);
 assert.equal(f.els.reactionReactors.children.length,0);
});
test('Server update disables a focused emoji and moves to Refresh, not to body',async t=>{
 const f=fixture();t.after(f.cleanup);await open(f);
 f.button('👍').focus();f.ui.notify(42,f.model);
 assert.equal(f.doc.activeElement,f.els.reactionRefresh);
});
test('Post-mutation refresh does not move focus back to a stale reaction if the user moved to Close',async t=>{
 const f=fixture();t.after(f.cleanup);await open(f);
 let resolve;
 f.setNextDetails(new Promise(r=>{resolve=r;}));
 f.button('👍').click();await f.tick();
 assert.equal(f.doc.activeElement,f.els.reactionStatus);
 f.els.reactionClose.focus();resolve(f.details());await f.tick();
 assert.equal(f.doc.activeElement,f.els.reactionClose);
});
test('Post-mutation refresh restores the initiating reaction key when focus stayed on the status',async t=>{
 const f=fixture();t.after(f.cleanup);await open(f);
 let resolve;
 f.setNextDetails(new Promise(r=>{resolve=r;}));
 f.button('❤️').click();await f.tick();
 assert.equal(f.doc.activeElement,f.els.reactionStatus);
 resolve(f.details());await f.tick();
 assert.equal(f.doc.activeElement,f.button('❤️'));
});
