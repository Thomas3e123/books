'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=file=>fs.readFileSync(file,'utf8');
const CODE=['Truth Before Assumptions','Systems Before Blame','Standards Before Accountability','Training Before Enforcement'];
const EDITORIAL=['Truth Before Headlines','Evidence Before Opinion','Value Before Volume','Education Before Promotion','Context Before Judgment','Solutions Before Sensationalism','Integrity Before Influence','Correction Before Pride'];
const headings=html=>[...html.matchAll(/<article class="code-principle"[^>]*><h3>([^<]+)<\/h3>/g)].map(m=>m[1]);

test('each Code page lists exactly its approved principles in order',()=>{
 assert.deepEqual(headings(read('site/gravity-code.html')),CODE);
 assert.deepEqual(headings(read('site/gravity-report-editorial-code.html')),EDITORIAL);
});
test('foundational, charter and adoption dates stay distinct',()=>{
 const code=read('site/gravity-code.html'),editorial=read('site/gravity-report-editorial-code.html');
 assert.match(code,/Foundational date<\/dt><dd><time datetime="2026-05-15">/);
 assert.match(code,/Version 1\.1, <time datetime="2026-10-28">/);
 assert.doesNotMatch(code,/2026-12-30|December 30, 2026/);
 assert.match(editorial,/Foundational date<\/dt><dd><time datetime="2026-05-15">/);
 assert.match(editorial,/Adopted and last revised<\/dt><dd><time datetime="2026-12-30">/);
});
test('every site and Report footer links to both Codes once',()=>{
 let checked=0;
 const sources=fs.readdirSync('site').filter(name=>name.endsWith('.html')).map(name=>'site/'+name).concat('functions/gravity-report/index.mjs');
 for(const file of sources)for(const [footer] of read(file).matchAll(/<footer class="(?:site|report)-footer"[\s\S]*?<\/footer>/g)){
  for(const url of ['/gravity-code','/gravity-report-editorial-code'])assert.equal(footer.split('href="'+url+'"').length-1,1,file+' '+url);
  checked++;
 }
 assert(checked>=130,'checked '+checked);
});
test('homepage and contributor terms reference the Codes',()=>{
 const home=read('site/index.html').split('<footer class="site-footer"')[0];
 assert(home.includes('href="/gravity-code"')&&home.includes('href="/gravity-report-editorial-code"'));
 const terms=read('site/gravity-report-guests.html').match(/aria-labelledby="contributor-terms"[\s\S]*?<\/section>/)[0];
 assert(terms.includes('href="/gravity-report-editorial-code"'));
});
test('Ask Gravity routes principle questions without taking over access-code or tool questions',()=>{
 const src=read('site/assets/js/gravity-guide-ai.js'),ctx={window:{}};
 vm.runInNewContext(src.slice(src.indexOf('const direct='),src.indexOf('async function hash'))+';this.actions=actions;',ctx);
 const url=q=>ctx.actions(q)[0]?.url;
 for(const q of ['What is the Gravity Code?','Show me the Gravity charter',...CODE])assert.equal(url(q),'/gravity-code',q);
 for(const q of ['What is the Gravity Report editorial code?','What is your corrections policy?',...EDITORIAL])assert.equal(url(q),'/gravity-report-editorial-code',q);
 assert.equal(url('Where do employees enter their Gravity code?'),'/e');
 assert.equal(url('Open The Gravity Report'),'/gravity-report');
 assert.equal(url('I need employee training'),'/gravity-sop-foundry');
});
test('Ask Gravity server facts include both Codes and keep the charter private',()=>{
 const facts=read('functions/gravity-guide/guide-core.mjs');
 for(const name of [...CODE,...EDITORIAL])assert(facts.includes(name),name);
 assert.match(facts,/full text is not public/);
 const prompts=JSON.parse(read('site/assets/data/restaurant-ai-prompts-400.json')).length;
 assert(facts.includes(prompts+' AI Workbook prompts'),'Ask Gravity prompt count must match the published workbook');
});
