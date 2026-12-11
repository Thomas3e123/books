// Gravity Site Control Room — Twilio business line (calls + texts) for the owner.
//
// - Generates an ECDH P-256 event key once; the private half lives only inside
//   the passphrase-encrypted archive. The server receives only the public half
//   and seals every Twilio webhook event to it.
// - While the archive is unlocked, sealed events are fetched, decrypted here,
//   merged into calls/texts and attached to cases, saved through the existing
//   conflict-safe archive save, and only then acknowledged (deleted) server-side.
// - Outbound calls/texts are written to the archive before they are placed, so
//   nothing leaves the business line unlogged. There is no recording switch:
//   recording is controlled server-side by the TwiML call flow.
(()=>{'use strict';
const api=window.GravityControlRoomArchive,gate=window.GravityControlRoomGate;
if(!api)return;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=new TextEncoder(),dec=new TextDecoder();
const BASE='/gravity-control-room/twilio/';
const POLL_MS=20000,ABANDON_MS=10*60*1000;
let status=null,device=null,activeCall=null,incoming=null,pollTimer=null,syncing=false,callStarted=0,callTicker=null,audioUrls=[],session=0;

const b64u=bytes=>{const a=new Uint8Array(bytes);let s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode(...a.subarray(i,i+0x8000));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb64u=s=>{const r=atob(String(s).replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-String(s).length%4)%4)),o=new Uint8Array(r.length);for(let i=0;i<r.length;i++)o[i]=r.charCodeAt(i);return o};
const ref=()=>crypto.randomUUID().replace(/-/g,'').slice(0,24).toUpperCase();
function normPhone(v){const d=String(v||'').replace(/[^0-9]/g,'');const e=d.length===10?'+1'+d:d.length===11&&d[0]==='1'?'+'+d:'';return/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(e)?e:''}
const showPhone=p=>/^\+1\d{10}$/.test(p||'')?`(${p.slice(2,5)}) ${p.slice(5,8)}-${p.slice(8)}`:(p||'unknown');
const hms=s=>{s=Math.max(0,Math.floor(Number(s)||0));return[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')};
const stamp=at=>String(at||'').replace(/[-:.TZ]/g,'').slice(0,14);

async function call(path,opts={}){
 const r=await fetch(BASE+path,{credentials:'same-origin',cache:'no-store',...opts,headers:{Accept:'application/json',...(opts.body?{'Content-Type':'application/json'}:{}),...(opts.headers||{})}});
 const data=await r.json().catch(()=>({}));
 if(r.status===401||(r.status===403&&data.code==='not_owner')||data.code==='owner_not_configured'){gate?.reset(data);throw Error(data.error||'Owner sign-in is required.')}
 if(!r.ok){const e=Error(data.error||'Business-line request failed.');e.code=data.code;e.data=data;throw e}
 return data;
}

// ---------------------------------------------------------------- event key
async function keyIdFor(jwk){const h=await crypto.subtle.digest('SHA-256',enc.encode(`${jwk.crv}:${jwk.x}:${jwk.y}`));return b64u(new Uint8Array(h).subarray(0,16))}
async function ensureEventKey(){
 const st=api.state();
 if(!st.eventKey){
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const pub=await crypto.subtle.exportKey('jwk',pair.publicKey),priv=await crypto.subtle.exportKey('jwk',pair.privateKey);
  const publicJwk={kty:'EC',crv:'P-256',x:pub.x,y:pub.y};
  st.eventKey={keyId:await keyIdFor(publicJwk),publicJwk,privateJwk:{kty:'EC',crv:'P-256',x:priv.x,y:priv.y,d:priv.d},created:new Date().toISOString()};
  // Persist the private key inside the encrypted archive before the server may seal anything to it.
  await api.saveStrict();
 }
 const key=api.state().eventKey;
 if(status.keyId===key.keyId)return key;
 let replace=false;
 if(status.keyId){
  replace=confirm('A different business-line event key is registered for this owner (for example from an archive that was reset). Replace it with this archive’s key? Undelivered events sealed to the old key cannot be opened and will be discarded.');
  if(!replace)throw Error('Event key not replaced. Automatic call and text logging stays paused.');
 }
 const r=await call('key',{method:'PUT',body:JSON.stringify({publicJwk:key.publicJwk,keyId:key.keyId,replace})});
 status.keyId=r.keyId;
 return key;
}
let privateKeyCache=null;
async function privateKey(){
 const k=api.state().eventKey;
 if(privateKeyCache&&privateKeyCache.id===k.keyId)return privateKeyCache.key;
 const key=await crypto.subtle.importKey('jwk',{...k.privateJwk,ext:true},{name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
 privateKeyCache={id:k.keyId,key};return key;
}
async function openEnvelope(env){
 const k=api.state().eventKey;
 if(!env||env.version!==1||env.alg!=='ECDH-P256+HKDF-SHA256+A256GCM'||env.kid!==k.keyId)throw Error('Unsupported event envelope.');
 const epk=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:env.epk.x,y:env.epk.y,ext:true},{name:'ECDH',namedCurve:'P-256'},false,[]);
 const shared=await crypto.subtle.deriveBits({name:'ECDH',public:epk},await privateKey(),256);
 const hk=await crypto.subtle.importKey('raw',shared,'HKDF',false,['deriveKey']);
 const aes=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:unb64u(env.salt),info:enc.encode('gravity-control-room-event-v1:'+k.keyId)},hk,{name:'AES-GCM',length:256},false,['decrypt']);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64u(env.iv),additionalData:enc.encode(k.keyId)},aes,unb64u(env.ciphertext));
 return JSON.parse(dec.decode(plain));
}

// ---------------------------------------------------------- case association
function findOrOpenCase(st,phone,at,sid,channel){
 const matches=phone&&phone!=='unknown'&&phone!=='anonymous'?st.cases.filter(c=>normPhone(c.customerPhone)===phone):[];
 matches.sort((a,b)=>(a.status==='Resolved — verified')-(b.status==='Resolved — verified')||Date.parse(b.created)-Date.parse(a.created));
 const hit=matches[0];
 if(hit){
  if(hit.status==='Resolved — verified'&&channel.startsWith('inbound')){hit.status='Reopened';hit.resolved=null;hit.history.push({at,status:'Reopened'})}
  return hit.id;
 }
 const id=`GLS-${stamp(at)}-${String(sid).slice(-8).toUpperCase()}`;
 if(!st.cases.some(c=>c.id===id)){
  st.cases.unshift({id,created:at,customer:'Business line '+channel,product:'Website / Other',category:'Other',severity:'GREEN',customerEmail:'',customerPhone:phone&&phone.startsWith('+')?phone:'',description:`Opened automatically from a ${channel} on the Gravity business line.`,status:'Open',evidence:'',quality:'Not reviewed',resolved:null,history:[{at,status:'Open'}],source:'twilio'});
 }
 return id;
}
const seen=(item,ev)=>(item.events||[]).some(e=>e.eventId===ev.eventId);
function note(item,ev,summary){item.events=[...(item.events||[]),{eventId:ev.eventId,type:ev.type,at:ev.at,summary}].slice(-40);item.updated=ev.at}
const DIAL_TEXT={completed:'Answered',answered:'Answered','no-answer':'Missed — no answer',busy:'Missed — line busy',failed:'Missed — failed',canceled:'Missed — caller hung up while ringing'};
const OUT_TEXT={completed:'Connected','no-answer':'No answer',busy:'Busy',failed:'Failed',canceled:'Cancelled'};

function applyEvent(st,ev){
 if(!ev||typeof ev.type!=='string'||typeof ev.eventId!=='string')return false;
 if(ev.type.startsWith('call.')){
  let c=st.calls.find(x=>x.source==='twilio'&&x.callSid===ev.callSid);
  if(!c&&ev.type==='call.outbound.started')c=st.calls.find(x=>x.source==='twilio'&&x.ref===ev.ref);
  if(c&&seen(c,ev))return false;
  if(!c){
   const inbound=ev.type.startsWith('call.inbound')||(ev.type==='call.status'&&ev.direction==='inbound');
   const phone=inbound?(ev.from||'unknown'):(ev.to||'');
   c={id:'TWCALL-'+ev.callSid,source:'twilio',callSid:ev.callSid,ref:ev.ref||'',direction:inbound?'Inbound':'Outbound',phone,case:findOrOpenCase(st,phone,ev.at,ev.callSid,inbound?'inbound call':'outbound call'),outcome:inbound?'Ringing owner':'Dialing',duration:'00:00:00',notes:'',disclosure:'Recording notice played by the business line',recordings:[],at:ev.at,events:[]};
   st.calls.unshift(c);
  }
  if(ev.type==='call.inbound.received'){if(ev.from&&(!c.phone||c.phone==='unknown'))c.phone=ev.from;note(c,ev,'Caller answered by the business line; hold message and recording notice played')}
  else if(ev.type==='call.outbound.started'){c.callSid=ev.callSid;if(ev.to)c.phone=ev.to;c.outcome='Dialing';note(c,ev,'Placed from the Control Room; recording notice played to the owner')}
  else if(ev.type==='call.inbound.dial'||ev.type==='call.outbound.dial'){
   c.dial={status:ev.dialStatus,duration:ev.dialDuration};
   c.outcome=(ev.type==='call.inbound.dial'?DIAL_TEXT:OUT_TEXT)[ev.dialStatus]||('Ended — '+ev.dialStatus);
   if(Number.isFinite(ev.dialDuration))c.duration=hms(ev.dialDuration);
   note(c,ev,'Dial result: '+ev.dialStatus);
  }
  else if(ev.type==='call.status'){
   c.status=ev.status;
   if(!c.dial&&['completed','busy','no-answer','canceled','failed'].includes(ev.status))c.outcome=c.direction==='Inbound'?'Abandoned — caller hung up before the transfer':(OUT_TEXT[ev.status]||'Ended');
   if(!c.dial&&Number.isFinite(ev.duration))c.duration=hms(ev.duration);
   note(c,ev,'Call status: '+ev.status);
  }
  else if(ev.type==='call.recording'){
   if(ev.recordingSid&&!c.recordings.some(r=>r.sid===ev.recordingSid))c.recordings.push({sid:ev.recordingSid,status:ev.recordingStatus,duration:ev.recordingDuration,at:ev.at});
   note(c,ev,ev.recordingStatus==='completed'?'Recording saved in Twilio':'No recording ('+ev.recordingStatus+')');
  }
  else return false;
  return true;
 }
 if(ev.type==='sms.inbound'){
  if(st.texts.some(t=>t.sid===ev.messageSid))return false;
  const phone=ev.from||'unknown';
  st.texts.unshift({id:'TWTEXT-'+ev.messageSid,source:'twilio',sid:ev.messageSid,direction:'Inbound',phone,case:findOrOpenCase(st,phone,ev.at,ev.messageSid,'inbound text'),body:ev.body||'',media:ev.media||0,optOut:ev.optOut||'',status:'received',at:ev.at,events:[{eventId:ev.eventId,type:ev.type,at:ev.at}]});
  return true;
 }
 if(ev.type==='sms.status'){
  let t=st.texts.find(x=>x.source==='twilio'&&x.sid===ev.messageSid);
  if(t&&seen(t,ev))return false;
  if(!t){t={id:'TWTEXT-'+ev.messageSid,source:'twilio',sid:ev.messageSid,direction:'Outbound',phone:'',case:'',body:'(Sent from another session; text not in this archive.)',status:'',at:ev.at,events:[]};st.texts.unshift(t)}
  t.status=ev.status;t.errorCode=ev.errorCode??null;note(t,ev,'Delivery status: '+ev.status);
  return true;
 }
 return false;
}

async function syncEvents(){
 if(syncing||!api.unlocked()||!status?.keyId||!api.state().eventKey)return;
 syncing=true;const mine=session;
 try{
  const data=await call('events');
  if(mine!==session||!data.events?.length)return;
  const opened=[];let failed=0;
  for(const row of data.events){try{opened.push({id:row.id,ev:await openEnvelope(row.envelope)})}catch{failed++}}
  if(mine!==session)return;
  const st=api.state();let changed=false;
  for(const {ev} of opened)changed=applyEvent(st,ev)||changed;
  if(changed)await api.saveStrict();
  // Delete server copies only after the encrypted archive save succeeded.
  if(opened.length&&mine===session)await call('events-ack',{method:'POST',body:JSON.stringify({ids:opened.map(o=>o.id)})});
  if(failed)setLine(`${failed} sealed event(s) could not be opened with this archive’s key and were kept on the server.`);
  api.render();
 }catch(error){setLine('Automatic logging paused: '+(error.message||'event sync failed')+' Events stay sealed on the server and will retry.')}
 finally{syncing=false}
}

// ---------------------------------------------------------------- rendering
function caseOptions(){
 const st=api.state(),open=st.cases.filter(c=>c.status!=='Resolved — verified');
 const opts=['<option value="">Automatic — match by phone or open a new case</option>',...open.map(c=>`<option value="${esc(c.id)}">${esc(c.id)} · ${esc(c.customer||c.product)}</option>`)].join('');
 for(const id of ['bizCallCase','bizTextCase']){const el=$(id);if(!el)continue;const v=el.value;el.innerHTML=opts;if([...el.options].some(o=>o.value===v))el.value=v}
}
function callLine(c){
 if(c.source!=='twilio')return`<p><strong>${esc(c.case||'No case')} · ${esc(c.direction)}</strong> — manual note · ${esc(c.duration)} — ${esc(c.outcome)}<br>${esc(c.notes)}<br><small>${esc(c.at)}</small></p>`;
 let outcome=c.outcome;
 if(c.direction==='Inbound'&&!c.dial&&!c.status&&Date.now()-Date.parse(c.at)>ABANDON_MS)outcome='Ended before the transfer (no dial result received)';
 const recs=(c.recordings||[]).map(r=>r.status==='completed'&&r.sid?`<button type="button" class="secondary" data-recording="${esc(r.sid)}">Play recording (${hms(r.duration)})</button>`:`<span class="badge">No recording: ${esc(r.status)}</span>`).join(' ');
 return`<p><strong>${esc(c.case||'No case')} · ${esc(c.direction)} business call</strong> — ${esc(showPhone(c.phone))} · ${esc(c.duration)} — ${esc(outcome)}<br><small>${esc(c.disclosure||'')} · ${esc(c.at)}</small>${recs?'<br>'+recs:''}</p>`;
}
function textLine(t){
 const tag=t.source==='twilio'?' business text':' (manual note)';
 return`<p><strong>${esc(t.case||'No case')} · ${esc(t.direction)}${tag}</strong> — ${esc(showPhone(t.phone))}${t.status?' · '+esc(t.status):''}${t.errorCode?' (Twilio error '+esc(t.errorCode)+')':''}<br>${esc(t.body)}${t.media?`<br><small>${esc(t.media)} picture/attachment(s) not imported — view them in Twilio.</small>`:''}${t.optOut?`<br><span class="badge">Opt-out keyword: ${esc(t.optOut)}</span>`:''}<br><small>${esc(t.at)}</small></p>`;
}
api.renderCalls=st=>{caseOptions();return st.calls.map(callLine).join('')||'<p>No calls recorded.</p>'};
api.renderTexts=st=>st.texts.map(textLine).join('')||'<p>No text activity logged.</p>';
api.renderCaseComms=(st,cid)=>{
 const items=[...st.calls.filter(c=>c.case===cid).map(c=>({at:c.at,html:callLine(c)})),...st.texts.filter(t=>t.case===cid).map(t=>({at:t.at,html:textLine(t)}))].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 return items.length?'<h3>Calls and texts</h3>'+items.map(i=>i.html).join(''):'';
};

function setLine(text){if($('bizLineState'))$('bizLineState').textContent=text}
function readiness(){
 const ready=!!status?.ready,key=!!status?.keyId;
 const label=ready&&key?'Connected':ready?'Waiting for event key':'Locked — setup required';
 for(const id of ['readySms','readyVoice'])if($(id))$(id).textContent=label;
 if($('readyEvents'))$('readyEvents').textContent=key?'Connected':'Not registered';
 if($('readyMissing'))$('readyMissing').textContent=status?.missing?.length?'Missing server settings: '+status.missing.join(', ')+'.':'';
 if($('commsBanner'))$('commsBanner').textContent='Business line: '+label;
 const usable=ready&&key&&api.unlocked();
 $('connectLine').disabled=!usable||!!device;
 $('bizTextSend').disabled=!usable;
 $('bizCallStart').disabled=!usable||!device||!!activeCall;
 if($('bizTextState'))$('bizTextState').textContent=usable?'Business texting is ready. Texts send from the Gravity Twilio number.':ready?'Waiting for the archive event key.':'Business texting is locked until the server settings are complete.'+(status?.missing?.length?' Missing: '+status.missing.join(', ')+'.':'');
}

// -------------------------------------------------------------------- calls
function callUi(label){
 $('bizCallStatus').textContent=label;
 const live=!!activeCall;
 $('bizCallHangup').disabled=!live;$('bizCallMute').disabled=!live;$('bizCallStart').disabled=live||!device||!status?.ready;
 if(!live){clearInterval(callTicker);callTicker=null;$('bizCallMute').textContent='Mute'}
}
function startTimer(){callStarted=Date.now();clearInterval(callTicker);callTicker=setInterval(()=>{$('bizCallTimer').textContent=hms((Date.now()-callStarted)/1000)},500)}
function track(c){
 activeCall=c;callUi('connecting');
 c.on('accept',()=>{callUi('connected');startTimer()});
 c.on('ringing',()=>callUi('ringing'));
 for(const ev of ['disconnect','cancel','reject','error'])c.on(ev,()=>{if(activeCall===c){activeCall=null;callUi(ev==='error'?'ended with an error':'ended');setTimeout(syncEvents,4000)}});
}
async function connectLine(){
 if(device||!window.Twilio?.Device){if(!window.Twilio?.Device)setLine('The Twilio Voice SDK did not load. Calls stay unavailable.');return}
 $('connectLine').disabled=true;setLine('Connecting this browser to the business line…');
 try{
  const t=await call('token',{method:'POST',body:'{}'});
  const d=new window.Twilio.Device(t.token,{logLevel:'error',closeProtection:'A business call is in progress. Leaving will end it.',codecPreferences:['opus','pcmu']});
  d.on('registered',()=>{setLine('Business line connected. Incoming calls ring here while this room stays open and unlocked.');readiness()});
  d.on('error',e=>setLine('Business line error'+(e?.code?' '+e.code:'')+': '+(e?.message||'unknown')));
  d.on('tokenWillExpire',async()=>{try{const n=await call('token',{method:'POST',body:'{}'});d.updateToken(n.token)}catch{setLine('Business line token could not be renewed. Reconnect to keep receiving calls.')}});
  d.on('incoming',c=>{
   if(activeCall||incoming){c.reject();return}
   incoming=c;
   const from=normPhone(c.parameters?.From);
   const match=from?api.state().cases.find(x=>normPhone(x.customerPhone)===from):null;
   $('incomingFrom').textContent='from '+showPhone(from||c.parameters?.From)+(match?' · case '+match.id:'');
   $('incomingCall').hidden=false;
   document.querySelector('nav button[data-tab="calls"]')?.click();
   const clear=()=>{if(incoming===c){incoming=null;$('incomingCall').hidden=true}};
   for(const ev of ['cancel','disconnect','reject','accept','error'])c.on(ev,clear);
   c.on('cancel',()=>setTimeout(syncEvents,4000));
  });
  await d.register();
  device=d;readiness();
 }catch(error){device=null;setLine('Business line not connected: '+(error.message||'unknown error'));readiness()}
}
async function placeCall(){
 const phone=normPhone($('bizCallPhone').value);
 if(!phone){alert('Enter a valid US or Canada phone number.');return}
 if(!device||activeCall)return;
 const st=api.state(),r=ref(),at=new Date().toISOString();
 const chosen=$('bizCallCase').value;
 const caseId=chosen&&st.cases.some(c=>c.id===chosen)?chosen:findOrOpenCase(st,phone,at,r,'outbound call');
 st.calls.unshift({id:'TWCALL-REF-'+r,source:'twilio',callSid:'',ref:r,direction:'Outbound',phone,case:caseId,outcome:'Dialing',duration:'00:00:00',notes:'',disclosure:'Recording notice played to both sides by the business line',recordings:[],at,events:[]});
 $('bizCallStart').disabled=true;callUi('saving log…');
 try{await api.saveStrict()}catch(error){const cur=api.state();cur.calls=cur.calls.filter(c=>c.ref!==r);api.render();callUi('idle');alert('The call was not placed because its log could not be saved first. '+(error.message||''));return}
 api.render();
 try{track(await device.connect({params:{To:phone,GravityRef:r}}))}
 catch(error){activeCall=null;callUi('not placed');alert('The call could not be placed: '+(error.message||'unknown error'))}
}

// -------------------------------------------------------------------- texts
async function sendText(e){
 e.preventDefault();
 const phone=normPhone($('bizTextPhone').value),body=$('bizTextBody').value.trim();
 if(!phone){alert('Enter a valid US or Canada mobile number.');return}
 if(!body||body.length>1000){alert('Message must be 1–1000 characters.');return}
 const st=api.state(),r=ref(),at=new Date().toISOString(),chosen=$('bizTextCase').value;
 const caseId=chosen&&st.cases.some(c=>c.id===chosen)?chosen:findOrOpenCase(st,phone,at,r,'outbound text');
 const item={id:'TEXT-'+r,source:'twilio',sid:'',ref:r,direction:'Outbound',phone,case:caseId,body,status:'saving',at,events:[]};
 st.texts.unshift(item);
 const button=$('bizTextSend');button.disabled=true;
 try{
  await api.saveStrict();
  const live=api.state().texts.find(t=>t.id===item.id);
  let result;
  try{result=await call('sms',{method:'POST',body:JSON.stringify({to:phone,body,ref:r})})}
  catch(error){if(live){live.status='not sent';live.errorCode=error.data?.twilioCode??null}await api.saveStrict().catch(()=>{});api.render();alert(error.message||'The text was not sent.');return}
  if(live){live.sid=result.sid;live.status=result.status}
  await api.saveStrict().catch(()=>{});
  $('bizTextBody').value='';api.render();
 }catch(error){api.state().texts=api.state().texts.filter(t=>t.id!==item.id);api.render();alert('The text was not sent because its log could not be saved first. '+(error.message||''))}
 finally{readiness()}
}

// ------------------------------------------------------- recording playback
async function playRecording(sid,button){
 button.disabled=true;
 try{
  const r=await fetch(BASE+'recording?sid='+encodeURIComponent(sid),{credentials:'same-origin',cache:'no-store'});
  if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.error||'Recording unavailable.')}
  const u=URL.createObjectURL(await r.blob());audioUrls.push(u);
  const a=document.createElement('audio');a.controls=true;a.src=u;a.preload='auto';button.replaceWith(a);a.play().catch(()=>{});
 }catch(error){button.disabled=false;alert(error.message||'Recording unavailable.')}
}

// ------------------------------------------------------------- lifecycle
async function onUnlock(){
 const mine=++session;
 setLine('Checking the business line…');
 try{
  status=await call('status');
  if(mine!==session)return;
  if(!status.ready){readiness();setLine('Business line locked: server setup is incomplete. Missing: '+status.missing.join(', ')+'. Nothing is sent, received or recorded until it is complete.');return}
  await ensureEventKey();
  if(mine!==session)return;
  readiness();
  setLine('Automatic logging is on. Connect this browser to make and receive business calls.');
  await syncEvents();
  clearInterval(pollTimer);
  pollTimer=setInterval(()=>{if(document.visibilityState==='visible')syncEvents()},POLL_MS);
 }catch(error){if(mine===session){readiness();setLine('Business line unavailable: '+(error.message||'unknown error'))}}
}
function onLock(){
 session++;clearInterval(pollTimer);pollTimer=null;privateKeyCache=null;
 try{activeCall?.disconnect()}catch{}
 try{incoming?.reject()}catch{}
 try{device?.destroy()}catch{}
 device=null;activeCall=null;incoming=null;status=null;
 for(const u of audioUrls)URL.revokeObjectURL(u);audioUrls=[];
 if($('incomingCall'))$('incomingCall').hidden=true;
 callUi('idle');readiness();setLine('Unlock the archive to check the business line.');
}
api.onUnlock=onUnlock;api.onLock=onLock;
$('connectLine').addEventListener('click',connectLine);
$('bizCallStart').addEventListener('click',placeCall);
$('bizCallHangup').addEventListener('click',()=>{try{activeCall?.disconnect()}catch{}});
$('bizCallMute').addEventListener('click',()=>{if(!activeCall)return;const m=!activeCall.isMuted();activeCall.mute(m);$('bizCallMute').textContent=m?'Unmute':'Mute'});
$('acceptCall').addEventListener('click',()=>{const c=incoming;if(!c)return;track(c);c.accept()});
$('declineCall').addEventListener('click',()=>{try{incoming?.reject()}catch{}});
$('bizTextForm').addEventListener('submit',sendText);
document.addEventListener('click',e=>{const b=e.target.closest('[data-recording]');if(b&&/^RE[0-9a-f]{32}$/.test(b.dataset.recording))playRecording(b.dataset.recording,b)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncEvents()});
readiness();api.render();
})();
