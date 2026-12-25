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
