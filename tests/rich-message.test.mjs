import test from 'node:test';
import assert from 'node:assert/strict';
import {Api} from 'teleproto';
import {normalizeRichMessage,richMessageText,renderRichMessage,RICH_LIMITS} from '../src/rich-message.mjs';
const text=value=>new Api.TextPlain({text:value});
const build=blocks=>new Api.RichMessage({blocks});
test('real TL PageBlockHeading1–6 and legacy heading levels are preserved',()=>{
 const blocks=[...Array.from({length:6},(_,i)=>new Api['PageBlockHeading'+(i+1)]({text:text('Heading '+(i+1))})),new Api.PageBlockTitle({text:text('Title')}),new Api.PageBlockSubtitle({text:text('Subtitle')}),new Api.PageBlockHeader({text:text('Header')}),new Api.PageBlockSubheader({text:text('Subheader')})];
 const rich=normalizeRichMessage(build(blocks));
 assert.deepEqual(rich.nodes.map(n=>n.tag),['h1','h2','h3','h4','h5','h6','h1','h2','h3','h4']);
 assert.ok(richMessageText(rich).includes('Heading 6'));
});
test('malicious text, spoiler and unsupported/partial blocks cannot introduce active markup',()=>{
 const rich=normalizeRichMessage({className:'RichMessage',part:true,blocks:[
  new Api.PageBlockParagraph({text:new Api.TextConcat({texts:[text('<img src=x onerror=alert(1)>'),new Api.TextUrl({text:text('safe label'),url:'https://example.org/'}),new Api.TextUrl({text:text('bad label'),url:'javascript:alert(1)'}),new Api.TextSpoiler({text:text('secret spoiler')})]})}),
  {className:'PageBlockEmbed',url:'https://example.org/embed'}
 ]});
 assert.equal(rich.partial,true);assert.equal(rich.unsupported,true);assert.equal(rich.links.length,1);
 assert.ok(richMessageText(rich).includes('<img'));assert.ok(!richMessageText(rich).includes('secret spoiler'));
 const make=tag=>({tag,children:[],append(child){this.children.push(child)}});
 const fakeDoc={createDocumentFragment:()=>make('fragment'),createTextNode:text=>({text}),createElement:make};
 const tree=renderRichMessage(rich,fakeDoc,x=>x);
 assert.ok(JSON.stringify(tree).includes('<img src=x'));
 assert.ok(!JSON.stringify(tree).includes('"tag":"img"'));
 assert.ok(!JSON.stringify(tree).includes('javascript:'));
});
test('bounded traversal and text prevent excessive rendering',()=>{
 const raw={className:'RichMessage',blocks:Array.from({length:10000},()=>({className:'PageBlockParagraph',text:{className:'TextPlain',text:'x'.repeat(200)}}))};
 const rich=normalizeRichMessage(raw);assert.equal(rich.partial,true);
 assert.ok(richMessageText(rich).length<RICH_LIMITS.chars+1000);
 assert.ok(rich.nodes.length<RICH_LIMITS.nodes);
 let cyc={className:'PageBlockCover'};cyc.cover=cyc;
 assert.equal(normalizeRichMessage({className:'RichMessage',blocks:[cyc]}).partial,true);
});
