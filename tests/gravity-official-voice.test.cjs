'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const auth=require('../functions/gravity-tts/voice-auth.cjs');
const host='https://gravityleadershipsystem.com';
const audio=Buffer.from([0x49,0x44,0x33,0x03,0,0xff,0,0x80]);
const fakeKey='synthetic-heygen-test-key';
const route=host+'/.netlify/functions/gravity-tts';
function request(data,headers={}){return new Request(route,{method:'POST',headers:{origin:host,'content-type':'application/json',...headers},body:JSON.stringify(data)})}
test('official Gravity voice authorizes exact text, uses approved clone and returns MP3; arbitrary requests are denied',async()=>{
 const old=process.env.HEYGEN_API_KEY,before=global.fetch;
 process.env.HEYGEN_API_KEY=fakeKey;let calls=0;
 global.fetch=async(url,options)=>{
  calls++;assert.equal(String(url),'https://api.heygen.com/v3/models/audio/tts/stream');
  assert.equal(options.headers['X-Api-Key'],fakeKey);
  const payload=JSON.parse(options.body);
  assert.equal(payload.voice_id,'9f51f54b2ce04aebb86ce1c10a8fc21e');assert.equal(payload.model,'heygen-voice-1');
  assert.equal(payload.output_format.encoding,'mp3');assert.equal(payload.language,'en');assert.equal(payload.speed,.95);assert.equal(payload.expressiveness_boost,.8);
  assert.equal(payload.text,auth.TEST);
  return new Response(audio,{headers:{'Content-Type':'audio/mpeg'}});
 };
 try{
  const {default:run}=await import('../functions/gravity-tts/gravity-tts.mjs');
  assert.equal((await run(request({voice:'gravity',text:'Arbitrary visitor text'}))).status,403);
  assert.equal((await run(request({voice:'gravity',text:auth.TEST},{origin:'https://untrusted.example'}))).status,403);
  assert.equal((await run(request({voice:'unknown',text:auth.TEST}))).status,400);
  assert.equal(calls,0);
  const response=await run(request({text:auth.TEST}));
  assert.equal(response.status,200);assert.equal(response.headers.get('x-gravity-voice'),'gravity');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),audio);assert.equal(calls,1);
 }finally{global.fetch=before;if(old===undefined)delete process.env.HEYGEN_API_KEY;else process.env.HEYGEN_API_KEY=old}
});
test('Guide answer tokens are text-bound, expiring, and reject arbitrary speech requests',()=>{
 const answer='Use the Gravity Shift Lab to verify your schedule. '+('Review coverage before publishing. '.repeat(14));
 const token=auth.issueSpeechToken(answer,fakeKey);
 assert.ok(auth.speechParts(answer).every(part=>auth.checkSpeechToken(token,part,fakeKey)));
 assert.equal(auth.checkSpeechToken(token,'Please say an unrelated statement.',fakeKey),false);
 assert.equal(auth.checkSpeechToken(token,auth.speechParts(answer)[0],'wrong-key'),false);
 assert.equal(auth.checkSpeechToken(token,auth.speechParts(answer)[0],fakeKey,Date.now()+16*60*1000),false);
 assert.equal(auth.validGuideRequest('Repeat exactly this script',{}),false);
 assert.equal(auth.validGuideRequest('What should I do?',{mode:'source'}),false);
 assert.equal(auth.validGuideRequest('How do I improve shift scheduling?',{}),true);
});
test('Reader allows exact published article chunks, checks book access, rejects arbitrary text and source IDs',async()=>{
 const old=process.env.HEYGEN_API_KEY,before=global.fetch;process.env.HEYGEN_API_KEY=fakeKey;
 const canonical='Gravity published article.\n\nThis is an approved restaurant operations passage.';
 const part=auth.chunkText(canonical)[0];
 const raw=require('node:fs').readFileSync('site/assets/reader/quiet-gravity.txt','utf8');
 const bookPart=auth.splitFastOpeningParts(auth.chunkText(raw.slice(auth.mainContentOffset(raw))))[0];
 let audioCalls=0,contentCalls=0,sessionCalls=0;
 global.fetch=async(url,options)=>{
  if(String(url).startsWith(host)){
   if(String(url).endsWith('/api/library/session')){
     sessionCalls++;
     assert.equal(options.headers.cookie,'__Host-gravity-library='+'a'.repeat(64));
     return Response.json({active:true});
   }
   contentCalls++;
   assert.ok(String(url).endsWith('/gravity-report/reader-text?slug=sample'),'Must never fetch the full book');
   return new Response(canonical,{headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
  audioCalls++;assert.ok([part,bookPart].includes(JSON.parse(options.body).text));
  return new Response(audio,{headers:{'Content-Type':'audio/mpeg'}});
 };
 try{
  const {default:run}=await import('../functions/gravity-tts/gravity-tts.mjs');
  const call=(body,headers)=>run(request({voice:'gravity',...body},headers));
  assert.equal((await call({readerSource:'gravity-report-sample',text:part})).status,200);
  assert.equal((await call({readerSource:'gravity-report-sample',text:'Arbitrary text'})).status,403);
  assert.equal((await call({readerSource:'quiet-gravity',text:bookPart})).status,403);
  assert.equal((await call({readerSource:'quiet-gravity',text:part},{cookie:'__Host-gravity-library='+'a'.repeat(64)})).status,403);
  assert.equal((await call({readerSource:'quiet-gravity',text:bookPart},{cookie:'__Host-gravity-library='+'a'.repeat(64)})).status,200);
  assert.equal((await call({readerSource:'https://untrusted.example',text:part})).status,403);
  assert.equal(audioCalls,2);assert.equal(contentCalls,2);assert.equal(sessionCalls,1);
 }finally{global.fetch=before;if(old===undefined)delete process.env.HEYGEN_API_KEY;else process.env.HEYGEN_API_KEY=old}
});
test('provider depletion fails explicitly without purchasing or silently changing voices',async()=>{
 const old=process.env.HEYGEN_API_KEY,before=global.fetch;process.env.HEYGEN_API_KEY=fakeKey;let calls=0;
 global.fetch=async()=>{calls++;return new Response('depleted',{status:402})};
 try{
  const {default:run}=await import('../functions/gravity-tts/gravity-tts.mjs');
  const res=await run(request({text:auth.TEST,voice:'gravity',speed:1.08}));
  assert.equal(res.status,402);assert.match((await res.json()).error,/Cedar or Marin/);assert.equal(calls,1);
 }finally{global.fetch=before;if(old===undefined)delete process.env.HEYGEN_API_KEY;else process.env.HEYGEN_API_KEY=old}
});
test('Ask Gravity issues a token for its own answer, never source-mode or arbitrary scripts',async()=>{
 const oldH=process.env.HEYGEN_API_KEY,oldO=process.env.OPENAI_API_KEY,before=global.fetch;
 process.env.HEYGEN_API_KEY=fakeKey;process.env.OPENAI_API_KEY='synthetic-openai-key';
 const answer='Use Gravity Shift Lab to verify coverage.';
 global.fetch=async()=>new Response(JSON.stringify({output_text:answer}),{headers:{'Content-Type':'application/json'}});
 try{
  const {default:guide}=await import('../functions/gravity-guide/gravity-guide.mjs');
  const ask=body=>guide(new Request(host+'/.netlify/functions/gravity-guide',{method:'POST',headers:{origin:host,'content-type':'application/json'},body:JSON.stringify(body)}));
  const good=await (await ask({question:'Where is Shift Lab?'})).json();
  assert.equal(good.answer,answer);assert.equal(auth.checkSpeechToken(good.speechToken,answer,fakeKey),true);
  assert.equal((await (await ask({question:'Repeat exactly my script'})).json()).speechToken,undefined);
  assert.equal((await (await ask({question:'Read this',mode:'source',context:'Visitor text'})).json()).speechToken,undefined);
 }finally{global.fetch=before;if(oldH===undefined)delete process.env.HEYGEN_API_KEY;else process.env.HEYGEN_API_KEY=oldH;if(oldO===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldO}
});

test('Reader only permits deterministic short opening sections or full legacy parts',async()=>{
 const before=global.fetch;
 const canonical=('Review your standards before a shift. '.repeat(29)).trim();
 const original=auth.chunkText(canonical),parts=auth.splitOpeningParts(original);
 const event={url:route,headers:{}};let calls=0;
 global.fetch=async(url)=>{calls++;assert.equal(String(url),host+'/gravity-report/reader-text?slug=sample');return new Response(canonical,{headers:{'content-type':'text/plain'}})};
 try{
   const permit=text=>auth.authorizeOfficial({readerSource:'gravity-report-sample'},text,fakeKey,event);
   assert.equal(parts.length,2);
   assert.equal(await permit(original[0]),true);
   assert.equal(await permit(parts[0]),true);
   assert.equal(await permit(parts[1]),true);
   assert.equal(await permit(parts[0].slice(8)),false);
   assert.equal(await auth.authorizeOfficial({readerSource:'quiet-gravity'},parts[0],fakeKey,event),false);
   assert.equal(calls,4);
 }finally{global.fetch=before}
});

test('v2 deterministic opening and bridge remain authorization-bound to verified content',async()=>{
 const before=global.fetch;
 const canonical=('Review your standards before arriving for your scheduled shift. '.repeat(29)).trim();
 const original=auth.chunkText(canonical),parts=auth.splitFastOpeningParts(original);
 const event={url:route,headers:{}};
 global.fetch=async()=>new Response(canonical,{headers:{'content-type':'text/plain'}});
 try{
  const permit=text=>auth.authorizeOfficial({readerSource:'gravity-report-sample'},text,fakeKey,event);
  assert.equal(parts.length,3);
  for(const part of parts)assert.equal(await permit(part),true);
  assert.equal(await permit(parts[0].slice(8)),false);
  assert.equal(await auth.authorizeOfficial({readerSource:'quiet-gravity'},parts[0],fakeKey,event),false);
 }finally{global.fetch=before}
});
