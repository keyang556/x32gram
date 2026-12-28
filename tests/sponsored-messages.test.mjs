import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {videoRows} from '../src/video-player.mjs';
import {sponsorRows} from '../src/sponsor-ui.mjs';
import {createSponsoredMessages,pictureSize,sponsorVideo,SPONSOR_CACHE_MS} from '../src/sponsored-messages.mjs';
const fixture=(answer=()=>({messages:[{randomId:Buffer.from([1])}]}))=>{
 const sent=[],clock={now:0};
 const client={invoke:async r=>{assert.ok(r.getBytes().length);sent.push(r);return answer(r);}};
 const api=createSponsoredMessages({client,Api,peer:id=>new Api.InputPeerChannel({channelId:BigInt(id),accessHash:1n}),now:()=>clock.now});
 return {api,sent,clock,names:()=>sent.map(r=>r.className)};
};
test('sponsored messages are kept for five minutes per chat',async()=>{
 const f=fixture(),first=await f.api.sponsors('5');
 f.clock.now=SPONSOR_CACHE_MS-1;assert.equal(await f.api.sponsors('5'),first);assert.equal(f.sent.length,1);
 await f.api.sponsors('6');assert.equal(f.sent.length,2);
 f.clock.now=SPONSOR_CACHE_MS;assert.notEqual(await f.api.sponsors('5'),first);assert.equal(f.sent.length,3);
});
test('a failed request is not kept, and clearing drops an answer on its way',async()=>{
 let fail=true;const f=fixture(()=>{if(fail)throw Error('offline');return {messages:[]};});
 await assert.rejects(f.api.sponsors('5'),/offline/);fail=false;assert.deepEqual(await f.api.sponsors('5'),[]);
 f.api.clear();const early=f.api.sponsors('5');f.api.clear();await early;await f.api.sponsors('5');assert.equal(f.sent.length,4);
});
test('a view is reported once per ad, again only after a failure',async()=>{
 let fail=true;const f=fixture(()=>{if(fail)throw Error('offline');return true;}),ad={randomId:Buffer.from([1])};
 await assert.rejects(f.api.viewSponsor(ad),/offline/);fail=false;
 await f.api.viewSponsor(ad);await f.api.viewSponsor(ad);await f.api.clickSponsor(ad);
 assert.deepEqual(f.names(),['messages.ViewSponsoredMessage','messages.ViewSponsoredMessage','messages.ClickSponsoredMessage']);
});
test('reporting asks for a reason, sends it, and hiding clears the kept ads',async()=>{
 const option=Buffer.from([7]),{channels}=Api;
 const answers=[new channels.SponsoredMessageReportResultChooseOption({title:'Why?',options:[new Api.SponsoredMessageReportOption({text:'Spam',option})]}),new channels.SponsoredMessageReportResultReported(),new channels.SponsoredMessageReportResultAdsHidden(),{className:'Other'}];
 const f=fixture(r=>r.className==='messages.ReportSponsoredMessage'?answers.shift():{messages:[]}),ad={randomId:Buffer.from([1])};
 await f.api.sponsors('5');
 assert.deepEqual(await f.api.reportSponsor(ad),{title:'Why?',options:[{text:'Spam',option}]});
 assert.deepEqual(await f.api.reportSponsor(ad,option),{done:'reported'});
 assert.deepEqual(f.sent.slice(1).map(r=>[...r.option]),[[],[7]]);
 await f.api.sponsors('5');assert.equal(f.sent.length,3);
 assert.deepEqual(await f.api.reportSponsor(ad,option),{done:'hidden'});await f.api.sponsors('5');assert.equal(f.sent.length,5);
 await assert.rejects(f.api.reportSponsor(ad),/UNCONFIRMED/);
});
test('a bounded still picture is chosen, never a video',()=>{
 const size=(type,w,className='PhotoSize')=>({type,w,className});
 assert.equal(pictureSize([size('y',1280),size('m',320),size('x',800,'PhotoSizeProgressive'),size('u',640,'VideoSize')],800),'x');
 assert.equal(pictureSize([size('y',1280)],800),'y');assert.equal(pictureSize([size('i',40,'PhotoStrippedSize')],800),undefined);assert.equal(pictureSize(undefined,800),undefined);
});
test('only the chosen picture size is downloaded, for photos and video previews',async()=>{
 const asked=[],client={downloadMedia:async(source,options)=>{asked.push([source.id,options.thumb]);return new Uint8Array([1,2]);}},sizes=[{type:'m',w:320,className:'PhotoSize'}];
 const api=createSponsoredMessages({client,Api,peer:()=>null});
 assert.equal((await api.sponsorPicture({id:1,sizes},160)).size,2);
 await api.sponsorPicture({photo:{id:2,sizes}},800);await api.sponsorPicture({document:{id:3,thumbs:sizes}},800);
 assert.equal(await api.sponsorPicture({document:{id:4}},800),null);
 assert.deepEqual(asked,[[1,'m'],[2,'m'],[3,'m']]);
});
test('sponsored videos: size, sound and click flags',async()=>{
 const ad=(size,attributes=[{className:'DocumentAttributeVideo'}],mimeType='video/mp4')=>({randomId:Buffer.from([1]),media:{document:{size:BigInt(size),attributes,mimeType}}});
 assert.deepEqual(sponsorVideo(ad(9)),{size:9,type:'video/mp4',sound:true});assert.deepEqual(sponsorVideo(ad(9,[{className:'DocumentAttributeVideo',nosound:true}])),{size:9,type:'video/mp4',sound:false});
 assert.deepEqual(sponsorVideo(ad(9,[{className:'DocumentAttributeVideo'},{className:'DocumentAttributeAnimated'}])),{size:9,type:'video/mp4',sound:false});
 for(const other of [ad(0),ad(9,[]),ad(9,undefined,'text/html'),{media:{photo:{}}},{}])assert.equal(sponsorVideo(other),null);
 const f=fixture(()=>true);await f.api.clickSponsor(ad(9));await f.api.clickSponsor(ad(9),{media:true});await f.api.clickSponsor(ad(9),{fullscreen:true});
 assert.deepEqual(f.sent.map(r=>[!!r.media,!!r.fullscreen]),[[false,false],[true,false],[false,true]]);
});
test('sponsored message texts have all six languages',()=>{
 for(const row of [...sponsorRows.split('\n'),...videoRows.split('\n')])assert.equal(row.split('|').filter(Boolean).length,6,row);
});
test('disabling sponsored loading skips channel and video API requests',async()=>{
 const sent=[],client={invoke:async r=>{sent.push(r);throw Error('should not be called');}};
 const api=createSponsoredMessages({client,Api,peer:()=>null,shouldLoad:()=>false});
 assert.deepEqual(await api.sponsors('5'),[]);
 assert.deepEqual(await api.videoSponsors('5',10),{messages:[],startDelay:0,betweenDelay:0});
 assert.equal(sent.length,0);
});
