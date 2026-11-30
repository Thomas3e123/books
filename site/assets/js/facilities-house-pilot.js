(()=>{'use strict';
const KEY='gravity-fm-repair-house-pilot-v1';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
let cases=load(),activeId=null;
function load(){try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return[]}}
function save(){localStorage.setItem(KEY,JSON.stringify(cases))}
function id(){return 'FM-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+Math.random().toString(36).slice(2,6).toUpperCase()}
function dateToday(){return new Date().toISOString().slice(0,10)}
function value(form,name){return new FormData(form).get(name)||''}
function checked(form,name){return new FormData(form).has(name)}
function setView(view){$$('.view').forEach(x=>{x.hidden=x.id!==view;x.classList.toggle('active',x.id===view)});$$('.tab').forEach(x=>{const yes=x.dataset.view===view;x.classList.toggle('active',yes);if(yes)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});window.scrollTo({top:0,behavior:'smooth'})}
function status(c){
 if(c.verified&&c.verified.meetsStandard==='yes'&&!String(c.verified.remainingIssue||'').trim())return'Verified closed';
 if(c.verified&&(c.verified.meetsStandard==='no'||String(c.verified.remainingIssue||'').trim()))return'Follow-up required';
 if(c.assignment?.approvalStatus==='Waiting for approval')return'Waiting for approval';
 if(c.outside?.outsideStatus==='Work reported complete')return'Awaiting manager verification';
 if(c.outside?.outsideStatus==='Scheduled'||c.outside?.outsideStatus==='In progress'||c.outside?.outsideStatus==='Blocked / delayed')return'Waiting on outside work';
 if(c.assignment)return'Assigned';
 return'Intake recorded';
}
function nextAction(c){
 const s=status(c);
 if((c.safetyImpact||c.foodLossImpact)&&c.handoff?.status!=='Confirmed'&&c.handoff?.status!=='Not required')return'Follow the approved safety or food-safety procedure and contact the qualified owner now; record the receiving owner and handoff confirmation.';
 if(!c.assignment)return'Assign an owner, due date, and priority using the restaurant’s approved matrix.';
 if(c.assignment.approvalStatus==='Waiting for approval')return'Obtain the required approval before authorizing work.';
 if(c.handoff?.selected?.length&&c.handoff.status!=='Confirmed'&&c.handoff.status!=='Not required')return'Send or confirm the handoff with '+c.handoff.selected.join(', ')+' and record who received it.';
 if(s==='Assigned')return'Confirm whether a vendor or outside service is needed and record the work status.';
 if(s==='Waiting on outside work')return'Update the outside-work status and capture the work or delay evidence.';
 if(s==='Awaiting manager verification')return'A manager must inspect the result, record evidence, and decide whether follow-up is required.';
 if(s==='Follow-up required')return'Keep the case open. Assign an owner and due date for the remaining corrective action, then verify it again.';
 if(s==='Verified closed')return'No further action is open. Keep the verified record for the next review.';
 if(c.verified&&c.verified.meetsStandard==='no')return'Keep the case open and assign the remaining corrective action.';
 return'Complete the required step and record the evidence.';
}
function render(){
 $('#metric-open').textContent=cases.filter(c=>status(c)!=='Verified closed').length;
 $('#metric-outside').textContent=cases.filter(c=>['Waiting on outside work','Waiting for approval'].includes(status(c))).length;
 $('#metric-verify').textContent=cases.filter(c=>status(c)==='Awaiting manager verification').length;
 $('#empty-state').hidden=cases.length>0;
 const list=$('#case-list');list.replaceChildren();
 cases.slice().sort((a,b)=>b.created.localeCompare(a.created)).forEach(c=>{
  const card=document.createElement('article');card.className='case-card';
  const copy=document.createElement('div');const h=document.createElement('h3');h.textContent=c.asset;
  const p=document.createElement('p');p.textContent=c.id+' · '+c.reportedDate+' · '+(c.assignment?.owner||'Owner not assigned');
  const q=document.createElement('p');q.textContent='Next: '+nextAction(c);
  copy.append(h,p,q);const side=document.createElement('div');const st=document.createElement('span');st.className='status'+((c.safetyImpact||c.foodLossImpact)?' alert':'');st.textContent=status(c);
  const open=document.createElement('button');open.type='button';open.className='quiet';open.textContent='Open case';open.addEventListener('click',()=>openCase(c.id));side.append(st,document.createElement('br'),open);card.append(copy,side);list.append(card)
 })
}
function openCase(caseId){
 const c=cases.find(x=>x.id===caseId);if(!c)return;activeId=caseId;
 $('#case-ref').textContent=c.id+' · '+c.reportedDate+' · '+c.asset;
 $('#case-title').textContent=c.symptom;
 const urgent=c.safetyImpact||c.foodLossImpact||c.serviceImpact==='Critical operation affected';
 const answer=$('#answer-card');answer.className='answer-card'+(urgent?' alert':'');
 answer.innerHTML='<strong>Next answer:</strong> '+esc(nextAction(c))+
  '<br><strong>Current status:</strong> '+esc(status(c))+
  (urgent?'<br><strong>Required attention:</strong> Review the applicable qualified safety, food-safety, or continuity route now; the pilot does not decide whether an asset is safe to operate.':'')+
  (c.handoff?.selected?.length?'<br><strong>Connected systems:</strong> '+esc(c.handoff.selected.join(', '))+' · '+esc(c.handoff.status||'Not sent'):'');
 setForm('#assignment-form',c.assignment||{});
 setForm('#outside-form',c.outside||{});
 setForm('#verify-form',c.verified||{});
 $('#assignment-step').open=!c.assignment;$('#outside-step').open=!!c.assignment&&!c.outside;$('#verify-step').open=!!c.outside?.outsideStatus&&c.outside.outsideStatus==='Work reported complete'&&!c.verified;
 const stepNames=[['Intake recorded',true],['Assignment / approval',!!c.assignment],['Outside work',!!c.outside],['Manager verification',!!c.verified]];
 $('#step-track').replaceChildren(...stepNames.map(([name,done])=>{const x=document.createElement('span');x.className='step-pill'+(done?' done':'');x.textContent=(done?'✓ ':'○ ')+name;return x}));
 setView('case-workspace')
}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function setForm(sel,obj){const f=$(sel);for(const el of f.elements){if(!el.name)continue;if(el.type==='checkbox')el.checked=!!obj[el.name];else if(obj[el.name]!==undefined)el.value=obj[el.name]}}
function formObject(form){const o={};for(const el of form.elements){if(!el.name)continue;o[el.name]=el.type==='checkbox'?el.checked:el.value}return o}
function updateCase(patch){const i=cases.findIndex(c=>c.id===activeId);if(i<0)return;cases[i]={...cases[i],...patch,updated:new Date().toISOString()};save();render();openCase(activeId)}
$$('.tab').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
$$('[data-show-dashboard]').forEach(b=>b.addEventListener('click',()=>{render();setView('dashboard')}));
$$('[data-open-intake]').forEach(b=>b.addEventListener('click',()=>{const f=$('#intake-form');f.reset();f.elements.reportedDate.value=dateToday();setView('intake')}));
$('#intake-form').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget;const c={id:id(),created:new Date().toISOString(),updated:new Date().toISOString(),asset:value(f,'asset').trim(),reportedBy:value(f,'reportedBy').trim(),reportedDate:value(f,'reportedDate'),serviceImpact:value(f,'serviceImpact'),symptom:value(f,'symptom').trim(),immediateControl:value(f,'immediateControl').trim(),safetyImpact:checked(f,'safetyImpact'),foodLossImpact:checked(f,'foodLossImpact')};c.handoff={selected:[...(c.safetyImpact||c.foodLossImpact?['GRV-FS']:[]),...(c.serviceImpact==='Major service interruption'||c.serviceImpact==='Critical operation affected'?['GRV-RC']:[]),...(c.serviceImpact!=='No interruption'?['GRV-P']:[])],status:'Not sent'};cases.unshift(c);activeId=c.id;save();render();openCase(c.id)});
$('#assignment-form').addEventListener('submit',e=>{e.preventDefault();const a=formObject(e.currentTarget);const selected=[];if(a.handoffFS)selected.push('GRV-FS');if(a.handoffRC)selected.push('GRV-RC');if(a.handoffP)selected.push('GRV-P');updateCase({assignment:a,handoff:{selected,status:a.handoffStatus||'Not sent',owner:a.handoffOwner||''}})});
$('#outside-form').addEventListener('submit',e=>{e.preventDefault();const c=cases.find(x=>x.id===activeId);const o=formObject(e.currentTarget);if(!o.authorizedWork)o.authorizedWork=c?.assignment?.authorizedWork||'';updateCase({outside:o})});
$('#verify-form').addEventListener('submit',e=>{e.preventDefault();const v=formObject(e.currentTarget);const c=cases.find(x=>x.id===activeId);if(v.meetsStandard==='yes'&&!v.remainingIssue.trim()){v.verifiedClosedAt=new Date().toISOString()}updateCase({verified:v})});
$('#delete-case').addEventListener('click',()=>{if(!activeId)return;if(!window.confirm('Delete this pilot case from this browser?'))return;cases=cases.filter(c=>c.id!==activeId);activeId=null;save();render();setView('dashboard')});
render();
})();
