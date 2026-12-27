'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const file=process.env.READER_JS||path.join(__dirname,'../site/assets/js/book-reader.js');
const src=fs.readFileSync(file,'utf8').replace('if(document.readyState===\'loading\')document.addEventListener(\'DOMContentLoaded\',init);else init();',`globalThis.reader={runReader,hardStop,pause,resume,neural,playDecodedAudio,setup(){chunks=['Example narration','Second part'];current='test';idx=0;},get state(){return {playing,paused,audioStarted,loopActive,playedSeconds,sourceNode,waitCueSource};}};`);
function setup(){
 const el=new Map();
 const elem=k=>{if(!el.has(k))el.set(k,{value:k==='reader-voice'?'gravity':k==='reader-speed'?'.98':k==='reader-volume'?'100':'0',checked:false,textContent:'',setAttribute(){},matches(){return false;}});return el.get(k);};
 let clock=0,timestamp=0,fetches=0,cueFetches=0,resolver,ctx;let next=1;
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
 const sandbox={console:{warn(){}},navigator:{},document:{getElementById:elem,addEventListener(){},hidden:false},window:{AudioContext:Context,addEventListener(){}},location:{origin:'https://example.test'},localStorage:{getItem(){return null;},setItem(){}},crypto:require('node:crypto').webcrypto,TextEncoder,Request,Response,Blob,AbortController,Date:class extends Date{static now(){return timestamp;}},setInterval(fn){let x=next++;intervals.set(x,fn);return x;},clearInterval(x){intervals.delete(x);},setTimeout(fn,delay){let x=next++;timeouts.set(x,{fn,delay});return x;},clearTimeout(x){timeouts.delete(x);},fetch(url){if(url==='/assets/audio/gravity-ack/cedar-01.mp3'){cueFetches++;return Promise.resolve(new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/mpeg'}}));}fetches++;return new Promise(resolve=>{resolver=resolve;});}};
 vm.runInNewContext(src,sandbox);sandbox.reader.setup();
 const drain=()=>new Promise(resolve=>setImmediate(resolve));
 async function until(pred){for(let i=0;i<200;i++){if(pred())return;await new Promise(resolve=>setTimeout(resolve,1));}throw Error('condition not reached');}
 return {reader:sandbox.reader,elem,get fetches(){return fetches;},get cueFetches(){return cueFetches;},fireCue(){for(const [key,entry] of [...timeouts])if(entry.delay===1500){timeouts.delete(key);entry.fn();}},get context(){return ctx;},until,drain,provide(){resolver(new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/mpeg'}}));},advance(seconds,elapsed=seconds*1000){clock+=seconds;timestamp+=elapsed;for(const fn of [...intervals.values()])fn();}};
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
 assert.match(t.elem('reader-status').textContent,/One moment/);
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
