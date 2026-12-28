import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SPONSOR_DISPLAY_CHOICES,DEFAULT_SPONSOR_DISPLAY,normalizeSponsorDisplay,shouldLoadSponsors,sponsorsInMessageNavigation,sponsorDisplayRows} from '../src/sponsor-display.mjs';
import {LANGUAGES,setLocale,t} from '../src/i18n.mjs';

test('sponsor display defaults to separate and normalizes invalid values',()=>{
 assert.deepEqual(SPONSOR_DISPLAY_CHOICES,['in_navigation','separate','off']);
 assert.equal(DEFAULT_SPONSOR_DISPLAY,'separate');
 assert.equal(normalizeSponsorDisplay('in_navigation'),'in_navigation');
 assert.equal(normalizeSponsorDisplay('separate'),'separate');
 assert.equal(normalizeSponsorDisplay('off'),'off');
 assert.equal(normalizeSponsorDisplay('unknown'),'separate');
 assert.equal(normalizeSponsorDisplay(null),'separate');
});

test('sponsor display helpers match loading and navigation rules',()=>{
 assert.equal(shouldLoadSponsors('in_navigation'),true);
 assert.equal(shouldLoadSponsors('separate'),true);
 assert.equal(shouldLoadSponsors('off'),false);
 assert.equal(sponsorsInMessageNavigation('in_navigation'),true);
 assert.equal(sponsorsInMessageNavigation('separate'),false);
 assert.equal(sponsorsInMessageNavigation('off'),false);
});

test('accessibility settings contain labelled three-option sponsor display combobox with second option selected',async()=>{
 const html=await readFile(new URL('../static/index.html',import.meta.url),'utf8');
 assert.match(html,/data-settings-page="accessibility" aria-controls="settings-accessibility">無障礙設定<\/button>/);
 assert.match(html,/<section id="settings-accessibility" data-settings-section="accessibility" aria-labelledby="settings-accessibility-title" hidden>/);
 assert.match(html,/<label for="sponsorDisplayMode">贊助訊息顯示方式<\/label><select id="sponsorDisplayMode" aria-describedby="sponsorDisplayModeHint">/);
 const options=[...html.match(/<select id="sponsorDisplayMode"[^>]*>([\s\S]*?)<\/select>/)[1].matchAll(/<option value="([^"]+)"( selected)?>([^<]+)<\/option>/g)];
 assert.equal(options.length,3);
 assert.deepEqual(options.map(m=>[m[1],!!m[2]]),[['in_navigation',false],['separate',true],['off',false]]);
 // Account-level Premium setting in My Account remains intact.
 assert.match(html,/<section id="settings-account"[\s\S]*?<input type="checkbox" id="sponsoredEnabled"/);
});

test('sponsor display strings are translated in all six catalogs',()=>{
 const rows=sponsorDisplayRows.split('\n');
 assert.ok(rows.length>=7);
 for(const row of rows)assert.equal(row.split('|').filter(Boolean).length,6,row);
 const keys=rows.map(row=>row.split('|')[0]);
 for(const {code} of LANGUAGES){
  setLocale(code);
  for(const key of keys){
   assert.ok(t(key));
   if(code!=='zh-Hant')assert.notEqual(t(key),key,`${code}: ${key}`);
  }
 }
 setLocale('zh-Hant');
});
