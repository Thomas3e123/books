'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const key='gravity_founding_year_download_access_v1';
const src=fs.readFileSync('site/assets/js/book-reader.js','utf8').replace("if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();","globalThis.reader={checkReaderAccess,showReaderAccess,getReaderBooks,getReaderReports};");
const catalog=require('../site/assets/reader/catalog.json');
function reader({marker=null,session='active',blocked=false,failCatalog=false}={}){
 const values=new Map(marker===null?[]:[[key,marker]]),els=new Map(),calls=[];
 const storage={getItem:k=>values.get(k)??null,setItem(k,v){if(blocked)throw Error('storage blocked');values.set(k,v)},removeItem:k=>values.delete(k)};
 const ctx={window:{addEventListener(){}},document:{addEventListener(){},getElementById(k){if(!els.has(k))els.set(k,{});return els.get(k)}},localStorage:storage,setInterval(){},URL,URLSearchParams,AbortSignal,console,Response,fetch:async(url,options)=>{
  calls.push(url);
  if(url==='/api/library/session'){
   assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
   if(session==='active')return Response.json({active:true});
   if(session==='expired')return Response.json({active:false},{status:401});
   if(session==='malformed')return new Response('bad JSON',{status:200});
   if(session==='network')throw Error('network down');
   return Response.json({error:'Unavailable'},{status:503});
  }
  if(url.startsWith('/assets/reader/catalog.json')){
   if(failCatalog)throw Error('catalog offline');
   return Response.json(catalog);
  }
  if(url==='/gravity-report/articles.json')return Response.json({articles:[{issue:1,slug:'public-edition',title:'Public Edition',released:true},{issue:2,slug:'future-edition',title:'Future Edition',released:false}]});
  throw Error('Unexpected request '+url);
 }};
 vm.runInNewContext(src,ctx);
 return {api:ctx.reader,values,els,calls};
}
test('A valid session restores all 15 books without a local registration flag, even with blocked storage',async()=>{
 for(const blocked of [false,true]){
  const t=reader({blocked});
  const access=await t.api.checkReaderAccess();
  assert.equal(access,'active');
  t.api.showReaderAccess(access);
  assert.equal((await t.api.getReaderBooks(access)).length,15);
  assert.equal(t.els.get('reader-gate').hidden,true);
  assert.equal(t.els.get('reader-available-books').hidden,false);
  assert.equal(t.values.has(key),!blocked);
 }
});
test('An expired local marker cannot grant access, and published articles stay public',async()=>{
 const t=reader({marker:'registered',session:'expired'});
 const access=await t.api.checkReaderAccess();t.api.showReaderAccess(access);
 assert.equal(access,'signed-out');assert(!t.values.has(key));
 assert.equal((await t.api.getReaderBooks(access)).length,0);
 assert(!t.calls.some(x=>x.includes('/assets/reader/catalog.json')));
 const reports=await t.api.getReaderReports();
 assert.equal(reports.length,1);assert.equal(reports[0].id,'gravity-report-public-edition');
 assert.equal(t.els.get('reader-gate').hidden,false);
 assert.equal(t.els.get('reader-available-books').hidden,true);
});
test('Temporary session failures do not clear membership hints or invite duplicate registration',async()=>{
 for(const session of ['unavailable','malformed','network']){
  const t=reader({marker:'registered',session});
  const access=await t.api.checkReaderAccess();t.api.showReaderAccess(access);
  assert.equal(access,'unavailable');assert.equal(t.values.get(key),'registered');
  assert.equal((await t.api.getReaderBooks(access)).length,0);
  assert.equal(t.els.get('reader-access-retry').hidden,false);
  assert.match(t.els.get('reader-access-message').textContent,/do not need to register again/);
  assert.equal((await t.api.getReaderReports()).length,1);
 }
 const t=reader({failCatalog:true});
 assert.equal((await t.api.getReaderBooks(await t.api.checkReaderAccess())).length,15);
});
const returnSource=fs.readFileSync('site/assets/js/library-return.js','utf8');
function libraryReturn({search='',token=null,blocked=false,pending=false,result={ok:true}}={}){
 const label={},button={},links=[],status={append(a){links.push(a)}},form={querySelector(s){return s==='button'?button:label},elements:{email:{value:'fixture@example.invalid'}},scrollIntoView(){}};
 const calls=[],history=[],dest=[];
 const location={origin:'https://gravityleadershipsystem.com',search,replace(p){dest.push(p)}};
 const ctx={window:{gravityReturnCode:token,addEventListener(){}},location,history:{replaceState(a,b,p){history.push(p)}},
  localStorage:{setItem(){if(blocked)throw Error('blocked')},getItem(){if(blocked)throw Error('blocked');return pending?'file':null}},
  document:{getElementById:x=>x==='return-access'?form:status,createElement:()=>({})},
  URLSearchParams,URL,JSON,fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return Response.json(result,{status:result.ok?200:400});}};
 vm.runInNewContext(returnSource,ctx);
 return {calls,history,dest,links,status,submit:()=>form.onsubmit({preventDefault(){}})};
}
test('Reader sign-in requests carry only a fixed reader destination',async()=>{
 const a=libraryReturn({search:'?return=reader'});await a.submit();
 assert.equal(a.calls[0].body.returnTo,'reader');assert.equal(a.calls[0].url,'/api/library/return');
 const b=libraryReturn({search:'?return=https://untrusted.example'});await b.submit();
 assert.equal(b.calls[0].body.returnTo,undefined);
});
test('Redeeming on another device opens the Reader even with inaccessible localStorage',async()=>{
 const token='a'.repeat(64);
 for(const blocked of [false,true]){
  const a=libraryReturn({search:'?return=reader',token,blocked,pending:true});await a.submit();
  assert.equal(a.history[0],'/register?return=reader');assert.equal(a.calls[0].body.token,token);
  assert.deepEqual(a.dest,['/book-reader']);
 }
 const generic=libraryReturn({token,pending:true});await generic.submit();assert.deepEqual(generic.dest,['/registration-thanks']);
 const blockedGeneric=libraryReturn({token,blocked:true});await blockedGeneric.submit();assert.deepEqual(blockedGeneric.dest,['/customer-resources']);
 const expired=libraryReturn({search:'?return=reader',token,result:{ok:false,error:'Expired'}});await expired.submit();
 assert.equal(expired.links[0].href,'/register?return=reader#return-access');assert.equal(expired.dest.length,0);
});
test('Registration head removes the one-use code and preserves only the allowed destination',()=>{
 const head=fs.readFileSync('site/register.html','utf8').match(/<head><script>(.*?)<\/script>/s)[1];
 for(const search of ['?return=reader','?return=https://untrusted.example','']){
  const history=[],ctx={window:{},location:{hash:'#access='+'a'.repeat(64),search},history:{replaceState(a,b,p){history.push(p)}},URLSearchParams};
  vm.runInNewContext(head,ctx);
  assert.equal(ctx.window.gravityReturnCode,'a'.repeat(64));
  assert.equal(history[0],search==='?return=reader'?'/register?return=reader':'/register');
  assert(!history[0].includes('access'));
 }
});

test('Reader registration confirmation uses the server session and directs to the Reader independent of storage',async()=>{
 const source=fs.readFileSync('site/assets/js/site.js','utf8');
 const code=source.slice(source.indexOf('  async function showRegistrationThanks()'),source.indexOf('  function isGravityDownloadLink(a) {'));
 for(const [status,active,href,label] of [[200,true,'/book-reader','Open Book Reader'],[401,false,'/register?return=reader#return-access','Sign in / Register'],[503,false,'/book-reader','Try Book Reader']]){
  const elements=new Map(),node=()=>({removeAttribute(){},setAttribute(){},appendChild(){},addEventListener(){},textContent:''});
  const ctx={readerHandoff:true,WELCOME_KEY:'welcome',REG_ACCESS_KEY:key,PENDING_DOWNLOAD_KEY:'pending',
   storageGet:()=>null,storageSet:()=>false,sessionGet:()=>null,
   window:{localStorage:{removeItem(){throw Error('Storage unavailable')}}},location:{origin:'https://gravityleadershipsystem.com'},
   AbortSignal,fetch:async(url,options)=>{assert.equal(url,'/api/library/session');assert.equal(options.credentials,'same-origin');return Response.json({active},{status})},
   document:{querySelector(s){if(!elements.has(s))elements.set(s,node());return elements.get(s)},createElement:node},send:()=>{throw Error('No analytics test event expected')}};
  vm.runInNewContext(code+';this.go=showRegistrationThanks;',ctx);
  await ctx.go();
  const primary=elements.get('[data-gravity-continue-download]');
  assert.equal(primary.href,href);assert.equal(primary.textContent,label);
  if(active)assert.match(elements.get('[data-gravity-registration-heading]').textContent,/unlocked/);
  else assert.doesNotMatch(elements.get('[data-gravity-registration-heading]').textContent,/unlocked/);
 }
});
