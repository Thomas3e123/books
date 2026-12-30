'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{createHash}=require('node:crypto');
const auth=require('../functions/gravity-tts/voice-auth.cjs');
const index=require('../functions/gravity-tts/book-reader-auth.json');
const catalog=require('../site/assets/reader/catalog.json');
const {execFileSync}=require('node:child_process');
const host='https://gravityleadershipsystem.com',key='synthetic-test-key';
const event={url:host+'/.netlify/functions/gravity-tts',headers:{cookie:'irrelevant=x; __Host-gravity-library='+'b'.repeat(64)+'; ignored=y'}};
const hash=text=>createHash('sha256').update(text).digest('hex');
function bookText(id){return fs.readFileSync('site/assets/reader/'+id+'.txt','utf8');}
function allowedParts(lib,raw){
 const off=lib.mainContentOffset(raw),front=off>0?lib.chunkText(raw.slice(0,off)):[],body=lib.chunkText(off>0?raw.slice(off):raw);
 return [...new Set([...front,...body,...lib.splitOpeningParts(front),...lib.splitOpeningParts(body),...lib.splitFastOpeningParts(front),...lib.splitFastOpeningParts(body)])].map(t=>t.trim());
}
test('All fifteen protected books and every Reader layout match the private exact-section index',()=>{
 const js=fs.readFileSync('site/assets/js/book-reader.js','utf8').replace("if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();","globalThis.layout={mainContentOffset,chunkText,splitOpeningParts,splitFastOpeningParts};");
 const sandbox={setInterval(){},window:{addEventListener(){}},document:{addEventListener(){}}};vm.runInNewContext(js,sandbox);
 assert.equal(catalog.books.length,15);
 for(const b of catalog.books){
  const raw=bookText(b.id),server=allowedParts(auth,raw),browser=allowedParts(sandbox.layout,raw);
  assert.deepEqual(browser,server,b.id+' browser/server layout drift');
  assert.equal(index.books[b.id].sourceHash,hash(raw));
  assert.deepEqual(index.books[b.id].sections,Array.from(new Set(server.map(hash))).sort(),b.id+' index drift');
 }
 assert.equal(Object.keys(index.books).length,15);
 assert.match(execFileSync(process.execPath,['scripts/prepare-reader-book-auth.cjs'],{encoding:'utf8'}),/"verifiedBooks":15/);
});
test('All 15 books verify an active session each time without downloading protected text',async()=>{
 const old=global.fetch;let calls=0,active=true,mode='valid';
 global.fetch=async(url,options)=>{
  calls++;assert.equal(String(url),host+'/api/library/session');
  assert.equal(options.headers.cookie,'__Host-gravity-library='+'b'.repeat(64));
  assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
  if(mode==='error')throw Error('session unavailable');
  if(mode==='expired')return Response.json({active:false},{status:401});
  if(mode==='wrong')return new Response('not JSON',{headers:{'Content-Type':'text/plain'}});
  return Response.json({active});
 };
 try{
  for(const b of catalog.books){
   const raw=bookText(b.id),body=auth.chunkText(raw.slice(auth.mainContentOffset(raw))),parts=auth.splitFastOpeningParts(body);
   assert.equal(await auth.authorizeOfficial({readerSource:b.id},parts[0],key,event),true,b.id);
   assert.equal(await auth.authorizeOfficial({readerSource:b.id},parts[1],key,event),true,b.id);
   assert.equal(await auth.authorizeOfficial({readerSource:b.id},parts[0]+' unrelated words',key,event),false,b.id);
   assert.equal(await auth.authorizeOfficial({readerSource:b.id},parts[0],key,{...event,headers:{}}),false,b.id);
  }
  assert.equal(calls,30,'Only approved exact sections and present session cookies reach the session checker');
  const id=catalog.books[0].id,part=allowedParts(auth,bookText(id))[0];
  active=false;
  assert.equal(await auth.authorizeOfficial({readerSource:id},part,key,event),false);
  for(mode of ['expired','wrong','error'])assert.equal(await auth.authorizeOfficial({readerSource:id},part,key,event),false,mode);
  assert.equal(await auth.authorizeOfficial({readerSource:id},part,key,{...event,url:'https://untrusted.example/tts'}),false);
 }finally{global.fetch=old}
});
test('A cached official narration cannot bypass a revoked book session',async()=>{
 const before=global.fetch,old=process.env.HEYGEN_API_KEY;
 process.env.HEYGEN_API_KEY=key;let active=true,sessionCalls=0,paidCalls=0;
 const id=catalog.books[0].id,part=allowedParts(auth,bookText(id))[0];
 global.fetch=async(url)=>{if(String(url).endsWith('/api/library/session')){sessionCalls++;return Response.json({active}, {status:active?200:401});}
  paidCalls++;return new Response(Buffer.from([0x49,0x44,0x33,1,2,3]),{headers:{'Content-Type':'audio/mpeg'}});
 };
 try{
  const {default:run}=await import('../functions/gravity-tts/gravity-tts.mjs');
  const request=()=>new Request(event.url,{method:'POST',headers:{...event.headers,origin:host,'content-type':'application/json'},body:JSON.stringify({text:part,voice:'gravity',readerSource:id})});
  assert.equal((await run(request())).status,200);
  assert.equal((await run(request())).status,200);
  assert.equal(paidCalls,1,'Warm cache should save the second generation');
  active=false;
  assert.equal((await run(request())).status,403,'Revoked sessions must not get even cached audio');
  assert.equal(sessionCalls,3);assert.equal(paidCalls,1);
 }finally{global.fetch=before;if(old===undefined)delete process.env.HEYGEN_API_KEY;else process.env.HEYGEN_API_KEY=old;}
});
