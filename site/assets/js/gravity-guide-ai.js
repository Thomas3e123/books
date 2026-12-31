(()=>{
'use strict';
const FORM='#gravity-guide-form', MSG='#gravity-guide-messages', ROOT='#gravity-guide-root';
const VKEY='gravity_voice_name_v2', ONKEY='gravity_voice_enabled_v2';
let audioCtx=null,sourceNode=null,history=[],speechToken=0,resolveSpeech=null;
const voiceNames={gravity:'Thomas Butler — Gravity',cedar:'Cedar',marin:'Marin'};
const getVoice=()=>Object.hasOwn(voiceNames,localStorage.getItem(VKEY))?localStorage.getItem(VKEY):'gravity';
const voiceOn=()=>localStorage.getItem(ONKEY)!=='off';
const voiceLabel=v=>voiceNames[v]||voiceNames.gravity;

function cleanText(text){return String(text||'').replace(/\*\*(.*?)\*\*/g,'$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g,'$1')}
function add(role,text,actions=[]){
  const box=document.querySelector(MSG);if(!box)return null;
  const n=document.createElement('div');n.className='gg-message '+role;
  const p=document.createElement('p');p.textContent=cleanText(text);n.appendChild(p);
  if(actions.length){
    const d=document.createElement('div');d.className='gg-actions';d.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:10px';
    actions.forEach((a,i)=>{
      const x=document.createElement('a');x.href=a.url;x.textContent=cleanText(a.label);x.className='gg-action-link'+(i===0?' primary':'');
      x.style.cssText=i===0?'display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:9px 14px;border-radius:999px;background:#d0a25b;color:#102832;font-weight:850;text-decoration:none;border:1px solid #d0a25b':'display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:9px 14px;border-radius:999px;background:transparent;color:inherit;font-weight:800;text-decoration:none;border:1px solid currentColor';
      d.appendChild(x);
    });
    n.appendChild(d);
  }
  box.appendChild(n);const body=n.closest('.gg-body');requestAnimationFrame(()=>{if(body)body.scrollTop=body.scrollHeight});return n;
}
const direct=[
  [/\beditorial (?:code|principles?|standards?|policy)\b|\bcorrections? policy\b|\b(?:truth before headlines|evidence before opinion|value before volume|education before promotion|context before judge?ment|solutions before sensationalism|integrity before influence|correction before pride)\b/i,'Read the Editorial Code','/gravity-report-editorial-code'],
  // "Gravity code" can also mean an employee access code, so leave sign-in questions to the rules below.
  [/^(?!.*\b(?:enter|employees?|staff|pin|phone|scan|qr|log[ -]?in|sign[ -]?in)\b).*\bgravity(?:'s|’s)? (?:code|charter|principles)\b|\b(?:truth before assumptions|systems before blame|standards before accountability|training before enforcement)\b/i,'Read The Gravity Code','/gravity-code'],
  [/\b(?:gravity\s*report|articles?|article library|report issues?)\b/i,'Browse The Gravity Report article library','/gravity-report'],
  [/\b(?:owner pilot|pilot program|50[ -]?owner pilot|pilot room)\b/i,'Open the Gravity Owner Pilot Room','/pilot-room'],
  [/\bprivacy(?:\s+(?:policy|notice|statement))?\b|\bpersonal data policy\b/i,'Read the Privacy Policy','/privacy'],
  [/\b(?:terms of (?:service|use)|site terms)\b/i,'Read Terms of Use','/terms'],
  [/\b(?:employees?|staff|team members?)\b.{0,80}\b(?:sign[ -]?in|log[ -]?in|login|access|pin|library)\b|\b(?:sign[ -]?in|log[ -]?in|login)\b.{0,80}\b(?:employees?|staff|team members?)\b/i,'Open Employee Access','/e'],
  [/\b(?:testing room|test room)\b.{0,80}\b(?:sign[ -]?in|log[ -]?in|login|access)\b|\b(?:sign[ -]?in|log[ -]?in|login)\b.{0,80}\b(?:testing room|test room)\b/i,'Open Testing Room','/testing-room'],
  [/\b(?:sop foundry|foundry|build room|manager workroom)\b.{0,80}\b(?:sign[ -]?in|log[ -]?in|login|access|pin)\b|\b(?:sign[ -]?in|log[ -]?in|login)\b.{0,80}\b(?:sop foundry|foundry|build room|manager workroom)\b/i,'Open SOP Foundry','/gravity-sop-foundry'],
  [/\b(?:cloud|encrypted)\s+(?:backup|vault)\b|\brecovery passphrase\b|\brestore.*cloud\b|\b(?:cloud vault|cloud backup)\s+(?:login|sign[ -]?in)\b/i,'Open Cloud Backup','/gravity-cloud-vault'],
  [/\b(?:register|registration|founding year(?:\s+download)?|download access)\b/i,'Open Founding Year Registration','/register'],
  [/\b(?:sign[ -]?in|log[ -]?in|login)\b/i,'Find the Correct Sign-in','/help-center'],
  [/sop[ -]?library|volume 1|volume 2|volume 3/i,'Open the Gravity SOP Library','/gravity-sop-library-set'],
  [/handbook[ -]?creator|create.*handbook|build.*handbook/i,'Open Gravity Handbook Creator','/gravity-handbook-creator'],
  [/ai[ -]?prompts|prompt[ -]?workbook|chatgpt prompts/i,'Search 400 AI Prompts','/restaurant-ai-prompt-search'],
  [/employee.*(phone|code|pin|access)|(?:phone|code|pin).*employee/i,'Open Employee Access','/e'],
  [/work[ -]?study|task[ -]?timing|motion[ -]?study|bottleneck|time[ -]?study/i,'Open Gravity Work Study Lab','/gravity-work-study-lab'],
  [/\b(?:create|make|build|draft|write|edit|prepare|generate)\b.{0,50}\b(?:a\s+)?(?:document|policy|letter|memo|notice)\b/i,'Open Gravity Document Studio','/gravity-document-studio'],
  [/sop|procedure|poster|training/i,'Open Gravity SOP Foundry','/gravity-sop-foundry'],
  [/schedule|scheduling|labor|coverage|shift[ -]?lab/i,'Open Gravity Shift Lab','/gravity-shift-lab'],
  [/inventory|barcode|reorder|receiv/i,'Open Gravity Inventory Center','/gravity-inventory-center'],
  [/recipe|ingredient|recipe[ -]?works/i,'Open Gravity Recipe Works','/gravity-recipe-works'],
  [/numbers?[ -]?lab|calculator|calculation|food[ -]?cost|pricing|yield/i,'Open Gravity Numbers Lab','/gravity-numbers-lab'],
  [/quick[ -]?tools|qr[ -]?code|conversion|label maker|recipe scaling/i,'Open Gravity Quick Tools','/gravity-quick-tools'],
  [/document[ -]?studio|build.*document|(?:write|create|draft|edit).*policy|form library/i,'Open Gravity Document Studio','/gravity-document-studio'],
  [/forms?[ -]?personalizer|personalize.*form|(?:design|make|print|create).*sign|signage/i,'Open Gravity Forms Personalizer','/gravity-forms-personalizer'],
  [/gravity[ -]?aware|needs attention|assessment/i,'Open Gravity Aware','/gravity-aware'],
  [/gravity[ -]?assist|work room|self-service/i,'Open Gravity Assist','/gravity-assist'],
  [/book reader|read.*book|digital book/i,'Open Gravity Book Reader','/book-reader'],
  [/books|workbooks/i,'Open Books','/books'],
  [/resource center|customer resources|downloads?/i,'Open the Customer Portal','/customer-resources'],
  [/start here|where.*start|getting started/i,'Open Start Here','/start-here'],
  [/help center|knowledge center|support/i,'Open Help','/help']
];
function navIntent(text){return /\b(take me|go to|open|show me|send me|bring me|direct me|link me|where is|where can i|how do i get|navigate)\b/i.test(String(text||''))}
function normalizeUrl(url){const s=String(url||'').trim();if(!s)return'';return s.replace(/^https?:\/\/(?:www\.)?thomasmonroebooks\.com/i,'')||'/'}
function words(text){return String(text||'').toLowerCase().split(/[^a-z0-9]+/).filter(x=>x.length>2)}
function actions(q,answer='',reportActions=[]){
  const original=String(q||'').trim();
  // Generated answer text must never override the visitor's explicit navigation question.
  const d=direct.find(([pattern])=>pattern.test(original));
  if(d&&d[2]!=='/gravity-report')return[{label:d[1],url:d[2]}];
  // Server-issued Report actions have already passed the public release gate.
  // Still allow only known same-site article or Field Sheet URL forms.
  const verified=(Array.isArray(reportActions)?reportActions:[]).filter(a=>a&&typeof a.label==='string'&&typeof a.url==='string'&&/^(?:\/gravity-report(?:\/[a-z0-9-]+(?:\?download=field-sheet)?)?|\/assets\/downloads\/gravity-field-sheet-\d{2}-[a-z0-9-]+\.pdf)$/.test(a.url)).slice(0,2);
  if(verified.length)return verified;
  if(d)return[{label:d[1],url:d[2]}];
  const db=window.__GRAVITY_GUIDE_REGISTRY__,qw=words(q),aw=words(answer),sc=[];
  (db?.resources||[]).forEach(r=>{
    if(!r.public_recommend||r.status!=='live'||!r.url)return;
    const name=String(r.name||'').toLowerCase(),hay=(r.name+' '+(r.purpose||'')+' '+(r.keywords||[]).join(' ')+' '+(r.aliases||[]).join(' ')).toLowerCase();let s=0;
    qw.forEach(x=>{if(name.includes(x))s+=5;else if(hay.includes(x))s+=2});
    aw.forEach(x=>{if(name.includes(x))s+=4;else if(hay.includes(x))s+=1});
    if(String(answer||'').toLowerCase().includes(name)&&name.length>4)s+=20;
    if(String(q||'').toLowerCase().includes(name)&&name.length>4)s+=25;
    if(s)sc.push([s,r]);
  });
  sc.sort((a,b)=>b[0]-a[0]);let picked=sc.filter(([s])=>s>=4).slice(0,navIntent(q)?2:1);if(navIntent(q)&&!picked.length&&sc.length)picked=sc.slice(0,1);
  return picked.map(([,r],i)=>({label:(i?'Also consider ':'Open ')+r.name,url:normalizeUrl(r.url)}));
}
async function hash(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
function voiceStatus(text){const el=document.getElementById('gravity-guide-voice-status');if(el)el.textContent=text;}
function unlockNeuralAudio(){const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;try{if(!audioCtx)audioCtx=new C();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});return true}catch(_){return false}}
function stopNeuralAudio(){speechToken++;if(resolveSpeech){resolveSpeech();resolveSpeech=null}if(sourceNode){try{sourceNode.onended=null;sourceNode.stop(0)}catch(_){}try{sourceNode.disconnect()}catch(_){}sourceNode=null}}
async function playNeuralBlob(blob,voice,token){if(token!==speechToken)return;if(!unlockNeuralAudio())throw new Error('Web Audio is unavailable');if(audioCtx.state==='suspended')await audioCtx.resume();const raw=await blob.arrayBuffer();const buffer=await audioCtx.decodeAudioData(raw.slice(0));if(token!==speechToken)return;return new Promise((resolve,reject)=>{try{resolveSpeech=resolve;const s=audioCtx.createBufferSource();sourceNode=s;s.buffer=buffer;s.connect(audioCtx.destination);s.onended=()=>{if(sourceNode===s)sourceNode=null;resolveSpeech=null;resolve()};stopImmediateAck();s.start(0);voiceStatus(voiceLabel(voice)+' neural voice')}catch(e){reject(e)}})}
async function speechBlob(part,voice,token,preload=false,authorization=null){
 const key=await hash(voice+'|.98|'+part);
 if(token!==speechToken&&!preload)return null;
 const request=new Request(location.origin+'/__gravity_voice_cache__/'+key+'.mp3');
 let cache=null,blob=null;
 try{if('caches'in window){cache=await caches.open('gravity-neural-voice-v2');const hit=await cache.match(request);if(hit)blob=await hit.blob()}}catch(_){cache=null}
 if(!blob){
  const r=await fetch('/.netlify/functions/gravity-tts',{method:'POST',signal:AbortSignal.timeout(55000),headers:{'Content-Type':'application/json'},body:JSON.stringify({text:part,voice,speed:.98,speechToken:authorization})});
  if(!r.ok)throw new Error('TTS HTTP '+r.status);
  if(!(r.headers.get('content-type')||'').toLowerCase().includes('audio'))throw new Error('Invalid audio response');
  blob=await r.blob();
  if(cache){const saving=cache.put(request,new Response(blob,{headers:{'Content-Type':'audio/mpeg'}})).catch(()=>{});if(preload)await saving;}
 }
 return token===speechToken||preload?blob:null;
}
function speechParts(text){
 let rest=cleanText(text).replace(/\s+/g,' ').trim().slice(0,2800),out=[];
 while(rest){
  const limit=out.length?600:210;
  if(rest.length<=limit){out.push(rest);break}
  let cut=rest.lastIndexOf('. ',limit);
  if(cut<limit*.45)cut=rest.lastIndexOf(' ',limit);
  if(cut<limit*.45)cut=limit;
  else if(rest.slice(cut,cut+2)==='. ')cut++;
  out.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();
 }
 return out.filter(Boolean);
}
async function speak(text,force=false,authorization=null){
 if((!force&&!voiceOn())||!text)return;
 stopNeuralAudio();
 const token=speechToken,voice=getVoice(),parts=speechParts(text);
 if(!parts.length)return;
 voiceStatus('Preparing '+voiceLabel(voice)+'…');
 try{
  let current=speechBlob(parts[0],voice,token,false,authorization);
  let next=parts.length>1?speechBlob(parts[1],voice,token,false,authorization):null;
  // The guide answer often arrives before 2.2s, so an AI-wait acknowledgment
  // never plays. Fill *audio-generation* silence with the cached Cedar phrase.
  let firstReady=false,ackStarted=false;
  const acknowledgmentTimer=setTimeout(async ()=>{
   if(firstReady||token!==speechToken||!voiceOn()||!ackWarmPromise)return;
   const cue=await ackWarmPromise;
   if(!cue||firstReady||token!==speechToken)return;
   ackStarted=true;
   playNeuralBlob(cue,voice,token).catch(()=>{});
  },1300);
  try{
  for(let i=0;i<parts.length;i++){
   if(i===0){
    // Speech playback takes precedence over any introductory cue.
    current=current.then(blob=>{
     firstReady=true;clearTimeout(acknowledgmentTimer);
     if(ackStarted&&sourceNode){
      try{sourceNode.onended=null;sourceNode.stop(0);sourceNode.disconnect()}catch(_){}
      sourceNode=null;resolveSpeech=null;
     }
     return blob;
    });
   }
   const blob=await current;
   if(token!==speechToken)return;
   if(!blob)throw new Error('Audio interrupted');
   const following=i+2<parts.length?speechBlob(parts[i+2],voice,token,false,authorization):null;
   await playNeuralBlob(blob,voice,token);
   if(token!==speechToken)return;
   current=next;next=following;
  }
  }finally{clearTimeout(acknowledgmentTimer)}
 }catch(e){if(token!==speechToken)return;console.warn('Gravity neural voice unavailable',e);voiceStatus(voiceLabel(voice)+' neural voice unavailable')}
}
function localFallback(q){if(/\b(?:create|make|build|draft|write|edit|prepare|generate)\b.{0,50}\b(?:a\s+)?(?:document|policy|letter|memo|notice)\b|document[ -]?studio/i.test(q))return 'Use Gravity Document Studio to draft restaurant-specific documents. Confirm company details and review any legal or employment language for your operation before approving it.';if(/employee.*(phone|code|pin|access)|(?:phone|code|pin).*employee/i.test(q))return 'Hosted employee access is live. Open your restaurant link at /e/CODE, or open Employee Access and enter your restaurant code and employee PIN. Ask your manager for those details. Managers publish the employee library; their working copy remains local.';if(/schedule|labor|coverage/i.test(q))return 'Start with Gravity Shift Lab for schedule building, availability, coverage, planned labor and safer shift validation. It supports explicit OFF and overnight shifts and blocks ambiguous or invalid time ranges. If you only need a calculation, use Gravity Numbers Lab.';if(/sop|procedure|poster|training/i.test(q))return 'Start with Gravity SOP Foundry. It works from the controlled 525-SOP library, separates working and published copies, supports training and editable posters, and keeps retraining decisions with the manager.';if(/inventory|barcode|reorder|receiv/i.test(q))return 'Start with Gravity Inventory Center. Use the guided Profile → Locations → Items → Starting Stock → Daily Changes → Count & Verify → Reorder → Review & Backup process, with barcode choices and backup controls.';if(/book|read/i.test(q))return 'Open Gravity Book Reader to read current digital Gravity books aloud. Founding Year registration is required for the substantive book content.';return 'I could not reach the AI service. You can still use Start Here, Gravity Assist, Books, the SOP Library, or the Help Center.'}
// Short, varied acknowledgments for requests that are still processing.
// Reuse the same Cedar audio cache; never assert that a lookup has finished.
const ACKNOWLEDGMENTS=[
 'Hold on. Let me check.',
 'Just a second. I will check.',
 'I will work on that now.',
 'Okay, yes. I will find out.',
 'I am getting your answer as we speak.',
 'Let me look into that.',
 'I will take a look.',
 'Let me work through that.',
 'Let me see what I can find.',
 'One moment while I look into it.'
];
let recentAck=[],askSequence=0,preparedAck='',ackWarmPromise=null;
let localAckAudio=null;
const ACK_AUDIO_ROOT='/assets/audio/gravity-ack/';
const ACK_COUNT=8;
let nextAckIndex=Math.floor(Math.random()*ACK_COUNT);
function preloadAck(){
 if(!voiceOn()||getVoice()!=='cedar')return;
 try{
  if(!localAckAudio)localAckAudio=new Audio();
  localAckAudio.preload='auto';
  const file=ACK_AUDIO_ROOT+'cedar-'+String(nextAckIndex+1).padStart(2,'0')+'.mp3';
  if(localAckAudio.getAttribute('src')!==file)localAckAudio.src=file;
  localAckAudio.load();
  localAckAudio.addEventListener('error',()=>{voiceStatus('Opening audio unavailable; Cedar answer will still play')},{once:true});
 }catch(e){console.warn('Gravity acknowledgement preload failed',e)}
}
function playImmediateAck(){
 if(!voiceOn()||getVoice()!=='cedar')return;
 if(!localAckAudio)preloadAck();
 if(!localAckAudio)return;
 const clip=localAckAudio;
 try{
  clip.currentTime=0;
  // The prerecorded opening phrases were noticeably slower than Cedar's normal answer.
  // Increase only the short acknowledgment speed; preserve the original pitch.
  clip.playbackRate=1.12;
  clip.preservesPitch=true;
  const playing=clip.play();
  if(playing&&playing.catch)playing.catch(e=>{
   console.warn('Gravity prerecorded acknowledgement playback failed',e);
   voiceStatus('Opening audio blocked; preparing Cedar answer');
  });
 }catch(e){console.warn('Gravity acknowledgement playback exception',e)}
 nextAckIndex=(nextAckIndex+1+Math.floor(Math.random()*(ACK_COUNT-1)))%ACK_COUNT;
}
function stopImmediateAck(){
 if(!localAckAudio)return;
 try{localAckAudio.pause();localAckAudio.currentTime=0}catch(_){}
 // Never reload in the middle of speech; prepare the next clip after stopping.
 if(voiceOn())preloadAck();
}
function warmAcknowledgment(){
 if(!voiceOn()||getVoice()!=='cedar'||ackWarmPromise)return;
 preparedAck=ACKNOWLEDGMENTS[Math.floor(Math.random()*ACKNOWLEDGMENTS.length)];
 // Prepare one small Cedar clip while the user reads or composes a question.
 // No audible playback until a request genuinely needs an acknowledgment.
 ackWarmPromise=speechBlob(preparedAck,getVoice(),speechToken,true).catch(()=>null);
}

function nextAcknowledgment(){
 const candidates=ACKNOWLEDGMENTS.filter(x=>!recentAck.includes(x));
 if(preparedAck&&candidates.includes(preparedAck)){const chosen=preparedAck;preparedAck='';recentAck.push(chosen);if(recentAck.length>5)recentAck.shift();return chosen;}
 const pool=candidates.length?candidates:ACKNOWLEDGMENTS;
 const chosen=pool[Math.floor(Math.random()*pool.length)];
 recentAck.push(chosen);if(recentAck.length>5)recentAck.shift();
 return chosen;
}
async function ask(q){
 q=String(q||'').trim();if(!q)return;
 const turn=++askSequence;
 stopImmediateAck();stopNeuralAudio();playImmediateAck();
 add('user',q);history.push('Visitor: '+q);
 const t=add('guide','Thinking…');
 let pending=true;
 const timer=setTimeout(()=>{
  if(!pending||turn!==askSequence||!voiceOn()||getVoice()==='gravity'||(getVoice()==='cedar'&&localAckAudio))return;
  // This is an optional conversational cue, not proof a lookup is complete.
  const phrase=nextAcknowledgment();
  if(ackWarmPromise){ackWarmPromise.then(()=>{if(pending&&turn===askSequence)speak(phrase)});}
  else speak(phrase);
 },2200);
 try{
  const r=await fetch('/.netlify/functions/gravity-guide',{method:'POST',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q,page:location.pathname,history:history.slice(-6)})});
  if(!r.ok)throw new Error('guide');
  const j=await r.json(),ans=String(j.answer||'').trim();
  if(!ans)throw new Error('Empty guide response');
  if(turn!==askSequence)return;
  t.remove();add('guide',ans,actions(q,ans,j.reportActions));history.push('Gravity Guide: '+ans);
  history=history.slice(-8);if(getVoice()!=='gravity'||j.speechToken)speak(ans,false,j.speechToken);else voiceStatus('Official voice unavailable for this answer. You can select Cedar or Marin.');
 }catch(e){
  if(turn!==askSequence)return;
  const ans='The AI service is unavailable. This is saved guidance: '+localFallback(q);
  t.remove();add('guide',ans,actions(q,ans));history.push('Gravity Guide: '+ans);if(getVoice()!=='gravity')speak(ans);else voiceStatus('Saved guidance is displayed. Official voice will return with the AI service.');
 }finally{pending=false;clearTimeout(timer)}
}
function updateGuidePlacement(root){
  const launch=document.querySelector('#gravity-guide-launcher'),panel=document.querySelector('#gravity-guide-panel');
  if(!launch||!panel||launch.hidden||!panel.hidden){root.classList.remove('gg-avoid-overlap');return}
  const cards=[...document.querySelectorAll('.system-card')];
  if(!cards.length){root.style.left='';root.style.right='';root.style.top='';root.style.bottom='';root.classList.remove('gg-avoid-overlap');return}
  const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  const visible=cards.map(card=>card.getBoundingClientRect()).filter(r=>r.width&&r.height&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth);
  const header=document.querySelector('.site-header'),top=Math.max(78,(header?.getBoundingClientRect().bottom||0)+12);
  for(const pos of [{left:'',right:'22px',top:'',bottom:'22px'},{left:'22px',right:'',top:'',bottom:'22px'},{left:'',right:'22px',top:top+'px',bottom:''},{left:'22px',right:'',top:top+'px',bottom:''}]){
    Object.assign(root.style,pos);
    if(!visible.some(rect=>overlaps(launch.getBoundingClientRect(),rect))){root.classList.remove('gg-avoid-overlap');return}
  }
  root.classList.add('gg-avoid-overlap');
}
function setup(){const form=document.querySelector(FORM),root=document.querySelector(ROOT);if(!form||!root)return;if(localStorage.getItem(ONKEY)===null)localStorage.setItem(ONKEY,'on');preloadAck();let placementFrame=0;const schedulePlacement=()=>{if(placementFrame)return;placementFrame=requestAnimationFrame(()=>{placementFrame=0;updateGuidePlacement(root)})};window.addEventListener('scroll',schedulePlacement,{passive:true});window.addEventListener('resize',schedulePlacement,{passive:true});window.addEventListener('load',schedulePlacement,{once:true});schedulePlacement();const footer=root.querySelector('.gg-footer');if(footer&&!document.getElementById('gravity-guide-voice')){const wrap=document.createElement('span');wrap.className='gg-voice-tools';wrap.innerHTML='<label class="gg-sr-only" for="gravity-guide-voice">Gravity voice</label><select id="gravity-guide-voice" style="max-width:160px" title="AI-generated voice; Thomas Butler’s authorized clone is the default"><option value="gravity">Thomas Butler — Gravity</option><option value="cedar">Cedar</option><option value="marin">Marin</option></select><button type="button" class="gg-text-btn" id="gravity-guide-voice-test">Test voice</button><button type="button" class="gg-text-btn" id="gravity-guide-voice-toggle"></button><small id="gravity-guide-voice-status">Neural voice ready</small>';footer.firstElementChild?.replaceWith(wrap);const sel=wrap.querySelector('#gravity-guide-voice'),test=wrap.querySelector('#gravity-guide-voice-test'),btn=wrap.querySelector('#gravity-guide-voice-toggle');sel.value=getVoice();sel.onchange=()=>{stopImmediateAck();stopNeuralAudio();localStorage.setItem(VKEY,sel.value);ackWarmPromise=null;localAckAudio=null;preloadAck();window.dispatchEvent(new CustomEvent('gravity-voice-changed',{detail:sel.value}));voiceStatus(voiceLabel(sel.value)+' selected')};window.addEventListener('gravity-voice-changed',e=>{if(Object.hasOwn(voiceNames,e.detail)&&sel.value!==e.detail){stopImmediateAck();stopNeuralAudio();sel.value=e.detail;ackWarmPromise=null;localAckAudio=null;preloadAck();voiceStatus(voiceLabel(sel.value)+' selected')}});const paint=()=>btn.textContent=voiceOn()?'Voice: On':'Voice: Off';paint();btn.onclick=()=>{unlockNeuralAudio();localStorage.setItem(ONKEY,voiceOn()?'off':'on');if(!voiceOn()){stopImmediateAck();stopNeuralAudio()}else preloadAck();paint();voiceStatus(voiceOn()?'Neural voice ready':'Voice off')};test.onclick=()=>{unlockNeuralAudio();speak(getVoice()==='gravity'?'This is the official Gravity voice, an AI-generated narration based on Thomas Butler’s approved voice.':'This is the Gravity Guide natural neural voice.',true)}}form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();unlockNeuralAudio();const inp=form.querySelector('input[name="question"]')||form.querySelector('input');const q=inp?.value||'';if(inp)inp.value='';document.querySelector('#gravity-guide-starters')?.setAttribute('hidden','');ask(q)},true);root.addEventListener('click',e=>{const b=e.target.closest('[data-gg-question]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();unlockNeuralAudio();document.querySelector('#gravity-guide-starters')?.setAttribute('hidden','');ask(b.dataset.ggQuestion||b.textContent)},true);root.querySelector('#gravity-guide-reset')?.addEventListener('click',()=>{askSequence++;history=[];stopImmediateAck();stopNeuralAudio()})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();
