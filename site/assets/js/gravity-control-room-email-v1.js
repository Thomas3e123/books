// Gravity Site Control Room — owner-initiated support email through Brevo.
//
// Flow: compose → review (recipient, subject and message shown exactly as they
// will be sent) → owner ticks the confirmation and presses send → the entry is
// saved to the encrypted archive FIRST → the server sends through Brevo → the
// archive entry is updated with Brevo's message ID and the send status.
// Any edit after review cancels the review. Nothing here reads an inbox.
(()=>{'use strict';
const api=window.GravityControlRoomArchive,gate=window.GravityControlRoomGate;
if(!api)return;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BASE='/gravity-control-room/email/';
const EMAIL=/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const validEmail=v=>typeof v==='string'&&v.length<=254&&EMAIL.test(v)&&!v.includes('..');
const ref=()=>crypto.randomUUID().replace(/-/g,'').slice(0,24).toUpperCase();
const stamp=at=>String(at||'').replace(/[-:.TZ]/g,'').slice(0,14);
let status=null,reviewed=null,sending=false,session=0;

async function call(path,opts={}){
 const r=await fetch(BASE+path,{credentials:'same-origin',cache:'no-store',...opts,headers:{Accept:'application/json',...(opts.body?{'Content-Type':'application/json'}:{}),...(opts.headers||{})}});
 const data=await r.json().catch(()=>({}));
 if(r.status===401||(r.status===403&&data.code==='not_owner')||data.code==='owner_not_configured'){gate?.reset(data);const e=Error(data.error||'Owner sign-in is required.');e.code=data.code||'signed_out';e.httpStatus=r.status;throw e}
 if(!r.ok){const e=Error(data.error||'Support email request failed.');e.code=data.code;e.data=data;e.httpStatus=r.status;throw e}
 return data;
}

// ---------------------------------------------------------- case association
function caseFor(st,address,at,r){
 const lower=address.toLowerCase();
 const matches=st.cases.filter(c=>String(c.customerEmail||'').trim().toLowerCase()===lower);
 matches.sort((a,b)=>(a.status==='Resolved — verified')-(b.status==='Resolved — verified')||Date.parse(b.created)-Date.parse(a.created));
 if(matches[0])return matches[0].id;
 const id=`GLS-${stamp(at)}-${r.slice(-8)}`;
 st.cases.unshift({id,created:at,customer:'Support email',product:'Website / Other',category:'Other',severity:'GREEN',customerEmail:address,customerPhone:'',description:'Opened automatically from an outbound support email sent from the Control Room.',status:'Open',evidence:'',quality:'Not reviewed',resolved:null,history:[{at,status:'Open'}],source:'brevo'});
 return id;
}

// ---------------------------------------------------------------- rendering
const STATUS_TEXT={'pending send':'Saved — not sent yet',sending:'Sending…',sent:'Sent via Brevo','not sent':'Not sent',unknown:'Unknown — check the Brevo log before resending'};
function emailLine(m){
 if(m.source!=='brevo')return`<p><strong>${esc(m.case||'No case')} · ${esc(m.direction)}</strong> — manual note · ${esc(m.address)}<br><strong>${esc(m.subject)}</strong><br>${esc(m.body)}<br><small>${esc(m.at)}</small></p>`;
 const st=STATUS_TEXT[m.status]||m.status||'';
 return`<p><strong>${esc(m.case||'No case')} · Outbound support email</strong> — ${esc(m.address)} · <span class="badge">${esc(st)}</span>${m.errorCode?' ('+esc(m.errorCode)+')':''}<br><strong>${esc(m.subject)}</strong><br><span style="white-space:pre-wrap">${esc(m.body)}</span><br><small>From ${esc(m.from||'support sender')} · reviewed and confirmed ${esc(m.confirmedAt||m.at)}${m.sentAt?' · sent '+esc(m.sentAt):''}${m.messageId?' · Brevo message ID '+esc(m.messageId):''}</small></p>`;
}
api.renderEmails=st=>{caseOptions();return st.emails.map(emailLine).join('')||'<p>No email activity logged.</p>'};
const prevCaseComms=api.renderCaseComms;
api.renderCaseComms=(st,cid)=>{
 const base=typeof prevCaseComms==='function'?prevCaseComms(st,cid):'';
 const mails=st.emails.filter(m=>m.case===cid).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 return base+(mails.length?'<h3>Emails</h3>'+mails.map(emailLine).join(''):'');
};
function caseOptions(){
 const el=$('sendEmailCase');if(!el)return;
 const st=api.state(),open=st.cases.filter(c=>c.status!=='Resolved — verified'),v=el.value;
 el.innerHTML=['<option value="">Automatic — match by customer email or open a new case</option>',...open.map(c=>`<option value="${esc(c.id)}">${esc(c.id)} · ${esc(c.customer||c.product)}</option>`)].join('');
 if([...el.options].some(o=>o.value===v))el.value=v;
}

function setState(text){if($('sendEmailState'))$('sendEmailState').textContent=text}
function readiness(){
 const ready=!!status?.ready,usable=ready&&api.unlocked();
 let label='Locked — setup required';
 if(ready)label='Connected (send only)';
 else if(status&&!status.missing?.length&&status.senderState&&status.senderState!=='verified')label='Locked — sender not verified';
 if($('readyEmail'))$('readyEmail').textContent=status?label:'Checking…';
 if($('emailBanner'))$('emailBanner').textContent='Email: '+(status?label:'checking…');
 if($('readyEmailMissing'))$('readyEmailMissing').textContent=status?.missing?.length?'Missing or invalid email settings: '+status.missing.join(', ')+'.':(status?.guidance||'');
 if($('sendEmailReview'))$('sendEmailReview').disabled=!usable||sending;
 if($('sendEmailFrom'))$('sendEmailFrom').textContent=status?.sender?`${status.senderName||'Gravity support'} <${status.sender}>`:'not configured';
}

// -------------------------------------------------------------------- review
function cancelReview(reason){
 if(!reviewed)return;
 reviewed=null;$('sendEmailConfirmPanel').hidden=true;$('sendEmailConfirm').checked=false;$('sendEmailSend').disabled=true;
 if(reason)setState(reason);
}
function review(e){
 e.preventDefault();
 if(!status?.ready||!api.unlocked())return;
 const to=$('sendEmailTo').value.trim(),subject=$('sendEmailSubject').value.trim(),body=$('sendEmailBody').value.replace(/\r\n/g,'\n').trim();
 if(!validEmail(to)){alert('Enter one valid recipient email address.');return}
 if(status.sender&&to.toLowerCase()===status.sender.toLowerCase()){alert('The support sender cannot email itself.');return}
 if(!subject||subject.length>200||/[\r\n]/.test(subject)){alert('Subject must be 1–200 characters on one line.');return}
 if(!body||body.length>10000){alert('Message must be 1–10000 characters.');return}
 reviewed={to,subject,body,caseChoice:$('sendEmailCase').value};
 $('reviewFrom').textContent=$('sendEmailFrom').textContent;
 $('reviewTo').textContent=to;$('reviewSubject').textContent=subject;$('reviewBody').textContent=body;
 const st=api.state(),chosen=reviewed.caseChoice&&st.cases.find(c=>c.id===reviewed.caseChoice);
 const match=!chosen&&st.cases.find(c=>String(c.customerEmail||'').trim().toLowerCase()===to.toLowerCase());
 $('reviewCase').textContent=chosen?chosen.id:match?match.id+' (matched by email)':'A new case opens automatically';
 $('sendEmailConfirm').checked=false;$('sendEmailSend').disabled=true;
 $('sendEmailConfirmPanel').hidden=false;$('sendEmailConfirmPanel').scrollIntoView({block:'nearest'});
 setState('Review the email below. Nothing is saved or sent until you confirm.');
}

// ---------------------------------------------------------------------- send
async function saveAfterSend(){
 for(let i=0;i<3;i++){try{await api.saveStrict();return true}catch{await new Promise(r=>setTimeout(r,1500*(i+1)))}}
 return false;
}
async function send(){
 if(!reviewed||!$('sendEmailConfirm').checked||sending)return;
 if(!status?.ready||!api.unlocked()){cancelReview('Support email is not available. Nothing was sent.');return}
 const mine=session,{to,subject,body,caseChoice}=reviewed;
 const st=api.state(),r=ref(),at=new Date().toISOString();
 const caseId=caseChoice&&st.cases.some(c=>c.id===caseChoice)?caseChoice:caseFor(st,to,at,r);
 const item={id:'MAIL-BREVO-'+r,source:'brevo',ref:r,direction:'Outbound',address:to,subject,body,case:caseId,from:status.sender||'',status:'pending send',confirmedAt:at,at,messageId:'',sentAt:null,errorCode:null};
 st.emails.unshift(item);
 sending=true;readiness();$('sendEmailSend').disabled=true;setState('Saving the email to the encrypted archive before sending…');
 try{await api.saveStrict()}
 catch(error){
  const cur=api.state();cur.emails=cur.emails.filter(m=>m.id!==item.id);
  sending=false;api.render();readiness();$('sendEmailSend').disabled=!$('sendEmailConfirm').checked;
  setState('The email was not sent because it could not be saved to the archive first. '+(error.message||''));return;
 }
 api.render();setState('Saved. Sending through Brevo…');
 let outcome,errorText='';
 try{
  const res=await call('send',{method:'POST',body:JSON.stringify({confirmed:true,ref:r,to,subject,body})});
  outcome={status:'sent',messageId:res.messageId,sentAt:res.sentAt||new Date().toISOString(),errorCode:null};
 }catch(error){
  const unknown=error.code==='brevo_unknown'||(!error.code&&!error.httpStatus);
  outcome={status:unknown?'unknown':'not sent',messageId:'',sentAt:null,errorCode:error.data?.brevoCode||error.code||null};
  errorText=error.message||'The email was not sent.';
 }
 const live=api.unlocked()&&mine===session?api.state().emails.find(m=>m.id===item.id):null;
 if(live)Object.assign(live,outcome);
 const saved=live?await saveAfterSend():false;
 sending=false;api.render();readiness();
 if(outcome.status==='sent'){
  reviewed=null;$('sendEmailConfirmPanel').hidden=true;$('sendEmailForm').reset();caseOptions();
  setState(saved?'Sent via Brevo. The archive entry now has the Brevo message ID.':'Sent via Brevo, but the archive could not be updated with the message ID. Keep this page open and save again (any change triggers a save); the entry still shows “Saved — not sent yet”.');
 }else{
  cancelReview();
  setState(errorText+(saved?' The archive entry records this result.':' The archive could not be updated with this result.'));
 }
}

// ------------------------------------------------------------- lifecycle
async function refresh(){
 const mine=session;
 try{status=await call('status');if(mine!==session)return}
 catch(error){if(mine!==session)return;status={ready:false,missing:[],guidance:error.message||'Support email status unavailable.'}}
 readiness();
 if(status.ready)setState('Support email is ready. Compose, review and confirm before anything is sent.');
 else if(status.missing?.length)setState('Support email is locked: server setup is incomplete. Missing or invalid: '+status.missing.join(', ')+'. Nothing can be sent.');
 else setState('Support email is locked. '+(status.guidance||'The support sender is not verified in Brevo.'));
}
const prevUnlock=api.onUnlock,prevLock=api.onLock;
api.onUnlock=()=>{try{if(typeof prevUnlock==='function')prevUnlock()}finally{session++;refresh()}};
api.onLock=()=>{try{if(typeof prevLock==='function')prevLock()}finally{session++;status=null;reviewed=null;sending=false;if($('sendEmailConfirmPanel'))$('sendEmailConfirmPanel').hidden=true;$('sendEmailForm')?.reset();readiness();setState('Unlock the archive to check support email.')}};

$('sendEmailForm').addEventListener('submit',review);
for(const id of ['sendEmailTo','sendEmailSubject','sendEmailBody','sendEmailCase'])$(id).addEventListener('input',()=>cancelReview('The email changed after review. Review it again before sending.'));
$('sendEmailCase').addEventListener('change',()=>{const c=api.state().cases.find(x=>x.id===$('sendEmailCase').value);if(c?.customerEmail&&!$('sendEmailTo').value.trim())$('sendEmailTo').value=c.customerEmail;cancelReview()});
$('sendEmailConfirm').addEventListener('change',()=>{$('sendEmailSend').disabled=!$('sendEmailConfirm').checked||!reviewed||sending});
$('sendEmailEdit').addEventListener('click',()=>{cancelReview('Review cancelled. Edit the email, then review it again.');$('sendEmailTo').focus()});
$('sendEmailSend').addEventListener('click',send);
readiness();api.render();
})();
