(()=>{'use strict';
const KEY='gravity-fm-repair-house-pilot-v1';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
let cases=load(),activeId=null;
function load(){try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return[]}}
function save(){localStorage.setItem(KEY,JSON.stringify(cases))}
function id(){return 'FM-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+Math.random().toString(36).slice(2,6).toUpperCase()}
function dateToday(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function localDateTime(){const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)}
function value(form,name){return new FormData(form).get(name)||''}
function checked(form,name){return new FormData(form).has(name)}
function setView(view){$$('.view').forEach(x=>{x.hidden=x.id!==view;x.classList.toggle('active',x.id===view)});$$('.tab').forEach(x=>{const yes=x.dataset.view===view;x.classList.toggle('active',yes);if(yes)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});window.scrollTo({top:0,behavior:'smooth'})}
function outsideComplete(c){return ['Work reported complete','Not required — internal fix'].includes(c.outside?.outsideStatus)}
function status(c){
 if(c.verified?.correctiveRequired&&c.verified.correctiveStatus!=='Verified Closed')return'Corrective action open';
 if(c.verified&&c.verified.meetsStandard==='yes'&&!String(c.verified.remainingIssue||'').trim())return'Verified closed';
 if(c.verified&&(c.verified.meetsStandard==='no'||String(c.verified.remainingIssue||'').trim()))return'Follow-up required';
 if(c.assignment?.approvalDecision==='Waiting for approval')return'Waiting for approval';
 if(c.assignment?.approvalDecision==='Declined')return'Approval declined';
 if(['Work reported complete','Not required — internal fix'].includes(c.outside?.outsideStatus))return'Awaiting manager verification';
 if(['Scheduled','In progress','Blocked / delayed'].includes(c.outside?.outsideStatus))return'Waiting on outside work';
 if(c.assignment)return'Assigned';
 return'Intake recorded';
}
const HANDOFF_KEY='gravity_workspace_handoff_queue_v1',HANDOFF_SCHEMA='gravity.workspace-handoff.v1';
const HANDOFF_TARGETS={
 'GRV-FS':{kind:'Food safety or sanitation',action:'Review any food-safety or food-handling dependency under the current approved local procedure and record the review in GRV-FS.'},
 'GRV-RC':{kind:'Risk or continuity',action:'Review the continuity impact and any approved workaround, then record the review in GRV-RC.'},
 'GRV-P':{kind:'Other operating follow-up',action:'Review the documented cost or downtime effect and record any needed performance follow-up in GRV-P.'}
};
function handoffStatus(c){
 const h=c.handoff||{},selected=Array.isArray(h.selected)?h.selected:[];
 if(!selected.length)return h.status||'Not required';
 let queue=[];try{queue=JSON.parse(localStorage.getItem(HANDOFF_KEY)||'[]')}catch{return h.status||'Not sent'}
 if(!Array.isArray(queue))return h.status||'Not sent';
 const items=selected.map(target=>queue.find(x=>x&&x.handoffId==='grv-fm-'+c.id+'-'+target&&x.sourceSystem==='GRV-FM'&&x.targetSystem===target));
 if(items.length&&items.every(x=>x&&['accepted','closed'].includes(x.status)))return'Confirmed';
 if(items.some(x=>x&&x.status==='pending'))return'Sent — awaiting confirmation';
 if(items.some(x=>x&&x.status==='returned'))return'Not sent';
 if(!items.some(Boolean)&&h.status==='Confirmed')return'Confirmed';
 return'Not sent';
}
function syncCaseHandoff(c){
 const current=handoffStatus(c);
 if(c.handoff&&c.handoff.selected?.length&&c.handoff.status!==current){c.handoff.status=current;c.updated=new Date().toISOString();if(c.assignment)c.assignment={...c.assignment,handoffStatus:current};save()}
 return current;
}
function publishCaseHandoffs(c){
 let queue;try{queue=JSON.parse(localStorage.getItem(HANDOFF_KEY)||'[]')}catch{return false}
 if(!Array.isArray(queue))return false;
 const selected=Array.isArray(c.handoff?.selected)?c.handoff.selected:[];
 if(!selected.length)return true;
 const now=new Date().toISOString();
 for(const target of selected){
  const route=HANDOFF_TARGETS[target];if(!route)return false;
  const handoffId='grv-fm-'+c.id+'-'+target,old=queue.find(x=>x&&x.handoffId===handoffId);
  if(old&&['accepted','closed'].includes(old.status))continue;
  const action=String(c.assignment?.authorizedWork||c.requestedAction||'Review the cited maintenance record and document the decision.').slice(0,200);
  const extra=String(c.assignment?.downtimeImpact||'').trim().slice(0,60);
  const item={schema:HANDOFF_SCHEMA,handoffId,sourceSystem:'GRV-FM',targetSystem:target,kind:route.kind,reference:String(c.evidenceRef||c.id).slice(0,120),owner:String(c.handoff.owner||c.assignment?.owner||''),summary:'Facilities case '+String(c.id)+': '+String(c.asset).slice(0,100)+' at '+String(c.location).slice(0,80)+'. Service impact: '+String(c.serviceImpact).slice(0,60)+'. Observed issue: '+String(c.symptom).slice(0,650)+'. Immediate control: '+String(c.immediateControl||'Not recorded').slice(0,200)+'.',requestedAction:route.action+' Maintenance action or boundary: '+action+(extra?' Continuity note: '+extra:''),dueDate:String(c.assignment?.dueDate||c.assignment?.requiredCompletion||''),createdAt:old?.createdAt||now,updatedAt:now,status:'pending',replyNote:old?.status==='returned'?'':String(old?.replyNote||''),forecast:null};
  queue=[item,...queue.filter(x=>!x||x.handoffId!==handoffId)];
 }
 try{localStorage.setItem(HANDOFF_KEY,JSON.stringify(queue));window.dispatchEvent(new StorageEvent('storage',{key:HANDOFF_KEY,newValue:JSON.stringify(queue)}));return true}catch{return false}
}
function nextAction(c){
  if(c.handoff?.deliveryError)return'Could not send the handoff because browser storage did not save it. Resolve the storage issue and resend.';
 const s=status(c);
 if((c.safetyImpact||c.foodLossImpact)&&handoffStatus(c)!=='Confirmed'&&handoffStatus(c)!=='Not required')return'Follow the approved safety or food-safety procedure and contact the qualified owner now; record who received the handoff.';
 if(!c.assignment)return'Assign an owner, due date, and priority using the restaurant’s approved matrix.';
 if(c.assignment.approvalDecision==='Waiting for approval')return'Obtain the required approval before authorizing work.';
 if(c.assignment.approvalDecision==='Declined')return'Stop the declined work. Revise the request or escalate it under the restaurant’s approval process.';
 if(c.assignment.approvalDecision==='Approved'&&!String(c.assignment.approvedBy||'').trim())return'Record who approved the work before it proceeds.';
 if(c.handoff?.selected?.length&&handoffStatus(c)!=='Confirmed'&&handoffStatus(c)!=='Not required')return'Send or confirm the handoff with '+c.handoff.selected.join(', ')+' and record who received it.';
 if(s==='Corrective action open')return'Keep the repair record open. Complete and verify the FM28 corrective action; close it only after its own standard is met.';
 if(s==='Approval declined')return'Stop the declined work. Revise the request or escalate it under the restaurant’s approval process.';
 if(s==='Assigned')return'Confirm whether outside work is needed. Record its status, or select “Not required — internal fix” after the internal repair.';
 if(s==='Waiting on outside work')return'Update the outside-work status and capture the work or delay evidence.';
 if(s==='Awaiting manager verification')return'A manager must inspect the result, record evidence, and decide whether follow-up is required.';
 if(s==='Follow-up required')return'Keep the case open. Assign an owner and due date for the remaining work, then verify it again.';
 if(s==='Verified closed')return'No further action is open. Keep the verified record for the next review.';
 return'Complete the required step and record the evidence.';
}
function render(){
 $('#metric-open').textContent=cases.filter(c=>status(c)!=='Verified closed').length;
 $('#metric-outside').textContent=cases.filter(c=>['Waiting on outside work','Waiting for approval','Approval declined'].includes(status(c))).length;
 $('#metric-verify').textContent=cases.filter(c=>status(c)==='Awaiting manager verification').length;
 $('#empty-state').hidden=cases.length>0;const list=$('#case-list');list.replaceChildren();
 cases.slice().sort((a,b)=>b.created.localeCompare(a.created)).forEach(c=>{const card=document.createElement('article');card.className='case-card';const copy=document.createElement('div');const h=document.createElement('h3');h.textContent=c.asset;const p=document.createElement('p');p.textContent=c.id+' · '+String(c.reportedAt||'').replace('T',' ')+' · '+(c.assignment?.owner||'Owner not assigned');const q=document.createElement('p');q.textContent='Next: '+nextAction(c);copy.append(h,p,q);const side=document.createElement('div');const st=document.createElement('span');st.className='status'+((c.safetyImpact||c.foodLossImpact)?' alert':'');st.textContent=status(c);const open=document.createElement('button');open.type='button';open.className='quiet';open.textContent='Open case';open.addEventListener('click',()=>openCase(c.id));side.append(st,document.createElement('br'),open);card.append(copy,side);list.append(card)})
}
function openCase(caseId){
 const c=cases.find(x=>x.id===caseId);if(!c)return;activeId=caseId;const currentHandoffStatus=syncCaseHandoff(c);$('#case-ref').textContent=c.id+' · '+String(c.reportedAt||'').replace('T',' ')+' · '+c.asset;$('#case-title').textContent=c.symptom;
 const urgent=c.safetyImpact||c.foodLossImpact||c.serviceImpact==='Critical operation affected';const answer=$('#answer-card');answer.className='answer-card'+(urgent?' alert':'');
 answer.innerHTML='<strong>Next answer:</strong> '+esc(nextAction(c))+'<br><strong>Current status:</strong> '+esc(status(c))+(urgent?'<br><strong>Required attention:</strong> Review the applicable qualified safety, food-safety, or continuity route now; the pilot does not decide whether an asset is safe to operate.':'')+(c.handoff?.selected?.length?'<br><strong>Connected systems:</strong> '+esc(c.handoff.selected.join(', '))+' · '+esc(currentHandoffStatus):'');
 setForm('#assignment-form',{...(c.assignment||{}),...(c.handoff?.selected?.length?{handoffStatus:currentHandoffStatus}:{})});setForm('#outside-form',c.outside||{});setForm('#verify-form',c.verified||{});syncCorrectiveFields();
 $('#assignment-step').open=!c.assignment;$('#outside-step').open=!!c.assignment&&!c.outside;$('#verify-step').open=!!c.outside?.outsideStatus&&outsideComplete(c)&&!c.verified;
 const stepNames=[['Intake recorded',true],['Assignment / approval',!!c.assignment],['Outside work',!!c.outside],['Manager verification',!!c.verified]];$('#step-track').replaceChildren(...stepNames.map(([name,done])=>{const x=document.createElement('span');x.className='step-pill'+(done?' done':'');x.textContent=(done?'✓ ':'○ ')+name;return x}));setView('case-workspace')
}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function setForm(sel,obj){const f=$(sel);for(const el of f.elements){if(!el.name)continue;if(el.type==='checkbox')el.checked=!!obj[el.name];else if(obj[el.name]!==undefined)el.value=obj[el.name]}}
function formObject(form){const o={};for(const el of form.elements){if(!el.name)continue;o[el.name]=el.type==='checkbox'?el.checked:el.value}return o}
function updateCase(patch){const i=cases.findIndex(c=>c.id===activeId);if(i<0)return;cases[i]={...cases[i],...patch,updated:new Date().toISOString()};const c=cases[i];if(c.handoff?.selected?.length&&c.handoff.status==='Sent — awaiting confirmation'){const sent=publishCaseHandoffs(c);c.handoff.deliveryError=!sent;c.handoff.status=sent?handoffStatus(c):'Not sent';if(c.assignment)c.assignment={...c.assignment,handoffStatus:c.handoff.status}}save();render();openCase(activeId)}
function syncCorrectiveFields(){const box=$('#corrective-required'),panel=$('#corrective-details');if(!box||!panel)return;panel.hidden=!box.checked;panel.querySelectorAll('input,textarea,select').forEach(el=>{el.required=box.checked&&['repeatIssue','requiredCorrection','correctiveOwner','correctiveDue','correctiveStatus'].includes(el.name)})}
$$('.tab').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
$$('[data-show-dashboard]').forEach(b=>b.addEventListener('click',()=>{render();setView('dashboard')}));
$$('[data-open-intake]').forEach(b=>b.addEventListener('click',()=>{const f=$('#intake-form');f.reset();f.elements.reportedAt.value=localDateTime();setView('intake')}));
$('#intake-form').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget;const c={id:id(),created:new Date().toISOString(),updated:new Date().toISOString(),location:value(f,'location').trim(),asset:value(f,'asset').trim(),reportedBy:value(f,'reportedBy').trim(),reportedAt:value(f,'reportedAt'),serviceImpact:value(f,'serviceImpact'),symptom:value(f,'symptom').trim(),immediateControl:value(f,'immediateControl').trim(),requestedAction:value(f,'requestedAction').trim(),evidenceRef:value(f,'evidenceRef').trim(),safetyImpact:checked(f,'safetyImpact'),foodLossImpact:checked(f,'foodLossImpact')};const selected=[...(c.safetyImpact||c.foodLossImpact?['GRV-FS']:[]),...(c.serviceImpact==='Major service interruption'||c.serviceImpact==='Critical operation affected'?['GRV-RC']:[])];c.handoff={selected,status:selected.length?'Not sent':'Not required'};cases.unshift(c);activeId=c.id;save();render();openCase(c.id)});
$('#assignment-form').addEventListener('submit',e=>{e.preventDefault();const a=formObject(e.currentTarget);if(a.approvalDecision==='Approved'&&!String(a.approvedBy||'').trim()){e.currentTarget.elements.approvedBy.setCustomValidity('Enter the approver’s name before recording approval.');e.currentTarget.reportValidity();e.currentTarget.elements.approvedBy.setCustomValidity('');return}const selected=[];if(a.handoffFS)selected.push('GRV-FS');if(a.handoffRC)selected.push('GRV-RC');if(a.handoffP)selected.push('GRV-P');updateCase({assignment:a,handoff:{selected,status:selected.length?(a.handoffStatus||'Not sent'):'Not required',owner:a.handoffOwner||''}})});
$('#outside-form').addEventListener('submit',e=>{e.preventDefault();const c=cases.find(x=>x.id===activeId);const o=formObject(e.currentTarget);if(!o.authorizedWork)o.authorizedWork=c?.assignment?.authorizedWork||'';updateCase({outside:o})});
$('#corrective-required').addEventListener('change',syncCorrectiveFields);
$('#verify-form').addEventListener('submit',e=>{e.preventDefault();const v=formObject(e.currentTarget);if(v.correctiveRequired&&v.correctiveStatus==='Verified Closed'&&!String(v.correctiveOwner||'').trim()){e.currentTarget.elements.correctiveOwner.setCustomValidity('Record who owns and verifies the corrective action.');e.currentTarget.reportValidity();e.currentTarget.elements.correctiveOwner.setCustomValidity('');return}if(v.meetsStandard==='yes'&&!v.remainingIssue.trim())v.verifiedClosedAt=new Date().toISOString();updateCase({verified:v})});
$('#delete-case').addEventListener('click',()=>{if(!activeId)return;if(!window.confirm('Delete this pilot case from this browser?'))return;cases=cases.filter(c=>c.id!==activeId);activeId=null;save();render();setView('dashboard')});render();
})();
