'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const file=process.env.READER_JS||path.join(__dirname,'../site/assets/js/book-reader.js');
const src=fs.readFileSync(file,'utf8').replace('if(document.readyState===\'loading\')document.addEventListener(\'DOMContentLoaded\',init);else init();',`globalThis.reader={runReader,hardStop,pause,resume,neural,playDecodedAudio,setup(){chunks=['Example narration','Second part'];current='test';idx=0;},get state(){return {playing,paused,audioStarted,loopActive,playedSeconds,sourceNode,waitCueSource,activeMedia};}};`);
function setup(progressive=false,rejectMedia=false){
 const el=new Map();
 const elem=k=>{if(!el.has(k))el.set(k,{value:k==='reader-voice'?'gravity':k==='reader-speed'?'.98':k==='reader-volume'?'100':'0',checked:false,textContent:'',setAttribute(){},matches(){return false;}});return el.get(k);};
 let clock=0,timestamp=0,fetches=0,cueFetches=0,resolver,ctx,provider,media,mediaSource;let next=1;
 const intervals=new Map(),timeouts=new Map();
 class Context{
  constructor(){this.state='running';ctx=this;}
  get currentTime(){return clock;}
  createGain(){return {gain:{value:1},connect(){}};}
  createBiquadFilter(){return {frequency:{value:0},gain:{value:0},connect(){}};}
  createMediaElementSource(){return {connect(){},disconnect(){}};}
  createBufferSource(){return {connect(){},disconnect(){},start(){},stop(){}};}
  resume(){this.state='running';return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
  decodeAudioData(){return Promise.resolve({duration:20});}
 }
 class Events{
  constructor(){this.listeners={};}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
  emit(name){for(const fn of this.listeners[name]||[])fn();}
 }
 class MediaSource extends Events{
  static isTypeSupported(){return true;}
  constructor(){super();this.readyState='closed';mediaSource=this;}
  addSourceBuffer(){const b=new Events();b.updating=false;b.appendBuffer=()=>{b.updating=true;queueMicrotask(()=>{b.updating=false;b.emit('updateend');});};return b;}
  endOfStream(){this.readyState='ended';media.duration=20;}
 }
 class Audio extends Events{
  constructor(){super();media=this;this.currentTime=0;this.duration=NaN;this.started=false;}
  set src(v){queueMicrotask(()=>{mediaSource.readyState='open';mediaSource.emit('sourceopen');});}
  play(){if(rejectMedia)return Promise.reject(new Error('blocked'));this.started=true;return Promise.resolve();}
  pause(){this.started=false;}
  removeAttribute(){}
  load(){}
 }
 const sandbox={console:{warn(){}},navigator:{},document:{getElementById:elem,addEventListener(){},hidden:false},window:{AudioContext:Context,addEventListener(){},...(progressive?{MediaSource}:{})},Audio,URL:{createObjectURL(){return "blob:test";},revokeObjectURL(){}},location:{origin:'https://example.test'},localStorage:{getItem(){return null;},setItem(){}},crypto:require('node:crypto').webcrypto,TextEncoder,Request,Response,Blob,AbortController,Date:class extends Date{static now(){return timestamp;}},setInterval(fn){let x=next++;intervals.set(x,fn);return x;},clearInterval(x){intervals.delete(x);},setTimeout(fn,delay){let x=next++;timeouts.set(x,{fn,delay});return x;},clearTimeout(x){timeouts.delete(x);},fetch(url){if(url==='/assets/audio/gravity-ack/cedar-01.mp3'){cueFetches++;return Promise.resolve(new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/mpeg'}}));}fetches++;return new Promise(resolve=>{resolver=resolve;});}};
 vm.runInNewContext(src,sandbox);sandbox.reader.setup();
 const drain=()=>new Promise(resolve=>setImmediate(resolve));
 async function until(pred){for(let i=0;i<200;i++){if(pred())return;await new Promise(resolve=>setTimeout(resolve,1));}throw Error('condition not reached');}
 return {reader:sandbox.reader,elem,get fetches(){return fetches;},get cueFetches(){return cueFetches;},get media(){return media;},fireCue(){for(const [key,entry] of [...timeouts])if(entry.delay===1500){timeouts.delete(key);entry.fn();}},get context(){return ctx;},until,drain,provide(){resolver(new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'audio/mpeg'}}));},startStream(){resolver(new Response(new ReadableStream({start(c){provider=c;c.enqueue(new Uint8Array([1,2,3]));}}),{headers:{'content-type':'audio/mpeg','X-Gravity-Stream':'mp3'}}));},endStream(){provider.enqueue(new Uint8Array([4,5,6]));provider.close();},advance(seconds,elapsed=seconds*1000){clock+=seconds;if(media?.started)media.currentTime+=seconds;timestamp+=elapsed;for(const fn of [...intervals.values()])fn();}};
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

test('supported browser starts progressive playback before full MP3 arrives and stops cleanly',async()=>{
 const t=setup(true);const run=t.reader.runReader();await t.until(()=>t.fetches===1);
 t.startStream();await t.until(()=>t.media?.started);
 t.advance(.5);assert.equal(t.reader.state.audioStarted,true);
 assert.equal(t.elem('reader-play').textContent,'Playing…');assert.equal(t.fetches,1);
 t.reader.hardStop();assert.equal(t.media.started,false);
 t.endStream();await run;assert.equal(t.reader.state.playedSeconds,.5);
});
test('if progressive media is blocked, use the same complete MP3 through the previous decoder',async()=>{
 const t=setup(true,true);const run=t.reader.runReader();await t.until(()=>t.fetches===1);
 t.startStream();await t.until(()=>t.media);await t.drain();
 t.endStream();await t.until(()=>t.reader.state.sourceNode);
 assert.equal(t.fetches,1);t.advance(.2);assert.equal(t.reader.state.audioStarted,true);
 t.reader.hardStop();await run;
});
