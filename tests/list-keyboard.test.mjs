import test from 'node:test';
import assert from 'node:assert/strict';
import {listNavigationKey,listTarget} from '../src/list-keyboard.mjs';
test('list navigation is bounded and does not capture typing, modifiers or IME',()=>{
 assert.equal(listTarget('ArrowDown',-1,3),0);assert.equal(listTarget('ArrowUp',-1,3),2);
 assert.equal(listTarget('ArrowUp',0,3),0);assert.equal(listTarget('ArrowDown',2,3),2);
 assert.equal(listTarget('Home',2,3),0);assert.equal(listTarget('End',0,3),2);
 assert.equal(listTarget('ArrowDown',-1,0),-1);
 for(const extra of [{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true},{isComposing:true},{keyCode:229},{defaultPrevented:true}])assert.equal(listNavigationKey({key:'ArrowDown',...extra}),null);
 assert.equal(listNavigationKey({key:'Enter'}),null);
 assert.equal(listNavigationKey({key:'ArrowUp'}),'ArrowUp');
});
import {matchCountries,countryOptions} from '../src/phone.mjs';
test('country search handles names, ISO codes and calling codes without changing selected country',()=>{
 const rows=countryOptions('en');
 assert.equal(matchCountries(rows,'Hong Kong')[0].code,'HK');
 assert.equal(matchCountries(rows,'+853')[0].code,'MO');
 assert.equal(matchCountries(rows,'TW')[0].code,'TW');
 assert.equal(matchCountries(rows,'+99999').length,0);
});

import {chatLetterKey,nextChatByLetter,actionNavigationTarget,installActionNavigation} from '../src/list-keyboard.mjs';
test('chat first-letter navigation cycles in visible order using names, not badges',()=>{
 const names=['Alice','Bob','Álvaro','💬 amber','測試','Борис','Zoe'];
 assert.equal(nextChatByLetter('a',0,names),2);
 assert.equal(nextChatByLetter('A',2,names),3);
 assert.equal(nextChatByLetter('a',3,names),0);
 assert.equal(nextChatByLetter('b',3,names),1);
 assert.equal(nextChatByLetter('б',0,names),5);
 assert.equal(nextChatByLetter('測',0,names),4);
 assert.equal(nextChatByLetter('Q',0,names),-1);
 assert.equal(nextChatByLetter('a',0,[]),-1);
 assert.equal(nextChatByLetter('a',0,['Alice']),0);
 assert.equal(nextChatByLetter('b',0,['Alice, blocked']),-1);
 assert.equal(nextChatByLetter('й',0,['Иван','Йосиф']),1);
 assert.equal(nextChatByLetter('и',0,['Иван','Йосиф']),0);
});
test('letter keys do not steal modifier shortcuts, composition or unrelated keys',()=>{
 for(const extra of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{keyCode:229},{defaultPrevented:true},{getModifierState:()=>true}])assert.equal(chatLetterKey({key:'a',...extra}),null);
 for(const key of ['ArrowUp','1',' ','Dead','Process','Enter','Escape'])assert.equal(chatLetterKey({key}),null);
 assert.equal(chatLetterKey({key:'A',shiftKey:true}),'A');
 assert.equal(chatLetterKey({key:'Б'}),'Б');
});
test('action navigation wraps and bounds, does not activate or intercept non-buttons',()=>{
 assert.equal(actionNavigationTarget('ArrowDown',2,3),0);
 assert.equal(actionNavigationTarget('ArrowUp',0,3),2);
 assert.equal(actionNavigationTarget('Home',2,3),0);
 assert.equal(actionNavigationTarget('End',0,3),2);
 assert.equal(actionNavigationTarget('Enter',0,3),-1);
 assert.equal(actionNavigationTarget('ArrowDown',-1,3),-1);
 assert.equal(actionNavigationTarget('ArrowDown',0,0),-1);
});
test('dialog handler skips unavailable buttons, preserves default activation and only acts while open',()=>{
 const visited=[];
 const make=(name,patch={})=>({matches:()=>false,getAttribute:()=>null,tabIndex:0,closest:()=>null,getClientRects:()=>[{}],focus:()=>visited.push(name),...patch});
 const a=make('reply'),disabled=make('disabled',{matches:()=>true}),hidden=make('hidden',{getClientRects:()=>[]}),ariaDisabled=make('aria-disabled',{getAttribute:()=> 'true'}),inert=make('inert',{closest:()=>({})}),b=make('copy'),close=make('close');
 let listener; const dialog={open:true,querySelectorAll:()=>[a,disabled,hidden,ariaDisabled,inert,b,close],addEventListener:(_,fn)=>listener=fn};
 installActionNavigation(dialog);
 const key=(target,key,extra={})=>{let prevented=false;listener({target,key,preventDefault:()=>prevented=true,...extra});return prevented;};
 assert.equal(key(a,'ArrowDown'),true);assert.equal(visited.at(-1),'copy');
 assert.equal(key(b,'ArrowDown'),true);assert.equal(visited.at(-1),'close');
 assert.equal(key(close,'ArrowDown'),true);assert.equal(visited.at(-1),'reply');
 assert.equal(key(a,'ArrowUp'),true);assert.equal(visited.at(-1),'close');
 assert.equal(key(close,'Home'),true);assert.equal(visited.at(-1),'reply');
 assert.equal(key(a,'End'),true);assert.equal(visited.at(-1),'close');
 for(const k of ['Enter',' ','Escape','Tab'])assert.equal(key(b,k),false);
 assert.equal(key(a,'ArrowDown',{isComposing:true}),false);
 assert.equal(key({},'ArrowDown'),false);
 dialog.open=false;assert.equal(key(a,'ArrowDown'),false);
});
