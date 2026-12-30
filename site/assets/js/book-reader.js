(()=>{
'use strict';
const REG='gravity_founding_year_download_access_v1';
const VKEY='gravity_voice_name_v2';
const voiceNames={gravity:'Thomas Butler — Gravity',cedar:'Cedar',marin:'Marin'};
const EMBEDDED_CATALOG=[{"id": "quiet-gravity", "title": "Quiet Gravity", "text": "/assets/reader/quiet-gravity.txt", "pdf": "/assets/downloads/quiet-gravity-gravity-elite-2026-09-11-155-pages.pdf", "characters": 375226}, {"id": "owners-chair", "title": "The Owner’s Chair", "text": "/assets/reader/owners-chair.txt", "pdf": "/assets/downloads/the-owners-chair-gravity-elite-2026-09-11-212-pages.pdf", "characters": 296838}, {"id": "systems-of-service", "title": "Systems of Service", "text": "/assets/reader/systems-of-service.txt", "pdf": "/assets/downloads/systems-of-service-gravity-elite-v2-2026-09-11-253-pages.pdf", "characters": 506061}, {"id": "employee-training-sop-tracker", "title": "Employee Training & SOP Tracker", "text": "/assets/reader/employee-training-sop-tracker.txt", "pdf": "/assets/downloads/employee-training-sop-tracker-gravity-elite-v2-2026-09-12-257-interior-pages.pdf", "characters": 256477}, {"id": "labor-control-scheduling-planner", "title": "Labor Control & Scheduling Planner", "text": "/assets/reader/labor-control-scheduling-planner.txt", "pdf": "/assets/downloads/labor-control-scheduling-planner-gravity-elite-v2-2026-09-12-371-interior-372-digital-pages.pdf", "characters": 414579}, {"id": "sop-station-operations-builder", "title": "Restaurant SOP & Station Operations Builder", "text": "/assets/reader/sop-station-operations-builder.txt", "pdf": "/assets/downloads/restaurant-sop-station-operations-builder-gravity-elite-v3-2026-09-13-258-pages.pdf", "characters": 329775}, {"id": "food-cost-waste-inventory", "title": "Food Cost, Waste & Inventory Control", "text": "/assets/reader/food-cost-waste-inventory.txt", "pdf": "/assets/downloads/food-cost-waste-inventory-control-318-pages.pdf", "characters": 395108}, {"id": "hiring-retention", "title": "Hiring, Interviewing & Employee Retention Tracker", "text": "/assets/reader/hiring-retention.txt", "pdf": "/assets/downloads/hiring-interviewing-employee-retention-tracker-gravity-elite-208-pages.pdf", "characters": 169342}, {"id": "guest-recovery", "title": "Guest Service, Complaints & Recovery Workbook", "text": "/assets/reader/guest-recovery.txt", "pdf": "/assets/downloads/guest-service-complaints-recovery-workbook-gravity-elite-2026-09-13-191-pages.pdf", "characters": 123361}, {"id": "ai-prompts", "title": "Restaurant AI Prompts & Systems Workbook — 400 Prompts", "text": "/assets/reader/ai-prompts.txt", "pdf": "/assets/free-resources/ai/RESTAURANT_AI_PROMPTS_AND_SYSTEMS_WORKBOOK_400_PROMPTS_2026-12-03.pdf", "characters": 250989}, {"id": "sop-library-v1", "title": "Gravity Restaurant SOP Library — Volume 1", "text": "/assets/reader/sop-library-v1.txt", "pdf": "/assets/downloads/gravity-restaurant-sop-library-volume-1-gravity-elite-v2-2026-09-13-369-pages.pdf", "characters": 693474}, {"id": "sop-library-v2", "title": "Gravity Restaurant SOP Library — Volume 2", "text": "/assets/reader/sop-library-v2.txt", "pdf": "/assets/downloads/gravity-restaurant-sop-library-volume-2-gravity-elite-v2-2026-09-13-370-pages.pdf", "characters": 690750}, {"id": "sop-library-v3", "title": "Gravity Restaurant SOP Library — Volume 3", "text": "/assets/reader/sop-library-v3.txt", "pdf": "/assets/downloads/gravity-restaurant-sop-library-volume-3-specialty-advanced-hard-to-find-sops.pdf", "characters": 837199}, {"id": "bar-pour-cost", "title": "Restaurant Bar & Beverage Pour Cost Control", "text": "/assets/reader/bar-pour-cost.txt", "pdf": "/assets/downloads/GRAVITY_Restaurant_Bar_Beverage_Pour_Cost_Control_v1.0.pdf", "characters": 344498}, {"id": "bar-inventory", "title": "Restaurant Bar & Beverage Inventory & Ordering", "text": "/assets/reader/bar-inventory.txt", "pdf": "/assets/downloads/GRAVITY_Restaurant_Bar_Beverage_Inventory_Ordering_v1.0.pdf", "characters": 100737}];
let catalog=[],reportArticles=[],chunks=[],idx=0,current='',loadToken=0,readerAccess='checking';
let audioCtx=null,sourceNode=null,activeResolve=null,loopActive=false,playing=false,paused=false,runToken=0,mode='';
let audioStarted=false,resumeAttempt=null;
const pendingNarration=new Map();
let lastNarration=null;
let waitCuePromise=null,waitCueBytes=null,waitCueTimer=null,waitCueSource=null,waitCueGeneration=0;
const WAIT_CUE_PATH='/assets/audio/gravity-reader-wait.b64';
const WAIT_CUE_TEXT='One moment while I locate your audio.';
let gainNode=null,bassNode=null,trebleNode=null,decodedBuffer=null,decodedForPart=-1,playedSeconds=0,sourceStartedAt=0,sourceOffset=0,partDuration=0;
let currentLayout='legacy-v2',baseFront=[],baseBody=[],nextPrep=null;
let contentPart=0,sleepAt=0,savingAllowed=false,articleAudioExporting=false,articleExportToken=0,articleDownloadUrl=null,articleDownloadName='';
let wakeSentinel=null,wakeRequestGeneration=0;
const LASTBOOK='gravity_reader_last_book_v2', PREFS='gravity_reader_preferences_v2';
const progressKey=id=>'gravity_reader_checkpoint_v2_'+id;
function readStorage(key){try{return localStorage.getItem(key)}catch{return null}}
function writeStorage(key,value){try{localStorage.setItem(key,value)}catch(_){}}
// A valid HttpOnly library session, not a localStorage marker, unlocks books.
// The marker is only a convenience for older pages and never grants Reader access.
async function checkReaderAccess(){
 try{
  const r=await fetch('/api/library/session',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(6000)});
  if(r.status===401){
   try{localStorage.removeItem(REG)}catch(_){}
   return 'signed-out';
  }
  if(r.ok&&(await r.json()).active===true){
   writeStorage(REG,'registered');
   return 'active';
  }
 }catch(_){}
 return 'unavailable';
}
function showReaderAccess(access){
 readerAccess=access;
 const gate=$('reader-gate'),books=$('reader-available-books'),message=$('reader-access-message'),retry=$('reader-access-retry');
 if(gate)gate.hidden=access==='active';
 if(books)books.hidden=access!=='active';
 if(retry)retry.hidden=access!=='unavailable';
 if(message)message.textContent=access==='checking'?'Checking your free library access…':
  access==='unavailable'?'We could not check your existing library access. Try again; you do not need to register again. Published Report articles are still available.':
  access==='signed-out'?'Already registered? Request a fresh email sign-in link to recover your existing access.':'';
}

function readCheckpoint(book){
 try{const p=JSON.parse(readStorage(progressKey(book))||'null');if(p&&Number.isFinite(p.part)&&p.part>=0)return p;}catch(_){}
 const part=Number(readStorage('gravity_reader_progress_'+book));
 return Number.isFinite(part)&&readStorage('gravity_reader_progress_'+book)!==null?{part,seconds:0}:null;
}
function formatTime(seconds){seconds=Math.max(0,Math.floor(Number(seconds)||0));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
function currentTime(){
 if(sourceNode&&audioCtx&&audioCtx.state!=='closed')
   return Math.max(0,Math.min(partDuration||Infinity,sourceOffset+Math.max(0,audioCtx.currentTime-sourceStartedAt)));
 return Math.max(0,playedSeconds);
}
function showPosition(){
 const seek=$('reader-seek'),clock=$('reader-time');
 if(!seek||!clock)return;
 const now=currentTime(),max=Math.max(0,partDuration||0);
 seek.disabled=!max||!chunks.length;
 seek.max=String(Math.max(1,Math.round(max*10)));seek.step='1';
 if(!seek.matches(':active'))seek.value=String(Math.min(Math.round(now*10),Number(seek.max)));
 clock.textContent=formatTime(now)+' / '+(max?formatTime(max):'Audio loads when you press Play');
}
function saveCheckpoint(){
 if(!savingAllowed||!current||!chunks.length)return;
 const part=Math.max(0,Math.min(chunks.length-1,idx));
 const seconds=partDuration?Math.min(currentTime(),partDuration):playedSeconds;
 writeStorage(progressKey(current),JSON.stringify({part,seconds:Number(Math.max(0,seconds).toFixed(1)),updatedAt:new Date().toISOString(),totalParts:chunks.length,layout:currentLayout}));
 writeStorage('gravity_reader_progress_'+current,String(part));
 writeStorage(LASTBOOK,current);
}
function storePrefs(){
 const prefs={skipFront:$('reader-skip-front')?.checked!==false,continuous:$('reader-continuous')?.checked!==false,volume:Number($('reader-volume')?.value??100),bass:Number($('reader-bass')?.value??0),treble:Number($('reader-treble')?.value??0),keepAwake:$('reader-keep-awake')?.checked!==false,voice:$('reader-voice')?.value||'gravity',speed:$('reader-speed')?.value||'0.98'};
 writeStorage(PREFS,JSON.stringify(prefs));
}
function wakeMessage(message){
 const info=$('reader-awake-status');if(info)info.textContent=message;
}
function releaseScreenWake(){
 wakeRequestGeneration++;
 const held=wakeSentinel;wakeSentinel=null;
 if(held)held.release().catch(()=>{});
 if($('reader-keep-awake')?.checked===false)wakeMessage('Screen wake lock is off.');
 else wakeMessage('Screen wake lock is inactive while not listening.');
}
async function holdScreenWake(){
 if(!$('reader-keep-awake')?.checked||!playing||document.hidden)return;
 if(wakeSentinel)return;
 if(!navigator.wakeLock||typeof navigator.wakeLock.request!=='function'){
   wakeMessage('This browser cannot prevent screen sleep. Keep your device awake manually.');
   return;
 }
 const generation=++wakeRequestGeneration;
 try{
   const held=await navigator.wakeLock.request('screen');
   if(generation!==wakeRequestGeneration||!playing||document.hidden||!$('reader-keep-awake')?.checked){
     held.release().catch(()=>{});
     return;
   }
   wakeSentinel=held;wakeMessage('Screen kept awake while listening. This may increase battery use.');
   held.addEventListener('release',()=>{
     if(wakeSentinel===held){
       wakeSentinel=null;
       wakeMessage(document.hidden?'Screen wake lock released while this tab is hidden.':'Screen wake lock was released by the device.');
     }
   });
 }catch(error){
   if(generation===wakeRequestGeneration){
     wakeMessage('Screen wake lock not allowed by this browser or device. Check your screen timeout setting.');
   }
 }
}
function mainContentOffset(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n');
 // Recognize actual standalone narrative headings, rather than TOC entries with page numbers.
 const toc=lines.findIndex((line,i)=>i<550&&/^(?:table of contents|contents)(?:\s*[-—]\s*continued)?\s*$/i.test(line.trim()));
 const copyright=lines.findIndex((line,i)=>i<160&&/copyright/i.test(line.trim()));
 const earliest=Math.max(0,toc>=0?toc+3:copyright>=0?copyright+3:0);
 const heading=/^(?:introduction|foreword|prologue|preface|author['’]s note|chapter\s+(?:1|one)|part\s+(?:i|1|one)|how to use (?:this|the) (?:book|workbook|library)|chapter 1\s*[-—:]\s*[^.]+)$/i;
 for(let i=earliest;i<Math.min(lines.length,1500);i++){
   if(!heading.test(lines[i].trim()))continue;
   // Genuine chapter/narrative headings are followed by prose, not rows of a contents list.
   const next=lines.slice(i+1,i+12).map(x=>x.trim()).filter(Boolean);
   // Do not confuse a TOC entry ("Chapter 1 — ...") with the actual chapter:
   // within a contents list, its next line is typically another chapter/part.
   const followsAnotherEntry=/^(?:chapter\s+\d+|part\s+(?:[ivx]+|\d+|one|two|three)|quiet mirror|appendix\s+|contents|conclusion\b|about\b|selected notes\b)/i.test(next[0]||'');
   if(followsAnotherEntry)continue;
   const isNarrative=line=>line.length>=48&&
      !/\.{3,}\s*\d+\s*$/.test(line)&&
      !/^(?:chapter\s+\d+|part\s+|quiet mirror|appendix\s+|contents|conclusion\b|about\b|selected notes\b|[\d.]+\s+[A-Z])/i.test(line);
   const hasProse=next.slice(0,9).some(isNarrative);
   if(!hasProse)continue;
   return lines.slice(0,i).join('\n').length+1;
 }
 // Volumes built as procedural libraries may begin with SOP IDs rather than
 // chapters or narrative introductions. Skip their TOC by finding the first
 // actual controlled procedure heading (not the "V3-001 - ..." contents row).
 const firstSop=lines.findIndex((line,i)=>i>toc&&i<1800&&/^V3-001\s*\|\s*[^\n]+$/.test(line.trim()));
 if(firstSop>toc)return lines.slice(0,firstSop).join('\n').length+1;
 return 0;
}

const $=id=>document.getElementById(id);
const status=t=>{const el=$('reader-status');if(el)el.textContent=t;};
// Dedicated Pause control: the Play button never turns into a second Pause.
function updateTransport(){
 const play=$('reader-play'),pauseButton=$('reader-pause'),download=$('reader-download-audio'),ready=$('reader-download-ready');
 if(play){
   play.textContent=paused?'Resume':playing?(audioStarted?'Playing…':'Loading audio…'):'Play';
   play.disabled=playing||!chunks.length;
   play.setAttribute('aria-label',paused?'Resume book narration':playing?(audioStarted?'Narration playing':'Narration loading'):'Play book narration');
 }
 if(pauseButton)pauseButton.disabled=!playing;
 if(download){
   const isReport=!!catalog.find(book=>book.id===current&&book.kind==='report');
   download.hidden=!isReport;
   download.disabled=!isReport||!chunks.length||playing||paused||articleAudioExporting;
 }
 if(ready){ready.hidden=!catalog.find(book=>book.id===current&&book.kind==='report')||!articleDownloadUrl;}
}

function isReaderBoilerplate(t){
  t=String(t||'').trim();
  if(!t)return false;
  if(/^PAGE\s+\d+\s*$/i.test(t)||/^\d+\s*$/.test(t))return true;
  if(/^GRAVITY\s*[|•]\s*\d+\s*$/i.test(t))return true;
  if(/^GRAVITY\s*[•|]\s*THE RESTAURANT LEADERSHIP SYSTEM\s*$/i.test(t))return true;
  if(/^THE GRAVITY RESTAURANT LEADERSHIP SYSTEM\s*[•|]\s*(?:PAGE\s*)?\d+\s*$/i.test(t))return true;
  if(/^THE GRAVITY SYSTEM\s*(?:[|•]\s*THOMAS MONROE BOOKS\s*)?(?:[|•]\s*)?(?:PAGE\s*)?\d+\s*$/i.test(t))return true;
  if(/^THE GRAVITY SYSTEM\s+\d+\s+THOMAS MONROE BOOKS\s*$/i.test(t))return true;
  if(/^\d+\s+THE GRAVITY SYSTEM(?:\s*[|•]\s*THOMAS MONROE BOOKS)?\s*$/i.test(t))return true;
  if(/^THOMAS MONROE BOOKS\s*(?:[|•]\s*)?(?:PAGE\s*)?\d+\s*$/i.test(t))return true;
  if(/^GRAVITY ELITE MASTER\s+\d+(?:\.\d+)?\s*[|•]\s*SEPTEMBER\s+20\d{2}\s*$/i.test(t))return true;
  return false;
}
function cleanReaderText(text){
  const lines=String(text||'').replace(/\r/g,'').split('\n');
  const out=[];
  for(let line of lines){
    const t=line.trim();
    if(isReaderBoilerplate(t))continue;
    out.push(line.replace(/[ \t]+$/,''));
  }
  return out.join('\n').replace(/\n{4,}/g,'\n\n\n').trim();
}

function chunkText(text,max=2200){
  const paras=cleanReaderText(text).split(/\n\s*\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
  const out=[];let cur='';
  for(const p of paras){
    if((cur+'\n\n'+p).length<=max){cur+=(cur?'\n\n':'')+p;continue;}
    if(cur)out.push(cur);cur='';
    if(p.length<=max){cur=p;continue;}
    const sent=p.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[p];
    for(const x of sent){
      if((cur+' '+x).length>max){if(cur)out.push(cur.trim());cur=x.trim();}
      else cur+=(cur?' ':'')+x.trim();
    }
  }
  if(cur)out.push(cur);
  return out.flatMap(part=>{const pieces=[];while(part.length>max){let cut=part.lastIndexOf(' ',max);if(cut<1)cut=max;pieces.push(part.slice(0,cut));part=part.slice(cut).trimStart()}if(part)pieces.push(part);return pieces});
}

// Keep the original section boundaries except its first, which is split at a
// clean sentence or word boundary. Existing checkpoints can stay on v2 layout.
function splitOpeningParts(parts){
 const first=parts[0]||'';
 if(first.length<=650)return parts.slice();
 const opening=first.slice(0,650);
 let cut=0;
 for(const match of opening.matchAll(/[.!?]["'”’)]*\s+|\n\n/g)){
   const end=match.index+match[0].length;
   if(end>=400)cut=end;
 }
 if(!cut){const space=opening.lastIndexOf(' ');cut=space>=400?space:650;}
 // Word breaks are normally available; do not split a long unbroken token.
 if(cut===650&&/\S/.test(first[649]||'')&&/\S/.test(first[650]||''))return parts.slice();
 const a=first.slice(0,cut).trim(),b=first.slice(cut).trim();
 return a&&b?[a,b,...parts.slice(1)]:parts.slice();
}
// v2 starts with at most two sentences / 200 characters, followed by a
// short bridge. That gives the next prefetch time before the long regular parts.
// Keep this deterministic algorithm identical in the Reader and voice auth.
function splitFastOpeningParts(parts){
 const first=parts[0]||'';
 if(!first)return parts.slice();
 function boundary(text,limit,maxSentences){
   const window=text.slice(0,limit+1);
   let cut=0,count=0;
   for(const match of window.matchAll(/[.!?]["'”’)]*(?=\s|$)/g)){
     const end=match.index+match[0].length;
     if(end>limit)break;
     cut=end;
     if(++count===maxSentences)break;
   }
   if(cut)return cut;
   const space=window.lastIndexOf(' ',limit);
   return space>0?space:limit;
 }
 const cut=first.length<=200?first.length:boundary(first,200,2);
 const opening=first.slice(0,cut).trim();
 let rest=first.slice(cut).trim(),tail=parts.slice(1);
 // A naturally short title/heading may already be its own part. Split the
 // following long part too, so the very short opener has a manageable bridge.
 if(!rest){rest=tail.shift()||'';}
 if(!rest)return [opening,...tail];
 if(rest.length<=500)return [opening,rest,...tail];
 const bridgeCut=boundary(rest,500,Infinity);
 return [opening,rest.slice(0,bridgeCut).trim(),rest.slice(bridgeCut).trim(),...tail].filter(Boolean);
}
function readerLayout(saved){
 if(!saved||saved.layout==='fast-opening-v2')return 'fast-opening-v2';
 return saved.layout==='fast-opening-v1'?'fast-opening-v1':'legacy-v2';
}
function useReaderLayout(layout){
 currentLayout=layout;
 const split=layout==='fast-opening-v2'?splitFastOpeningParts:layout==='fast-opening-v1'?splitOpeningParts:parts=>parts.slice();
 const front=split(baseFront),body=split(baseBody);
 chunks=[...front,...body];contentPart=front.length;
}

async function hash(s){
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function finishActive(result='interrupted'){
 if(activeResolve){const resolve=activeResolve;activeResolve=null;resolve(result);}
}
function unlockNeuralAudio(){
 const C=window.AudioContext||window.webkitAudioContext;
 if(!C)return false;
 try{
  if(!audioCtx||audioCtx.state==='closed'){
    audioCtx=new C();
    gainNode=audioCtx.createGain();
    bassNode=audioCtx.createBiquadFilter();bassNode.type='lowshelf';bassNode.frequency.value=180;
    trebleNode=audioCtx.createBiquadFilter();trebleNode.type='highshelf';trebleNode.frequency.value=3200;
    bassNode.connect(trebleNode);trebleNode.connect(gainNode);gainNode.connect(audioCtx.destination);
    gainNode.gain.value=Number($('reader-volume')?.value??100)/100;
    bassNode.gain.value=Number($('reader-bass')?.value??0);
    trebleNode.gain.value=Number($('reader-treble')?.value??0);
  }
  if(audioCtx.state!=='running'&&!resumeAttempt){
    // Start inside the user's click, even when the narration needs a network request.
    const ctx=audioCtx;
    const attempt=Promise.resolve(ctx.resume()).then(()=>ctx.state==='running',()=>false);
    resumeAttempt=attempt;
    attempt.then(()=>{if(resumeAttempt===attempt)resumeAttempt=null;});
  }
  return true;
 }catch(_){return false;}
}
async function waitForAudioContext(token){
 const ctx=audioCtx;
 if(ctx?.state==='running')return true;
 if(!ctx||!unlockNeuralAudio())throw new Error('Audio output is unavailable');
 let timer;
 try{
   const running=await Promise.race([resumeAttempt||Promise.resolve(ctx.state==='running'),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),5000);})]);
   if(token!==runToken)return false;
   if(!running||ctx.state!=='running'){
     // Discard a blocked context so the next Play click creates a fresh one.
     if(audioCtx===ctx){audioCtx=null;resumeAttempt=null;try{Promise.resolve(ctx.close()).catch(()=>{});}catch(_){}}
     throw new Error('Audio output could not start. Press Play again to reconnect your speakers');
   }
   return true;
 }finally{clearTimeout(timer);}
}
// A dedicated prerecorded Reader status phrase provides immediate feedback without a
// separate TTS request. It uses the Reader's independent volume/EQ.
function preloadWaitCue(){
 if(waitCueBytes)return Promise.resolve(waitCueBytes);
 if(!waitCuePromise){
   waitCuePromise=fetch(WAIT_CUE_PATH,{cache:'force-cache'}).then(async r=>{
     if(!r.ok)throw new Error('Waiting clip unavailable');
     const encoded=(await r.text()).trim();
     if(!encoded||encoded.length>350000)throw new Error('Invalid waiting clip');
     const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer;
     if(!bytes.byteLength||bytes.byteLength>256*1024)throw new Error('Invalid waiting clip');
     waitCueBytes=bytes;return bytes;
   }).catch(()=>null).finally(()=>{waitCuePromise=null;});
 }
 return waitCuePromise;
}
function stopWaitCue(){
 waitCueGeneration++;
 clearTimeout(waitCueTimer);waitCueTimer=null;
 if(waitCueSource){
   const source=waitCueSource;waitCueSource=null;source.onended=null;
   try{source.stop(0);}catch(_){}
   try{source.disconnect();}catch(_){}
 }
}
function scheduleWaitCue(token){
 stopWaitCue();
 const generation=waitCueGeneration;
 waitCueTimer=setTimeout(async()=>{
   waitCueTimer=null;
   const stillWaiting=()=>generation===waitCueGeneration&&token===runToken&&playing&&!paused&&!audioStarted&&!sourceNode&&audioCtx?.state==='running';
   if(!stillWaiting())return;
   try{
     const bytes=waitCueBytes||await preloadWaitCue();
     if(!bytes||!stillWaiting())return;
     const ctx=audioCtx,buffer=await ctx.decodeAudioData(bytes.slice(0));
     if(!stillWaiting()||ctx!==audioCtx||!Number.isFinite(buffer.duration)||buffer.duration<=0)return;
     const source=ctx.createBufferSource();
     waitCueSource=source;source.buffer=buffer;source.connect(bassNode||gainNode||ctx.destination);
     source.onended=()=>{if(waitCueSource===source)waitCueSource=null;try{source.disconnect();}catch(_){}};
     source.start(0);
     status(WAIT_CUE_TEXT);
   }catch(_){/* A missing or blocked cue must not prevent the actual narration. */}
 },1500);
}
function stopNeuralSource(){
 if(sourceNode){
  try{sourceNode.onended=null;sourceNode.stop(0)}catch(_){}
  try{sourceNode.disconnect()}catch(_){}
  sourceNode=null;
 }
 finishActive('interrupted');
}
async function playDecodedAudio(buffer,token){
 if(token!==runToken)return 'interrupted';
 if(!Number.isFinite(buffer.duration)||buffer.duration<=0)throw new Error('Narration contains no playable audio');
 if(!await waitForAudioContext(token)||token!==runToken)return 'interrupted';
 const offset=Math.min(Math.max(0,playedSeconds),Math.max(0,buffer.duration-.005));
 partDuration=buffer.duration;
 if(offset>=buffer.duration-.02){showPosition();return 'ended';}
 return new Promise((resolve,reject)=>{
  let watch=null,source=null,done=false;
  const ctx=audioCtx;
  const settle=(result,error)=>{
    if(done)return;
    done=true;clearInterval(watch);
    if(source){source.onended=null;try{source.stop(0)}catch(_){}try{source.disconnect()}catch(_){}}
    if(sourceNode===source)sourceNode=null;
    if(activeResolve===settle)activeResolve=null;
    audioStarted=false;
    if(error)reject(error);else resolve(result);
  };
  try{
   activeResolve=settle;
   sourceOffset=offset;sourceStartedAt=ctx.currentTime;
   source=ctx.createBufferSource();sourceNode=source;
   source.buffer=buffer;source.connect(bassNode||gainNode||ctx.destination);
   source.onended=()=>{
     if(sourceNode!==source)return;
     playedSeconds=buffer.duration;
     settle('ended');showPosition();
   };
   stopWaitCue();
   source.start(0,offset);
   const startedAt=Date.now();
   let lastClock=ctx.currentTime,lastAdvance=startedAt;
   // A successful source.start() only schedules playback. Confirm the audio
   // context clock is advancing before presenting "Playing".
   watch=setInterval(()=>{
     if(token!==runToken||sourceNode!==source){settle('interrupted');return;}
     const now=Date.now();
     if(ctx.state==='running'&&ctx.currentTime>lastClock){
       lastClock=ctx.currentTime;lastAdvance=now;
       if(!audioStarted){
         audioStarted=true;updateTransport();
         status('Reading with '+(voiceNames[$('reader-voice').value]||voiceNames.gravity)+' AI-generated voice.');
          maybePrepareNextPart();
       }
     }else if(now-lastAdvance>=5000){
       playedSeconds=currentTime();
       settle('interrupted',new Error('Audio output stopped advancing. Press Play to reconnect'));
       if(audioCtx===ctx){audioCtx=null;resumeAttempt=null;try{Promise.resolve(ctx.close()).catch(()=>{});}catch(_){}}
       return;
     }
   },100);
   showPosition();
  }catch(err){settle('interrupted',err);}
 });
}
// A publisher-generated, text-hash-addressed opening costs no TTS credits on
// Play. Use only the exact approved voice/speed/source/text; missing or stale
// data falls back to the existing authenticated narration request.
const openingRequests=new Map(),badOpenings=new Set();
async function publishedOpening(text,voice,speed,readerSource){
 const manifest=window.GRAVITY_READER_OPENINGS;
 if(voice!=='gravity'||Number(speed)!==.98||manifest?.version!=='fast-opening-v2'||manifest.voice!==voice||manifest.speed!==.98||!/^gravity-report-[a-z0-9-]{1,120}$/.test(readerSource))return null;
 const entries=manifest.entries?.[readerSource];if(!Array.isArray(entries))return null;
 const textHash=await hash(String(text).trim());const entry=entries.find(x=>x.textHash===textHash&&/^[a-f0-9]{64}$/.test(x.audioHash)&&Number.isInteger(x.bytes)&&x.bytes>=1000&&x.bytes<=512*1024);
 if(!entry)return null;
 const key=readerSource+'/'+textHash+'.'+entry.audioHash.slice(0,16);
 if(badOpenings.has(key))return null;
 if(openingRequests.has(key))return openingRequests.get(key);
 const promise=(async()=>{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
   try{
    const r=await fetch('/assets/audio/reader-openings/'+key+'.mp3',{cache:'force-cache',credentials:'same-origin',signal:controller.signal});
    if(!r.ok||r.redirected||!/^audio\//i.test(r.headers.get('content-type')||''))return null;
    const blob=await r.blob();if(blob.size!==entry.bytes)return null;
    const bytes=await blob.arrayBuffer();const digest=await crypto.subtle.digest('SHA-256',bytes);
    const actual=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
    return actual===entry.audioHash?{blob,openingKey:key}:null;
   }catch(_){return null;}finally{clearTimeout(timer);}
 })();
 openingRequests.set(key,promise);
 // A small in-memory limit retains at most four short clips. The browser's
 // ordinary static asset cache can still serve other previously visited clips.
 while(openingRequests.size>4)openingRequests.delete(openingRequests.keys().next().value);
 return promise;
}
function preloadPublishedOpening(){
 if(!chunks[idx]||!current)return;
 // Only an existing, verified static asset is requested; never speculate with TTS.
 publishedOpening(chunks[idx],$('reader-voice')?.value,Number($('reader-speed')?.value)||.98,current).catch(()=>{});
}
async function getNarrationBlob(text,voice,speed,readerSource){
 const pendingKey=JSON.stringify([readerSource,voice,speed,text]);
 if(lastNarration?.key===pendingKey)return lastNarration.value;
 if(pendingNarration.has(pendingKey))return pendingNarration.get(pendingKey);
 const pending=(async()=>{
   const opening=await publishedOpening(text,voice,speed,readerSource);if(opening)return opening;
   const key=await hash(voice+'|'+speed+'|'+text);
   const fake=new Request(location.origin+'/__gravity_voice_cache__/'+key+'.mp3');
   let cache=null;
   if('caches' in window){
     try{cache=await caches.open('gravity-neural-voice-v2');const hit=await cache.match(fake);if(hit)return {blob:await hit.blob(),cache,fake};}catch(_){cache=null;}
   }
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),60000);
   try{
     const r=await fetch('/.netlify/functions/gravity-tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,voice,speed,readerSource}),signal:controller.signal});
     if(!r.ok){let detail='';try{detail=(await r.json()).error||''}catch(_){detail=await r.text().catch(()=> '')}throw new Error(detail||('TTS HTTP '+r.status));}
     const ct=(r.headers.get('content-type')||'').toLowerCase();if(!ct.includes('audio'))throw new Error('TTS did not return audio');
     const blob=await r.blob();
     if(!blob.size)throw new Error('Narration service returned empty audio');
     // Retain a completed request even if the listener has clicked Stop.
     if(cache){try{await cache.put(fake,new Response(blob,{headers:{'Content-Type':'audio/mpeg'}}))}catch(_){}}
     return {blob,cache,fake};
   }catch(error){
     if(controller.signal.aborted)throw new Error('Narration request timed out. Press Play to try again');
     throw error;
   }finally{clearTimeout(timer);}
 })();
 pendingNarration.set(pendingKey,pending);
 try{const value=await pending;lastNarration={key:pendingKey,value};return value;}finally{if(pendingNarration.get(pendingKey)===pending)pendingNarration.delete(pendingKey);}
}
function maybePrepareNextPart(){
 if(!playing||!audioStarted||!$('reader-continuous')?.checked||idx+1>=chunks.length||nextPrep)return;
 // Start when actual playback is confirmed, not just near the end. Existing
 // hardStop/runToken invalidation prevents stale work from reaching playback.
 const token=runToken,part=idx+1,readerSource=current,voice=$('reader-voice').value,speed=Number($('reader-speed').value)||.98;
 const promise=getNarrationBlob(chunks[part],voice,speed,readerSource);
 // A failed prefetch is reported when that part is reached. Never silently
 // purchase a retry; the user can press Play to try again.
 promise.catch(()=>{});
 nextPrep={token,part,readerSource,voice,speed,promise};
}
async function neural(text,token){
 mode='neural';
 audioStarted=false;updateTransport();
 status('Preparing narration · part '+(idx+1)+' of '+chunks.length+'… New audio may take a moment.');
 if(!await waitForAudioContext(token)||token!==runToken)return 'interrupted';
 let buffer=decodedForPart===idx?decodedBuffer:null;
 if(!buffer){
   const voice=$('reader-voice').value,speed=Number($('reader-speed').value)||.98;
   const prepared=nextPrep&&nextPrep.token===token&&nextPrep.part===idx&&nextPrep.readerSource===current&&nextPrep.voice===voice&&nextPrep.speed===speed?nextPrep:null;
   if(prepared)nextPrep=null;
   const {blob,cache,fake,openingKey}=await (prepared?prepared.promise:getNarrationBlob(text,voice,speed,current));
   if(token!==runToken)return 'interrupted';
   const raw=await blob.arrayBuffer();
   if(token!==runToken)return 'interrupted';
   try{buffer=await audioCtx.decodeAudioData(raw.slice(0));}
   catch(error){
     if(lastNarration?.value.blob===blob)lastNarration=null;
     if(openingKey){badOpenings.add(openingKey);openingRequests.delete(openingKey);}
     if(cache){try{await cache.delete(fake)}catch(_){}}
     throw new Error('Narration could not be decoded. Press Play to request it again');
   }
   if(token!==runToken)return 'interrupted';
   decodedBuffer=buffer;decodedForPart=idx;
 }
 status('Starting audio output…');
 return playDecodedAudio(buffer,token);
}
async function requestArticleAudio(text,voice,speed){
 const opening=await publishedOpening(text,voice,speed,current);if(opening)return opening.blob;
 const key=await hash(voice+'|'+speed+'|'+text);
 const cacheRequest=new Request(location.origin+'/__gravity_voice_cache__/'+key+'.mp3');
 let blob=null,cache=null;
 if('caches' in window){
  try{cache=await caches.open('gravity-neural-voice-v2');const hit=await cache.match(cacheRequest);if(hit)blob=await hit.blob();}catch(_){cache=null;}
 }
 if(!blob){
  const response=await fetch('/.netlify/functions/gravity-tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,voice,speed,readerSource:current})});
  if(!response.ok){let detail='';try{detail=(await response.json()).error||''}catch(_){detail=''}throw new Error(detail||'Gravity narration is temporarily unavailable.');}
  const contentType=(response.headers.get('content-type')||'').toLowerCase();
  if(!contentType.includes('audio'))throw new Error('Gravity Reader did not return audio.');
  blob=await response.blob();
  if(cache){try{await cache.put(cacheRequest,new Response(blob,{headers:{'Content-Type':'audio/mpeg'}}));}catch(_){}}
 }
 return blob;
}
function mp3Frames(bytes){
 let start=0,end=bytes.length;
 if(bytes.length>=10&&bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33){
  const size=((bytes[6]&0x7f)<<21)|((bytes[7]&0x7f)<<14)|((bytes[8]&0x7f)<<7)|(bytes[9]&0x7f);
  start=Math.min(bytes.length,10+size+((bytes[5]&0x10)?10:0));
 }
 if(end-start>=128&&bytes[end-128]===0x54&&bytes[end-127]===0x41&&bytes[end-126]===0x47)end-=128;
 return bytes.subarray(start,end);
}
async function downloadArticleAudio(){
 if(articleAudioExporting||playing||paused)return;
 const article=catalog.find(book=>book.id===current&&book.kind==='report');
 if(!article||!chunks.length)return;
 const token=++articleExportToken,bookId=current;
 const voice=$('reader-voice').value||'gravity',speed=Number($('reader-speed').value)||.98;
 articleAudioExporting=true;updateTransport();
 const frames=[];
 try{
  for(let part=0;part<chunks.length;part++){
   status('Preparing article audio · part '+(part+1)+' of '+chunks.length+'…');
   const audio=await requestArticleAudio(chunks[part],voice,speed);
   if(token!==articleExportToken||current!==bookId)return;
   const data=mp3Frames(new Uint8Array(await audio.arrayBuffer()));
   if(!data.length)throw new Error('A narration segment was empty.');
   frames.push(data);
  }
  const file=new Blob(frames,{type:'audio/mpeg'});
  if(!file.size)throw new Error('No narration audio was created.');
  const baseName=article.title.replace(/^Issue\s+\d+\s*[·•-]\s*/,'').normalize('NFKD').replace(/[^a-zA-Z0-9\s-]/g,'').trim().replace(/\s+/g,'-').toLowerCase().slice(0,80)||'article';
  articleDownloadName='Gravity-Report-'+baseName+'-'+voice+'.mp3';
  if(articleDownloadUrl)URL.revokeObjectURL(articleDownloadUrl);
  articleDownloadUrl=URL.createObjectURL(file);
  const ready=$('reader-download-ready');
  ready.href=articleDownloadUrl;ready.download=articleDownloadName;ready.hidden=false;
  // Attempt the one-click download. The visible link remains as a reliable fallback
  // in browsers that do not allow downloads after asynchronous generation.
  ready.click();
  status('Article narration is ready as an MP3. If it did not download automatically, use the Download MP3 link below.');
 }catch(error){
  if(token===articleExportToken)status('Audio download failed. '+(error?.message||'Please try again.'));
 }finally{
  if(token===articleExportToken){articleAudioExporting=false;updateTransport();}
 }
}
function paint(){
 const book=catalog.find(x=>x.id===current);
 $('reader-book-title').textContent=book?.title||'Choose a book';
 $('reader-text').textContent=chunks[idx]||'';
 $('reader-part').textContent=chunks.length?`Part ${idx+1} of ${chunks.length}`:'—';
 $('reader-percent').textContent=chunks.length?Math.round((idx+1)/chunks.length*100)+'%':'0%';
 $('reader-prev').disabled=idx<=0;
 $('reader-next').disabled=idx>=chunks.length-1;
 updateTransport();
 showPosition();
}
function hardStop(message){
 saveCheckpoint();
 runToken++;playing=false;paused=false;loopActive=false;audioStarted=false;nextPrep=null;stopWaitCue();
 releaseScreenWake();
 // Store the playback location BEFORE stopping the WebAudio source.
 playedSeconds=currentTime();
 stopNeuralSource();
 updateTransport();
 mode='';showPosition();
 if(message)status(message);
}
function applyPart(part,seconds=0){
 idx=Math.max(0,Math.min(chunks.length-1,part));
 playedSeconds=Math.max(0,Number(seconds)||0);partDuration=0;
 decodedBuffer=null;decodedForPart=-1;
 paint();saveCheckpoint();preloadPublishedOpening();
}
async function loadBook(id){
 articleExportToken++;articleAudioExporting=false;
 if(articleDownloadUrl){URL.revokeObjectURL(articleDownloadUrl);articleDownloadUrl=null;articleDownloadName='';}
 hardStop();
 const token=++loadToken;
 savingAllowed=false;current=id;chunks=[];baseFront=[];baseBody=[];idx=0;playedSeconds=0;partDuration=0;contentPart=0;decodedBuffer=null;decodedForPart=-1;
 paint();
 const book=catalog.find(x=>x.id===id);
 if(!book){status('Choose a book to begin.');return;}
 status('Loading '+book.title+'…');
 let r;try{r=await fetch(book.text+(book.text.includes('?')?'&':'?')+'v=20261028-report-reader',{cache:'no-store'});}
 catch(_){if(token===loadToken)status('This book could not be loaded. Check your connection and try again.');return;}
 if(token!==loadToken)return;
 if(book.kind!=='report'&&r.redirected&&new URL(r.url).pathname==='/register'){
  try{localStorage.removeItem(REG)}catch(_){}
  lockReaderBooks('signed-out');
  status('Your Book Reader session has expired. Request a fresh email sign-in link; your saved place is kept on this browser.');
  return;
 }
 if(!r.ok || !/^text\/plain(?:;|$)/i.test(r.headers.get('Content-Type')||'')){
  if(book.kind!=='report'){
   const access=await checkReaderAccess();
   if(token!==loadToken)return;
   if(access!=='active')lockReaderBooks(access);
  }
  status('This title could not be loaded. '+(readerAccess==='signed-out'&&book.kind!=='report'?'Request a fresh sign-in link.':'Try again shortly.'));
  return;
 }
 let text=await r.text();if(token!==loadToken)return;
 const mainStart=book.kind==='report'?0:mainContentOffset(text);
 baseFront=mainStart>0?chunkText(text.slice(0,mainStart)):[];
 baseBody=mainStart>0?chunkText(text.slice(mainStart)):chunkText(text);
 const saved=readCheckpoint(id);
 useReaderLayout(readerLayout(saved));
 if(!chunks.length){status('This book has no readable text.');return;}
 if(saved){
   idx=Math.max(0,Math.min(chunks.length-1,Number(saved.part)||0));
   playedSeconds=Math.max(0,Number(saved.seconds)||0);
 }else if($('reader-skip-front')?.checked&&contentPart>0){
   idx=contentPart;playedSeconds=0;
 }else{idx=0;playedSeconds=0;}
 savingAllowed=true;
 paint();saveCheckpoint();preloadPublishedOpening();
 const msg=saved?`Resumed at Part ${idx+1}, ${formatTime(playedSeconds)}. Press Play to continue.`:
  contentPart&&idx===contentPart?'Front matter skipped. Press Play for the book content.':'Ready. Press Play to begin.';
 status(msg);
 const note=$('reader-saved');if(note)note.textContent='Last place saved on this browser: Part '+(idx+1)+' of '+chunks.length+(saved?', '+formatTime(playedSeconds):'')+'.';
}
async function runReader(){
 if(loopActive||!chunks.length)return;
 if(!unlockNeuralAudio()){status('Your browser does not support Gravity neural audio.');return;}
 loopActive=true;const token=++runToken;playing=true;paused=false;audioStarted=false;
 holdScreenWake();
 updateTransport();
 status('Preparing narration…');
 scheduleWaitCue(token);
 while(token===runToken&&playing&&idx<chunks.length){
  try{
   const finished=await neural(chunks[idx],token);
   if(token!==runToken||finished!=='ended'||!playing)break;
  }catch(e){
   if(token!==runToken)break;
   console.warn('Gravity Reader neural voice unavailable:',e);
   playing=false;paused=false;audioStarted=false;updateTransport();releaseScreenWake();
   status('Neural voice is unavailable. '+(e?.message||'Please try again')+'. No device voice was substituted.');
   saveCheckpoint();break;
  }
  if(idx<chunks.length-1){
   // Save the NEXT part before requesting its audio, avoiding repeats when reopening.
   idx++;playedSeconds=0;partDuration=0;decodedBuffer=null;decodedForPart=-1;paint();saveCheckpoint();
   if(!$('reader-continuous')?.checked){
     playing=false;paused=false;updateTransport();releaseScreenWake();
     status('Part completed. Press Play to continue with Part '+(idx+1)+'.');
     break;
   }
  }else{
   playing=false;paused=false;updateTransport();releaseScreenWake();
   status('End of book. Your listening position is saved.');
   saveCheckpoint();break;
  }
 }
 if(token===runToken){stopWaitCue();nextPrep=null;loopActive=false;}
}
function pause(){
 if(!playing)return;
 // Stop the source, preserve the decoded buffer and position, and invalidate
 // pending work. Resume starts a fresh source at that exact position.
 hardStop();
 paused=true;updateTransport();status('Paused at '+formatTime(playedSeconds)+'.');
 showPosition();
}
function resume(){
 if(paused){paused=false;updateTransport();}
 runReader();
}
function seekWithinPart(seconds){
 if(!chunks.length)return;
 const wasPlaying=playing;
 hardStop();
 playedSeconds=Math.max(0,partDuration?Math.min(partDuration-.01,Number(seconds)||0):Number(seconds)||0);
 // Preserve decoded audio and its known duration so seeking never makes an extra TTS request.
 saveCheckpoint();showPosition();
 if(wasPlaying)runReader();
 else status('Position set to '+formatTime(playedSeconds)+'. Press Play to continue.');
}
function jumpPart(to,keepPlaying=true){
 if(!chunks.length)return;
 const wasPlaying=playing;
 hardStop();
 applyPart(to,0);
 if(wasPlaying&&keepPlaying)runReader();
 else status('Moved to Part '+(idx+1)+'. Press Play to continue.');
}
function skipFrontMatter(){
 if(!chunks.length)return;
 if(!contentPart){status('No separate copyright/contents section was identified for this book.');return;}
 jumpPart(contentPart);
 status('Skipped to book content, Part '+(idx+1)+'.');
}
function tick(){
 if(!chunks.length)return;
 showPosition();
 if(playing){
   saveCheckpoint();
   if(sleepAt&&Date.now()>=sleepAt){
     sleepAt=0;if($('reader-sleep'))$('reader-sleep').value='0';
     hardStop('Sleep timer finished. Your place has been saved.');
   }else maybePrepareNextPart();
 }
}
setInterval(tick,1000);
window.addEventListener('pagehide',()=>{saveCheckpoint();releaseScreenWake();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){saveCheckpoint();releaseScreenWake();}
 else if(playing)holdScreenWake();
});

function updateBookButtons(){
  const box=$('reader-book-buttons');if(!box)return;
  box.querySelectorAll('button[data-book-id]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.bookId===current));
  });
}
function renderBookButtons(){
  const box=$('reader-book-buttons'),panel=$('reader-available-books');if(!box||!panel)return;
  box.replaceChildren();
  for(const book of catalog.filter(b=>b.kind!=='report')){
    const button=document.createElement('button');
    button.type='button';button.dataset.bookId=book.id;button.textContent=book.title;
    button.setAttribute('aria-pressed','false');
    button.onclick=async()=>{
      const sel=$('reader-book');if(sel)sel.value=book.id;
      await loadBook(book.id);
      updateBookButtons();
      panel.open=false;
    };
    box.appendChild(button);
  }
  const summary=panel.querySelector('summary');
  if(summary)summary.textContent='Browse '+catalog.filter(b=>b.kind!=='report').length+' Gravity books — tap a title';
  if(window.matchMedia?.('(max-width:860px)').matches)panel.open=true;
  updateBookButtons();
}

function renderReportButtons(){
 const panel=$('reader-available-articles'),box=$('reader-article-buttons');
 if(!panel||!box)return;
 box.replaceChildren();
 for(const article of reportArticles){
  const button=document.createElement('button');
  button.type='button';button.dataset.bookId=article.id;button.textContent=article.title;
  button.setAttribute('aria-pressed',String(article.id===current));
  button.onclick=async()=>{
   const sel=$('reader-book');if(sel)sel.value=article.id;
   await loadBook(article.id);updateBookButtons();panel.open=false;
  };
  box.appendChild(button);
 }
 const summary=panel.querySelector('summary');
 if(summary)summary.textContent='Listen to The Gravity Report — '+reportArticles.length+' published article'+(reportArticles.length===1?'':'s');
 const status=$('reader-article-count');
 if(status)status.textContent=reportArticles.length+' published Gravity Report article'+(reportArticles.length===1?' is':'s are')+' available to listen to. New articles appear here on their scheduled release dates.';
}

function renderReaderCatalog(){
 const sel=$('reader-book');
 sel.innerHTML='<option value="">Choose a book or article…</option>'+
   '<optgroup label="Gravity Books">'+catalog.filter(b=>b.kind!=='report').map(b=>`<option value="${b.id}">${b.title}</option>`).join('')+'</optgroup>'+
   '<optgroup label="The Gravity Report — Published Articles">'+reportArticles.map(b=>`<option value="${b.id}">${b.title}</option>`).join('')+'</optgroup>';
 renderBookButtons();renderReportButtons();
}
function lockReaderBooks(access){
 showReaderAccess(access);
 catalog=reportArticles.slice();
 renderReaderCatalog();
 // loadBook has already saved and cleared the previous selection.
 if(current&&!catalog.some(b=>b.id===current)){current='';paint();}
}
async function getReaderBooks(access){
 if(access!=='active')return [];
 try{
  const r=await fetch('/assets/reader/catalog.json?v=20260923-reader2',{cache:'no-store',signal:AbortSignal.timeout(6000)});
  if(r.ok){const remote=await r.json();if(Array.isArray(remote.books)&&remote.books.length)return remote.books;}
 }catch(_){}
 return EMBEDDED_CATALOG.slice();
}
async function getReaderReports(){
 try{
  const r=await fetch('/gravity-report/articles.json',{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!r.ok)return null;
  const payload=await r.json();
  if(!Array.isArray(payload.articles))return null;
  return payload.articles.filter(a=>a.released&&/^[-a-z0-9]+$/.test(a.slug)&&Number.isInteger(a.issue)&&a.issue>0).map(a=>({
   id:'gravity-report-'+a.slug,kind:'report',
   title:a.guest?'Guest Voices · '+a.title:'Issue '+String(a.issue).padStart(2,'0')+' · '+a.title,
   text:'/gravity-report/reader-text?slug='+encodeURIComponent(a.slug),
   original:'/gravity-report/'+a.slug
  }));
 }catch(_){return null;}
}
async function init(){
 preloadWaitCue();
 showReaderAccess('checking');
 $('reader-app').hidden=false;
 const retry=$('reader-access-retry');if(retry)retry.onclick=()=>location.reload();
 // Report access does not depend on registration. Start both reads together.
 const reports=getReaderReports();
 const access=await checkReaderAccess();
 showReaderAccess(access);
 const books=await getReaderBooks(access);
 const releasedReports=await reports;
 reportArticles=releasedReports||[];
 catalog=books.concat(reportArticles);
 const sel=$('reader-book');
 renderReaderCatalog();
 if(!releasedReports){const note=$('reader-article-count');if(note)note.textContent='Articles cannot be listed right now. Try again shortly.';}
 if(!catalog.length){status(access==='active'?'No readable titles are available right now. Try again shortly.':access==='unavailable'?'Library access could not be checked. Try again shortly.':'Sign in to open books. Published Report articles are temporarily unavailable.');return;}
 let savedPrefs={};try{savedPrefs=JSON.parse(readStorage(PREFS)||'{}')||{}}catch(_){}
 $('reader-voice').value=Object.hasOwn(voiceNames,readStorage(VKEY))?readStorage(VKEY):'gravity';
 if(savedPrefs.speed&&[...$('reader-speed').options].some(o=>o.value===savedPrefs.speed))$('reader-speed').value=savedPrefs.speed;
 $('reader-skip-front').checked=savedPrefs.skipFront!==false;
 $('reader-continuous').checked=savedPrefs.continuous!==false;
 $('reader-keep-awake').checked=savedPrefs.keepAwake!==false;
 wakeMessage('Screen wake lock activates only during playback, if supported.');
 $('reader-volume').value=String(Math.max(0,Math.min(100,Number(savedPrefs.volume??100))));
 $('reader-bass').value=String(Math.max(-12,Math.min(12,Number(savedPrefs.bass??0))));
 $('reader-treble').value=String(Math.max(-12,Math.min(12,Number(savedPrefs.treble??0))));
 const updateLevels=()=>{
   $('reader-volume-level').textContent=$('reader-volume').value+'%';
   for(const band of ['bass','treble']){
     const value=Number($('reader-'+band).value);
     $('reader-'+band+'-level').textContent=(value>0?'+':'')+value+' dB';
   }
 };
 updateLevels();
 $('reader-download-audio').onclick=downloadArticleAudio;
 window.addEventListener('gravity-voice-changed',e=>{const next=e.detail;if(Object.hasOwn(voiceNames,next)&&$('reader-voice').value!==next){hardStop('Voice changed. Press Play to continue.');decodedBuffer=null;decodedForPart=-1;$('reader-voice').value=next;storePrefs();}});
 sel.onchange=async()=>{await loadBook(sel.value);updateBookButtons();};
 $('reader-voice').onchange=()=>{
   hardStop('Voice changed. Press Play to continue.');
   decodedBuffer=null;decodedForPart=-1;partDuration=0;
   writeStorage(VKEY,$('reader-voice').value);storePrefs();preloadPublishedOpening();window.dispatchEvent(new CustomEvent('gravity-voice-changed',{detail:$('reader-voice').value}));
 };
 $('reader-speed').onchange=()=>{
   hardStop('Speed changed. Press Play to continue.');
   decodedBuffer=null;decodedForPart=-1;partDuration=0;storePrefs();preloadPublishedOpening();
 };
 $('reader-skip-front').onchange=storePrefs;
 $('reader-continuous').onchange=storePrefs;
 $('reader-keep-awake').onchange=()=>{storePrefs();if($('reader-keep-awake').checked){if(playing)holdScreenWake();}else releaseScreenWake();};
 $('reader-skip-now').onclick=skipFrontMatter;
 $('reader-volume').oninput=()=>{
   // This gain stage is the independent narration volume. EQ changes do not touch it.
   if(gainNode)gainNode.gain.value=Number($('reader-volume').value)/100;
   updateLevels();storePrefs();
 };
 $('reader-bass').oninput=()=>{
   if(bassNode)bassNode.gain.value=Number($('reader-bass').value);
   updateLevels();storePrefs();
 };
 $('reader-treble').oninput=()=>{
   if(trebleNode)trebleNode.gain.value=Number($('reader-treble').value);
   updateLevels();storePrefs();
 };
 $('reader-eq-reset').onclick=()=>{
   $('reader-bass').value='0';$('reader-treble').value='0';
   if(bassNode)bassNode.gain.value=0;
   if(trebleNode)trebleNode.gain.value=0;
   updateLevels();storePrefs();
   // EQ reset intentionally retains the independent narration volume.
 };
 $('reader-play').onclick=()=>{if(paused)resume();else if(!playing)runReader();};
 $('reader-pause').onclick=pause;
 $('reader-stop').onclick=()=>hardStop('Stopped. Your precise place is saved.');
 $('reader-back').onclick=()=>seekWithinPart(currentTime()-15);
 $('reader-forward').onclick=()=>seekWithinPart(currentTime()+15);
 $('reader-restart-part').onclick=()=>seekWithinPart(0);
 $('reader-start-over').onclick=()=>{
   if(!chunks.length)return;
   const wasPlaying=playing;
   hardStop();
   // Start Over explicitly resets progress, so adopting v2 cannot shift a saved position.
   useReaderLayout('fast-opening-v2');
   const shouldSkip=$('reader-skip-front').checked&&contentPart>0;
   applyPart(shouldSkip?contentPart:0);
   if(wasPlaying)runReader();
   status(shouldSkip?'Started over after front matter. Press Play.':'Started book over. Press Play.');
 };
 $('reader-prev').onclick=()=>{if(idx>0)jumpPart(idx-1);};
 $('reader-next').onclick=()=>{if(idx<chunks.length-1)jumpPart(idx+1);};
 $('reader-seek').onchange=()=>seekWithinPart(Number($('reader-seek').value)/10);
 $('reader-sleep').onchange=()=>{
   const minutes=Number($('reader-sleep').value)||0;
   sleepAt=minutes?Date.now()+minutes*60000:0;
   status(minutes?'Sleep timer set for '+minutes+' minutes.':'Sleep timer turned off.');
 };
 status(catalog.filter(b=>b.kind!=='report').length+' Gravity books and '+reportArticles.length+' published articles available. Choose a title to begin.');
 updateTransport();showPosition();
 // Reopening restores the most recently selected book, its part and offset.
 // Do NOT autoplay without a user's gesture; mobile browsers require a tap.
 const deepSlug=new URLSearchParams(location.search).get('article');
 if(deepSlug){
  const article=reportArticles.find(a=>a.id==='gravity-report-'+deepSlug);
  if(article){sel.value=article.id;await loadBook(article.id);updateBookButtons();return;}
  status('This report article is not yet available for listening, or the issue list could not be loaded.');
 }
 const last=readStorage(LASTBOOK);
 if(last&&catalog.some(b=>b.id===last)){
   sel.value=last;
   await loadBook(last);updateBookButtons();
 }
}

window.addEventListener('gravity-reader-read',async e=>{
  const id=(e.detail&&e.detail.book)||'quiet-gravity';
  if(readerAccess!=='active'&&!reportArticles.some(a=>a.id===id)){
    status('Sign in to your existing free Gravity library to open books.');
    showReaderAccess(readerAccess);
    return;
  }
  unlockNeuralAudio();
  const sel=$('reader-book');if(sel)sel.value=id;
  try{await loadBook(id);updateBookButtons();if(e.detail?.autoplay!==false)await runReader();}
  catch(err){console.warn('Gravity Reader request failed:',err);status('I could not open that book. Choose it from the Book list and try again.');}
});

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
