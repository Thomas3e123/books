import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {getReportCatalog,getReportAnnouncement} from '../functions/gravity-report/index.mjs';
import {buildReportReference} from '../functions/gravity-guide/report-context.mjs';
import run from '../functions/gravity-guide/guide-core.mjs';

const RealDate=Date;
async function at(iso,fn){
 globalThis.Date=class extends RealDate{
  constructor(...args){super(...(args.length?args:[iso]));}
  static now(){return new RealDate(iso).valueOf();}
 };
 try{return await fn();}finally{globalThis.Date=RealDate;}
}
const first='2026-12-30T16:00:00Z';
test('All released articles, including guest voices, have exact searchable source, article and Field Sheet links',async()=>{
 await at(first,()=>{
  const catalog=getReportCatalog();
  assert.equal(catalog.articles.length,49);
  const live=catalog.articles.filter(a=>a.released);
  assert.equal(live.length,31);
  assert.equal(catalog.articles.length-live.length,18);
  for(const a of [...live,getReportAnnouncement()]){
   const ref=buildReportReference('Find the Gravity Report article '+a.title);
   assert(ref.facts.includes(a.title),a.title);
   assert(ref.facts.includes(a.search_text.slice(0,Math.min(250,a.search_text.length))),a.title);
   assert.equal(ref.links(a.title)[0].url,'/gravity-report/'+a.slug,a.title);
   const sheet=buildReportReference('Field Sheet for '+a.title);
   assert.equal(sheet.links(a.title)[0].url,a.field_sheet_url,a.title);
  }
  const count=buildReportReference('How many Gravity Report articles are published?');
  assert.match(count.facts,/31 numbered articles published; 18 scheduled; 31 released numbered articles have free Field Sheets/);
  assert(!count.facts.includes('Relevant RELEASED article evidence'));
  assert.deepEqual(count.links('31'),[{label:'Browse The Gravity Report',url:'/gravity-report'}]);
  const food=buildReportReference('What should I do about food waste?');
  assert.match(food.facts,/How Do I Stop Restaurant Food Waste/);
  assert.equal(food.links('Read How Do I Stop Restaurant Food Waste?')[0].url,'/gravity-report/how-do-i-stop-restaurant-food-waste');
  const retention=buildReportReference('Find the article about employee retention');
  assert.equal(retention.links('Read this')[0].url,'/gravity-report/why-cant-i-keep-good-restaurant-employees');
  assert.equal(buildReportReference('Open Shift Lab').facts,'');
  assert.equal(buildReportReference('Gravity Report food waste','','','source').facts,'');
 });
});
test('All 18 scheduled issues remain private until their exact Central release, then gain automatic links and evidence',async()=>{
 const upcoming=getReportCatalog('2027-03-03T09:00').articles.filter(a=>a.release_date>'2026-12-30');
 assert.equal(upcoming.length,18);
 for(const a of upcoming){
  for(const [moment,released] of [[a.release_date+'T14:59:59Z',false],[a.release_date+'T15:00:00Z',true]]){
   await at(moment,()=>{
    const ref=buildReportReference('Gravity Report issue '+a.issue);
    assert(ref.facts.includes(a.title),a.title);
    const links=ref.links(a.title);
    if(!released){
     assert(!ref.facts.includes(a.search_text.slice(0,400)),'Premature evidence: '+a.title);
     assert(!ref.facts.includes('/gravity-report/'+a.slug),'Premature link: '+a.title);
     assert.equal(links[0].url,'/gravity-report');
    }else{
     assert(ref.facts.includes(a.search_text.slice(0,400)));
     assert.equal(links[0].url,'/gravity-report/'+a.slug);
     assert.equal(buildReportReference('Field Sheet for Gravity Report issue '+a.issue).links(a.title)[0].url,a.field_sheet_url);
    }
   });
  }
 }
 await at(first,()=>{
  const ref=buildReportReference('Find the article about raises');
  assert.match(ref.facts,/Requested issue 42 is scheduled/);
  assert.equal(ref.links('Read it')[0].url,'/gravity-report');
 });
});
test('Guide sends source data only from release-gated catalog to its one existing AI request and returns verified links',async()=>{
 await at(first,async()=>{
  const fetchBefore=global.fetch,keyBefore=process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY='synthetic-key';let calls=0;
  global.fetch=async(url,init)=>{
   assert.equal(url,'https://api.openai.com/v1/responses','No extra remote catalog request');
   const payload=JSON.parse(init.body);calls++;
   assert.match(payload.instructions,/Why Can’t I Keep Good Restaurant Employees/);
   assert.match(payload.instructions,/Relevant RELEASED article evidence/);
   assert.doesNotMatch(payload.instructions,/why-make-your-best-restaurant-employees-wait-for-a-raise-they-have-already-earned/);
   return Response.json({output_text:'Read Why Can’t I Keep Good Restaurant Employees?'});
  };
  try{
   const r=await run(new Request('https://gravityleadershipsystem.com/.netlify/functions/gravity-guide',{method:'POST',headers:{origin:'https://gravityleadershipsystem.com','content-type':'application/json'},body:JSON.stringify({question:'Find the article about employee retention'})}));
   assert.equal(r.status,200);assert.equal(calls,1);
   assert.equal((await r.json()).reportActions[0].url,'/gravity-report/why-cant-i-keep-good-restaurant-employees');
  }finally{
   global.fetch=fetchBefore;
   if(keyBefore===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=keyBefore;
  }
 });
});
test('Guide UI accepts only valid local Report paths and preserves explicit navigation to other tools',()=>{
 const src=fs.readFileSync('site/assets/js/gravity-guide-ai.js','utf8');
 const ctx={window:{}};vm.runInNewContext(src.slice(src.indexOf('const direct='),src.indexOf('async function hash'))+';this.actions=actions;',ctx);
 const valid={label:'Read article',url:'/gravity-report/read-this-article'},unsafe={label:'External',url:'https://example.com'};
 assert.equal(ctx.actions('Find an article','',[valid,unsafe]).length,1);
 assert.equal(ctx.actions('Find an article','',[valid,unsafe])[0].url,valid.url);
 assert.equal(ctx.actions('Find an article','',[unsafe])[0].url,'/gravity-report');
 assert.equal(ctx.actions('Open Shift Lab','',[valid])[0].url,'/gravity-shift-lab');
});
