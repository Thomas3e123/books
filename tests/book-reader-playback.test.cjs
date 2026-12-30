'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const file=process.env.READER_JS||path.join(__dirname,'../site/assets/js/book-reader.js');
const src=fs.readFileSync(file,'utf8').replace('if(document.readyState===\'loading\')document.addEventListener(\'DOMContentLoaded\',init);else init();',`globalThis.reader={splitOpeningParts,splitFastOpeningParts,readerLayout,publishedOpening,getNarrationBlob,enableFastOpening(){currentLayout="fast-opening-v1";},runReader,hardStop,pause,resume,neural,playDecodedAudio,setup(parts=['Example narration','Second part'],source='test'){chunks=parts;current=source;idx=0;},get state(){return {playing,paused,audioStarted,loopActive,playedSeconds,sourceNode,waitCueSource,nextPrep,idx};}};`);
function setup(openings=null,staticResponse=null){
 const el=new Map();
 const elem=k=>{if(!el.has(k))el.set(k,{value:k==='reader-voice'?'gravity':k==='reader-speed'?'.98':k==='reader-volume'?'100':'0',checked:false,textContent:'',setAttribute(){},matches(){return false;}});return el.get(k);};
 let clock=0,timestamp=0,fetches=0,staticFetches=0,cueFetches=0,resolver,ctx;let next=1;
 const intervals=new Map(),timeouts=new Map();
 class Context{
  constructor(){this.state='running';ctx=this;}
  get currentTime(){return clock;}
  createGain(){return {gain:{value:1},connect(){}};}
  createBiquadFilter(){return {frequency:{value:0},gain:{value:0},connect(){}};}
  createBufferSource(){return {connect(){},disconnect(){},start(){},stop(){}};}
  resume(){this.state='running';return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
  decodeAudioData(){return Promise.resolve({duration:20});}
 }
 const sandbox={console:{warn(){}},navigator:{},document:{getElementById:elem,addEventListener(){},hidden:false},window:{AudioContext:Context,GRAVITY_READER_OPENINGS:openings,addEventListener(){}},location:{origin:'https://example.test'},localStorage:{getItem(){return null;},setItem(){}},crypto:require('node:crypto').webcrypto,atob,TextEncoder,Request,Response,Blob,AbortController,Date:class extends Date{static now(){return timestamp;}},setInterval(fn){let x=next++;intervals.set(x,fn);return x;},clearInterval(x){intervals.delete(x);},setTimeout(fn,delay){let x=next++;timeouts.set(x,{fn,delay});return x;},clearTimeout(x){timeouts.delete(x);},fetch(url){if(url.startsWith('/assets/audio/reader-openings/')){staticFetches++;return Promise.resolve(staticResponse(url));}if(url==='/assets/audio/gravity-reader-wait.b64'){cueFetches++;return Promise.resolve(new Response('AQID',{headers:{'content-type':'text/plain'}}));}fetches++;return new Promise(resolve=>{resolver=resolve;});}};
 vm.runInNewContext(src,sandbox);sandbox.reader.setup();
 const drain=()=>new Promise(resolve=>setImmediate(resolve));
 async function until(pred){for(let i=0;i<200;i++){if(pred())return;await new Promise(resolve=>setTimeout(resolve,1));}throw Error('condition not reached');}
 return {reader:sandbox.reader,elem,get fetches(){return fetches;},get staticFetches(){return staticFetches;},get cueFetches(){return cueFetches;},fireCue(){for(const [key,entry] of [...timeouts])if(entry.delay===1500){timeouts.delete(key);entry.fn();}},get context(){return ctx;},until,drain,provide(){resolver(new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/mpeg'}}));},advance(seconds,elapsed=seconds*1000){clock+=seconds;timestamp+=elapsed;for(const fn of [...intervals.values()])fn();}};
}
test('new audio loads before playback and only says playing once clock advances',async()=>{
 const t=setup();const run=t.reader.runReader();await t.until(()=>t.fetches===1);
 assert.equal(t.elem('reader-play').textContent,'Loading audio…');
 t.provide();await t.until(()=>t.reader.state.sourceNode);
 assert.equal(t.elem('reader-play').textContent,'Loading audio…');
 t.advance(.2);assert.equal(t.elem('reader-play').textContent,'Playing…');
 t.reader.hardStop();await run;
});
test('Stop and Play while requesting reuse the same paid request',async()=>{
 const t=setup();const a=t.reader.runReader();await t.until(()=>t.fetches===1);
 t.reader.hardStop();const b=t.reader.runReader();await t.drain();await t.drain();
 t.provide();await t.until(()=>t.reader.state.sourceNode);assert.equal(t.fetches,1);
 t.advance(.2);assert.equal(t.reader.state.audioStarted,true);
 t.reader.hardStop();await Promise.all([a,b]);
});
test('a stalled output exits playing state and resets the context',async()=>{
 const t=setup();const run=t.reader.runReader();await t.until(()=>t.fetches===1);t.provide();
 await t.until(()=>t.reader.state.sourceNode);
 t.advance(0,5100);await run;
 assert.equal(t.reader.state.playing,false);assert.match(t.elem('reader-status').textContent,/stopped advancing/);
 assert.equal(t.context.state,'closed');
});
test('pause and resume preserve decoded narration and avoid another paid request',async()=>{
 const t=setup();const a=t.reader.runReader();await t.until(()=>t.fetches===1);t.provide();
 await t.until(()=>t.reader.state.sourceNode);t.advance(2);
 t.reader.pause();await a;assert.equal(t.reader.state.paused,true);assert.equal(t.reader.state.playedSeconds,2);
 t.reader.resume();await t.until(()=>t.reader.state.sourceNode);assert.equal(t.fetches,1);
 t.advance(.2);assert.equal(t.reader.state.audioStarted,true);t.reader.hardStop();
});

test('a slow request plays one local wait cue without affecting narration position or purchasing audio',async()=>{
 const t=setup();const run=t.reader.runReader();await t.until(()=>t.fetches===1);
 t.fireCue();await t.until(()=>t.reader.state.waitCueSource);
 assert.equal(t.cueFetches,1);assert.equal(t.fetches,1);assert.equal(t.reader.state.audioStarted,false);
 assert.equal(t.elem('reader-status').textContent,'One moment while I locate your audio.');
 t.advance(1.5);assert.equal(t.reader.state.playedSeconds,0);
 t.provide();await t.until(()=>t.reader.state.sourceNode);
 assert.equal(t.reader.state.waitCueSource,null);assert.equal(t.fetches,1);
 t.advance(.2);assert.equal(t.reader.state.audioStarted,true);t.reader.hardStop();await run;
});
test('no waiting clip is played for an immediately available part or after Stop',async()=>{
 const t=setup();const run=t.reader.runReader();await t.until(()=>t.fetches===1);
 t.reader.hardStop();t.fireCue();await t.drain();assert.equal(t.cueFetches,0);
 t.provide();await run;
 const next=t.reader.runReader();await t.until(()=>t.reader.state.sourceNode);
 t.fireCue();await t.drain();assert.equal(t.cueFetches,0);
 t.reader.hardStop();await next;
});

test('short opening matches server version, preserves all text and legacy progress',()=>{
 const t=setup(),auth=require('../functions/gravity-tts/voice-auth.cjs');
 const text='Review your standards before a shift. '.repeat(28).trim();
 const original=[text,'Later part'];
 const client=Array.from(t.reader.splitOpeningParts(original)),server=auth.splitOpeningParts(original);
 assert.deepEqual(client,server);
 assert.ok(client[0].length<=650&&client[0].length>=400);
 assert.equal(client.slice(0,2).join(' '),text);
 assert.equal(client[2],original[1]);
 assert.equal(t.reader.readerLayout(null),'fast-opening-v2');
 assert.equal(t.reader.readerLayout({layout:'fast-opening-v2',part:2}),'fast-opening-v2');
 assert.equal(t.reader.readerLayout({part:3,seconds:39}),'legacy-v2');
 assert.equal(t.reader.readerLayout({layout:'fast-opening-v1',part:2}),'fast-opening-v1');
});
test('continuous playback prefetches exactly one part during actual playback',async()=>{
 const t=setup();t.reader.enableFastOpening();t.elem('reader-continuous').checked=true;
 const run=t.reader.runReader();await t.until(()=>t.fetches===1);
 assert.equal(t.reader.state.nextPrep,null);
 t.provide();await t.until(()=>t.reader.state.sourceNode);
 t.advance(.2);t.advance(3);await t.until(()=>t.fetches===2);
 assert.ok(t.reader.state.nextPrep);t.advance(3);assert.equal(t.fetches,2);
 t.provide();await t.drain();await t.drain();
 t.reader.state.sourceNode.onended();await t.until(()=>t.reader.state.idx===1&&t.reader.state.sourceNode);
 assert.equal(t.fetches,2);t.advance(.2);assert.equal(t.reader.state.audioStarted,true);
 t.reader.hardStop();await run;
});
test('no prefetch when continuous play is off',async()=>{
 const t=setup();t.reader.enableFastOpening();
 const run=t.reader.runReader();await t.until(()=>t.fetches===1);t.provide();
 await t.until(()=>t.reader.state.sourceNode);t.advance(.2);t.advance(4);
 assert.equal(t.fetches,1);assert.equal(t.reader.state.nextPrep,null);
 t.reader.hardStop();await run;
});

test('v2 opening and bridge match the server exactly, preserve text and old layouts',()=>{
 const t=setup(),auth=require('../functions/gravity-tts/voice-auth.cjs');
 const text='Review your standards before arriving for your scheduled shift. '.repeat(28).trim();
 const original=[text,'Later part'];
 const client=Array.from(t.reader.splitFastOpeningParts(original)),server=auth.splitFastOpeningParts(original);
 assert.deepEqual(client,server);
 assert.ok(client[0].length>=100&&client[0].length<=200);
 assert.ok(client[1].length<=500);
 assert.equal(client.slice(0,3).join(' '),text);
 assert.equal(client[3],original[1]);
 assert.deepEqual(Array.from(t.reader.splitFastOpeningParts(['Short.'])),['Short.']);
 const shortFirst=['Short.',text,'Later part'];
 const bridged=Array.from(t.reader.splitFastOpeningParts(shortFirst));
 assert.deepEqual(bridged,auth.splitFastOpeningParts(shortFirst));
 assert.equal(bridged[0],'Short.');assert.ok(bridged[1].length<=500);
 assert.equal(bridged.slice(1,3).join(' '),text);
});
test('prefetch continues throughout a legacy book without buying ahead of one section',async()=>{
 const t=setup();t.reader.setup(['first narration','second narration','third narration']);
 t.elem('reader-continuous').checked=true;
 const run=t.reader.runReader();await t.until(()=>t.fetches===1);
 t.provide();await t.until(()=>t.reader.state.sourceNode);t.advance(.2);
 await t.until(()=>t.fetches===2);t.advance(4);assert.equal(t.fetches,2);
 t.provide();await t.drain();await t.drain();
 t.reader.state.sourceNode.onended();await t.until(()=>t.reader.state.idx===1&&t.reader.state.sourceNode);
 t.advance(.2);await t.until(()=>t.fetches===3);assert.equal(t.reader.state.nextPrep.part,2);
 t.provide();await t.drain();await t.drain();
 t.reader.state.sourceNode.onended();await t.until(()=>t.reader.state.idx===2&&t.reader.state.sourceNode);
 t.advance(.2);assert.equal(t.fetches,3);assert.equal(t.reader.state.nextPrep,null);
 t.reader.hardStop();await run;
});


test('verified static opening plays without any paid request and reuses the same clip',async()=>{
 const {createHash}=require('node:crypto'),digest=v=>createHash('sha256').update(v).digest('hex');
 const text='A verified public opening.',source='gravity-report-pilot',clip=Buffer.alloc(1024,7);
 const textHash=digest(text),audioHash=digest(clip);
 const manifest={version:'fast-opening-v2',voice:'gravity',speed:.98,entries:{[source]:[{textHash,audioHash,bytes:clip.length}]}};
 const t=setup(manifest,url=>{assert.equal(url,`/assets/audio/reader-openings/${source}/${textHash}.${audioHash.slice(0,16)}.mp3`);return new Response(clip,{headers:{'content-type':'audio/mpeg'}})});
 t.reader.setup([text,'next'],source);
 const a=t.reader.runReader();await t.until(()=>t.reader.state.sourceNode);t.advance(.2);
 assert.equal(t.fetches,0);assert.equal(t.staticFetches,1);assert.equal(t.reader.state.audioStarted,true);
 t.reader.hardStop();await a;
 const again=await t.reader.getNarrationBlob(text,'gravity',.98,source);
 assert.equal(again.blob.size,clip.length);assert.equal(t.staticFetches,1);assert.equal(t.fetches,0);
});
test('changed text, different speed, alternate voice, or failed static integrity falls back to TTS',async()=>{
 const {createHash}=require('node:crypto'),digest=v=>createHash('sha256').update(v).digest('hex');
 const text='Exact published opening.',source='gravity-report-pilot',clip=Buffer.alloc(1024,7);
 const manifest={version:'fast-opening-v2',voice:'gravity',speed:.98,entries:{[source]:[{textHash:digest(text),audioHash:digest(clip),bytes:clip.length}]}};
 const t=setup(manifest,()=>new Response(Buffer.alloc(1024,9),{headers:{'content-type':'audio/mpeg'}}));
 assert.equal(await t.reader.publishedOpening(text+'x','gravity',.98,source),null);
 assert.equal(await t.reader.publishedOpening(text,'cedar',.98,source),null);
 assert.equal(await t.reader.publishedOpening(text,'gravity',1.08,source),null);
 assert.equal(await t.reader.publishedOpening(text,'gravity',.98,'quiet-gravity'),null);
 assert.equal(t.staticFetches,0);
 t.reader.setup([text],source);
 const run=t.reader.runReader();await t.until(()=>t.fetches===1);assert.equal(t.staticFetches,1);
 t.provide();await t.until(()=>t.reader.state.sourceNode);t.advance(.2);t.reader.hardStop();await run;
});

test('all fifteen actual book openings use the same loading, playback and precise-stop controls',async()=>{
 const auth=require('../functions/gravity-tts/voice-auth.cjs');
 const catalog=require('../site/assets/reader/catalog.json');
 const index=require('../functions/gravity-tts/book-reader-auth.json');
 assert.equal(catalog.books.length,15);
 for(const book of catalog.books){
  const raw=fs.readFileSync(path.join(__dirname,'../site/assets/reader',book.id+'.txt'),'utf8');
  const parts=auth.splitFastOpeningParts(auth.chunkText(raw.slice(auth.mainContentOffset(raw))));
  const textHash=require('node:crypto').createHash('sha256').update(parts[0].trim()).digest('hex');
  assert.ok(index.books[book.id].sections.includes(textHash));
  const t=setup();t.reader.setup(parts,book.id);
  const run=t.reader.runReader();await t.until(()=>t.fetches===1);
  assert.equal(t.elem('reader-play').textContent,'Loading audio…',book.id);
  t.fireCue();await t.drain();
  t.provide();await t.until(()=>t.reader.state.sourceNode);
  t.advance(.2);assert.equal(t.elem('reader-play').textContent,'Playing…',book.id);
  t.reader.hardStop();await run;
  assert.equal(t.reader.state.playing,false,book.id);
  assert.equal(t.fetches,1,book.id+' must not duplicate the request');
 }
});
