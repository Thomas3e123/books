/* System 17 controlled-development prototype; form definitions come from its v0.1 source map. */
const S17_RECORD_STATES=['Draft','Submitted','Accepted','Returned','Approved','Rejected','Superseded','Closed','Cancelled'];
const S17_EVIDENCE_STATES=['Preliminary','Verified','Disputed','Missing','Superseded'];
const S17_QUALITY_RESULTS=['CONFORMS','MINOR_VARIATION','MAJOR_DEFECT','CRITICAL_DEFECT','NOT_OBSERVED','NOT_APPLICABLE','UNVERIFIED'];
const S17_HANDOFF_STATES=['Prepared','Sent','Accepted','Returned','Closed'];
const S17_PRIVACY_CLASSES=['Operational','Confidential business','Restricted personal','Prohibited data detected'];
const S17_SYSTEMS=[['','No handoff selected'],['System 1','Guest evidence / guest recovery'],['System 2','Cost decision'],['System 3','Controlled document release'],['System 5','Growth claim'],['System 7','Implementation'],['System 9','Numeric recipe, yield, portion, or food-cost issue'],['System 11','Food-safety signal / critical defect'],['System 12','Training certification'],['System 16','Same-shift containment / operating action']];
const S17_ESCAPE=s=>window.GravitySystem17.escape(String(s??''));
let S17_FORMS=[];
let S17_CURRENT_ID='';
function s17Actor(){const m=window.GravitySystem17?.currentMember?.();return {id:m?.id||'',name:m?.displayName||'Unassigned user',role:m?.role||''}}
function s17Now(){return new Date().toISOString()}
function s17Store(){const s=window.GravitySystem17.getState();if(!Array.isArray(s.system17Records))s.system17Records=[];return s.system17Records}
function s17Record(id){return s17Store().find(x=>x.id===id)}
function s17FormatTime(v){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.valueOf())?'—':d.toLocaleString()}
function s17OptionList(values,current){return values.map(v=>'<option value="'+S17_ESCAPE(v)+'" '+(v===current?'selected':'')+'>'+S17_ESCAPE(v)+'</option>').join('')}
function s17SystemLabel(value){return S17_SYSTEMS.find(x=>x[0]===value)?.[1]||value||'No handoff selected'}
function s17StatusClass(v){return v==='Approved'||v==='Closed'||v==='Accepted'?'ok':v==='Rejected'||v==='Cancelled'||v==='CRITICAL_DEFECT'?'danger':v==='Submitted'||v==='Returned'||v==='MAJOR_DEFECT'?'warn':''}
async function renderSystem17(){
 const host=document.querySelector('#system17Workspace');if(!host)return;
 const api=window.GravitySystem17;if(!api){host.innerHTML='<div class="callout">System 17 cannot access Gravity records on this build.</div>';return}
 try{const res=await fetch('assets/data/system17-forms.json',{cache:'no-store'});if(!res.ok)throw new Error('The System 17 form catalog is unavailable.');S17_FORMS=await res.json()}catch(e){host.innerHTML='<div class="callout"><strong>System 17 catalog unavailable.</strong><p>'+S17_ESCAPE(e.message)+'</p></div>';return}
 const records=s17Store();
 host.innerHTML=
  '<section class="s17-overview grid cols-3">'+
   '<article class="card"><span class="eyebrow">Controlled forms</span><div class="metric">'+S17_FORMS.length+'</div><p>Provisional forms · no official System 17 tool IDs</p></article>'+
   '<article class="card"><span class="eyebrow">Evidence fields</span><div class="metric">'+S17_FORMS.reduce((n,f)=>n+(f.specificFields||[]).length,0)+'</div><p>Form-specific fields from the development source map</p></article>'+
   '<article class="card"><span class="eyebrow">Saved records</span><div id="s17RecordCount" class="metric">'+records.length+'</div><p>Stored in this browser tab only; no sync</p></article>'+
  '</section>'+
  '<section class="section"><div class="grid cols-2">'+
   '<article class="card"><span class="eyebrow">1 · Choose a control</span><h3>Start from the work that needs evidence.</h3><p>Search the 30 forms by name or purpose. Start a form to create a draft record.</p><div class="field"><label for="s17FormSearch">Search forms</label><input id="s17FormSearch" type="search" placeholder="Search by product, trial, release, observation…"></div></article>'+
   '<article class="card"><span class="eyebrow">2 · Preserve the record boundary</span><h3>Evidence and handoffs stay explicit.</h3><p>Separate observed facts, interpretation, recommendation, decision authority, and receiving-system acceptance. A record state is not product or release approval.</p><p class="small">This prototype does not notify another system, release a document, change a menu, implement work, certify a person, or direct a shift.</p></article>'+
  '</div></section>'+
  '<section class="section"><h2>Form catalog</h2><p class="section-note">The form names and fields are provisional. Use the exact source/version and record owner; mark unknown or missing evidence honestly.</p><div id="s17Catalog" class="grid cols-3"></div></section>'+
  '<section class="section" id="s17EditorSection"><h2>Record editor</h2><div id="s17Editor"><div class="empty">Choose a form or open an existing System 17 record.</div></div></section>'+
  '<section class="section"><h2>System 17 records</h2><p class="section-note">Pilot drafts and prepared handoffs stay in this browser tab. Do not enter restricted personal or prohibited data.</p><div class="actions"><button id="s17Export" type="button" class="btn ghost">Download System 17 records</button></div><div id="s17RecordsTable" class="table-wrap section-result"></div></section>'+
  '<div id="s17Toast" class="s17-toast" aria-live="polite"></div>';
 const search=document.querySelector('#s17FormSearch');
 const drawCatalog=()=>{
  const q=(search.value||'').trim().toLowerCase();
  const rows=S17_FORMS.filter(f=>!q||[f.id,f.title,f.purpose,f.owner,f.trigger,f.output,(f.specificFields||[]).join(' ')].join(' ').toLowerCase().includes(q));
  document.querySelector('#s17Catalog').innerHTML=rows.map(f=>'<article class="card s17-form-card"><span class="eyebrow">Form '+String(f.no).padStart(2,'0')+' · provisional</span><h3>'+S17_ESCAPE(f.title)+'</h3><p>'+S17_ESCAPE(f.purpose)+'</p><dl><dt>Primary owner</dt><dd>'+S17_ESCAPE(f.owner)+'</dd><dt>Use when</dt><dd>'+S17_ESCAPE(f.trigger)+'</dd><dt>Output</dt><dd>'+S17_ESCAPE(f.output)+'</dd></dl><p class="small">'+(f.specificFields||[]).length+' specific fields · source pages: '+f.sourcePages+'</p><button type="button" class="btn dark" data-s17-start="'+S17_ESCAPE(f.id)+'">Start draft record</button></article>').join('')||'<div class="empty">No forms match that search.</div>';
 };
 search.addEventListener('input',drawCatalog);
 document.querySelector('#s17Catalog').addEventListener('click',e=>{const b=e.target.closest('[data-s17-start]');if(b)s17Start(b.dataset.s17Start)});
 document.querySelector('#s17RecordsTable').addEventListener('click',e=>{const b=e.target.closest('[data-s17-open]');if(b)s17Open(b.dataset.s17Open)});
 document.querySelector('#s17Export').addEventListener('click',s17Export);
 drawCatalog();s17DrawRecords();if(S17_CURRENT_ID&&s17Record(S17_CURRENT_ID))s17Open(S17_CURRENT_ID);
}
function s17Start(formId){
 const form=S17_FORMS.find(f=>f.id===formId);if(!form)return;
 const api=window.GravitySystem17,state=api.getState(),actor=s17Actor(),now=s17Now(),ctx=api.recordContext();
 const record={id:api.newId('S17'),recordId:api.newId(form.id),formId:form.id,formNo:form.no,formTitle:form.title,purpose:form.purpose,primaryOwner:form.owner,trigger:form.trigger,controlledOutput:form.output,recordState:'Draft',productKey:'',productName:'',standardVersion:'',scope:state.activeLocationId||'',channel:'',originatingTrigger:'',originatingSystem:'',originatingRecordKey:'',eventTime:'',eventTimezone:'',asOfDateTime:'',sourceAuthorityVersion:'',evidenceState:'Preliminary',accountableOwner:actor.name,supportingRoles:'',dueReviewTime:'',privacyClass:'Operational',qualityResult:'UNVERIFIED',safetySignal:'Unknown',specificFields:{},decisionResult:'',decisionRationale:'',decisionAuthority:'',decisionTime:'',handoffDestination:'',handoffReason:'',handoffState:'Prepared',receivingOwner:'',receivingDue:'',closureEvidence:'',verifier:'',closureDate:'',correctionReason:'',amendmentLink:'',handoffs:[],revision:0,revisionHistory:[],createdAt:now,updatedAt:now,companyId:ctx.companyId||'',locationId:ctx.locationId||'',sourceEnvironment:'gravity',actorMemberId:actor.id,actorName:actor.name,actorRole:actor.role};
 state.system17Records.unshift(record);S17_CURRENT_ID=record.id;api.addHistory('System 17','Development draft created',form.id+' · '+form.title,{system17RecordId:record.id});s17Open(record.id);s17DrawRecords();document.querySelector('#s17EditorSection')?.scrollIntoView({behavior:'smooth',block:'start'});
}
function s17Field(label,name,value,opts){
 opts=opts||{};const id='s17_'+String(name).replace(/[^A-Za-z0-9_-]/g,'_'),required=opts.required?' required':'',help=opts.help?'<small class="small">'+S17_ESCAPE(opts.help)+'</small>':'';
 if(opts.select)return '<div class="field"><label for="'+id+'">'+S17_ESCAPE(label)+(opts.required?' *':'')+'</label><select id="'+id+'" name="'+S17_ESCAPE(name)+'"'+required+'>'+s17OptionList(opts.select,value||opts.select[0])+'</select>'+help+'</div>';
 if(opts.kind==='textarea')return '<div class="field '+(opts.full?'full':'')+'"><label for="'+id+'">'+S17_ESCAPE(label)+(opts.required?' *':'')+'</label><textarea id="'+id+'" name="'+S17_ESCAPE(name)+'" rows="'+(opts.rows||3)+'" placeholder="'+S17_ESCAPE(opts.placeholder||'Enter a fact, source reference, rationale, or unresolved question.')+'"'+required+'>'+(S17_ESCAPE(value||''))+'</textarea>'+help+'</div>';
 return '<div class="field '+(opts.full?'full':'')+'"><label for="'+id+'">'+S17_ESCAPE(label)+(opts.required?' *':'')+'</label><input id="'+id+'" name="'+S17_ESCAPE(name)+'" type="text" value="'+S17_ESCAPE(value||'')+'"'+required+'>'+help+'</div>';
}
function s17Open(recordId){
 const r=s17Record(recordId);if(!r)return;S17_CURRENT_ID=r.id;
 const form=S17_FORMS.find(f=>f.id===r.formId);if(!form)return;
 const specific=(form.specificFields||[]).map((label,i)=>s17Field(label,'specific_'+i,r.specificFields?.[String(i)]||'',{kind:'textarea',rows:2,full:/CONDITIONAL|REPEATABLE/.test(label),help:/CONDITIONAL|REPEATABLE/.test(label)?'Optional; complete when the condition applies.':''})).join('');
 const body='<article class="card s17-editor-card">'+
  '<div class="s17-editor-heading"><div><span class="eyebrow">'+S17_ESCAPE(form.id)+' · Provisional control · No official tool ID</span><h3>'+S17_ESCAPE(form.title)+'</h3><p>'+S17_ESCAPE(form.purpose)+'</p></div><span class="status '+s17StatusClass(r.recordState||'Draft')+'">'+S17_ESCAPE(r.recordState||'Draft')+'</span></div>'+
  '<div class="callout s17-boundary"><strong>Boundary reminder</strong><p>'+S17_ESCAPE(form.decisionRule||'A completed form is evidence or a recommendation only; it does not authorize a downstream action.')+'</p><p>'+S17_ESCAPE(form.boundary||'Route work to the system that owns the decision.')+'</p></div>'+
  '<form id="s17RecordForm" data-s17-record="'+S17_ESCAPE(r.id)+'"><h4>Record identity and source</h4><p class="small">Form trigger: '+S17_ESCAPE(form.trigger)+' · Expected output: '+S17_ESCAPE(form.output)+'</p><div class="form-grid">'+
   s17Field('Record key','recordId',r.recordId||r.id)+
   s17Field('Record state','recordState',r.recordState||'Draft',{select:S17_RECORD_STATES,help:'Workflow state only; it is not product, document, or implementation approval.'})+
   s17Field('Product key','productKey',r.productKey,{required:true})+
   s17Field('Product name snapshot','productName',r.productName,{required:true})+
   s17Field('Product standard version','standardVersion',r.standardVersion)+
   s17Field('Location / scope','scope',r.scope)+
   s17Field('Channel','channel',r.channel)+
   s17Field('Originating trigger','originatingTrigger',r.originatingTrigger)+
   s17Field('Originating system','originatingSystem',r.originatingSystem)+
   s17Field('Originating record key','originatingRecordKey',r.originatingRecordKey)+
   s17Field('Observed / event time','eventTime',r.eventTime)+
   s17Field('Event timezone','eventTimezone',r.eventTimezone)+
   s17Field('As-of date / time','asOfDateTime',r.asOfDateTime)+
   s17Field('Source authority and version','sourceAuthorityVersion',r.sourceAuthorityVersion,{required:true})+
   s17Field('Evidence state','evidenceState',r.evidenceState||'Preliminary',{select:S17_EVIDENCE_STATES,help:'Verified evidence requires an identified source and version.'})+
   s17Field('Accountable owner','accountableOwner',r.accountableOwner,{required:true})+
   s17Field('Supporting roles','supportingRoles',r.supportingRoles)+
   s17Field('Due / review time','dueReviewTime',r.dueReviewTime)+
   s17Field('Privacy classification','privacyClass',r.privacyClass||'Operational',{select:S17_PRIVACY_CLASSES})+
   s17Field('Quality result','qualityResult',r.qualityResult||'UNVERIFIED',{select:S17_QUALITY_RESULTS})+
   s17Field('Safety signal or critical defect present?','safetySignal',r.safetySignal||'Unknown',{select:['Unknown','No','Yes'],help:'Yes or CRITICAL_DEFECT requires immediate System 11 routing and same-shift containment through System 16.'})+
  '</div><h4>Form-specific evidence</h4><div class="form-grid">'+specific+'</div>'+
  '<h4>Decision, handoff, verification, and correction</h4><div class="form-grid">'+
   s17Field('Decision / result','decisionResult',r.decisionResult,{kind:'textarea'})+
   s17Field('Decision rationale and material evidence links','decisionRationale',r.decisionRationale,{kind:'textarea',full:true})+
   s17Field('Decision authority (external, if applicable)','decisionAuthority',r.decisionAuthority,{help:'Record the actual authorized decision maker; this form does not grant authority.'})+
   s17Field('Decision time','decisionTime',r.decisionTime)+
   s17Field('Handoff destination','handoffDestination',r.handoffDestination||'',{select:S17_SYSTEMS.map(x=>x[0]),help:'Choosing a system only prepares a handoff record. It does not send or assign work.'})+
   s17Field('Handoff reason','handoffReason',r.handoffReason,{kind:'textarea'})+
   s17Field('Handoff state','handoffState',r.handoffState||'Prepared',{select:S17_HANDOFF_STATES,help:'Sent or accepted are recorded assertions; Gravity does not send notifications from this prototype.'})+
   s17Field('Receiving owner','receivingOwner',r.receivingOwner)+
   s17Field('Receiving due point','receivingDue',r.receivingDue)+
   s17Field('Closure evidence, verifier, and date','closureEvidence',r.closureEvidence,{kind:'textarea'})+
   s17Field('Verifier','verifier',r.verifier)+
   s17Field('Closure date','closureDate',r.closureDate)+
   s17Field('Correction reason / amendment link','correctionReason',r.correctionReason,{kind:'textarea'})+
   s17Field('Amendment link','amendmentLink',r.amendmentLink)+
  '</div><div id="s17SafetyAlert"></div><div class="actions"><button type="submit" class="btn dark">Save record</button><button type="button" class="btn ghost" id="s17PrepareHandoff">Prepare handoff</button><button type="button" class="btn ghost" id="s17PrepareSafety">Prepare System 11 + System 16 handoffs</button><button type="button" class="btn ghost" id="s17CloseEditor">Close editor</button></div><p class="small">Revision '+Number(r.revision||0)+' · Created '+S17_ESCAPE(s17FormatTime(r.createdAt))+' by '+S17_ESCAPE(r.actorName||'Unassigned user')+' · Last updated '+S17_ESCAPE(s17FormatTime(r.updatedAt))+' · Browser history is not tamper-proof.</p></form>'+
  '<div id="s17RevisionHistory" class="s17-history"></div><div id="s17Handoffs" class="s17-handoffs"></div></article>';
 document.querySelector('#s17Editor').innerHTML=body;
 const f=document.querySelector('#s17RecordForm');f.addEventListener('submit',e=>{e.preventDefault();if(f.reportValidity())s17SaveFromForm(f)});
 document.querySelector('#s17CloseEditor').onclick=()=>{S17_CURRENT_ID='';document.querySelector('#s17Editor').innerHTML='<div class="empty">Choose a form or open an existing System 17 record.</div>'};
 document.querySelector('#s17PrepareHandoff').onclick=()=>{if(f.reportValidity()){s17SaveFromForm(f,true);s17PrepareHandoff(false)}};
 document.querySelector('#s17PrepareSafety').onclick=()=>{if(f.reportValidity()){s17SaveFromForm(f,true);s17PrepareHandoff(true)}};
 s17RenderSafety();s17RenderHistory(r);s17RenderHandoffs(r);
}
function s17SaveFromForm(form,quiet){
 const r=s17Record(form.dataset.s17Record);if(!r)return;
 const before=JSON.parse(JSON.stringify(r)),fd=new FormData(form),actor=s17Actor(),now=s17Now(),specific={};
 for(const [key,value] of fd.entries()){if(key.startsWith('specific_'))specific[key.slice(9)]=String(value).trim();else r[key]=String(value).trim()}
 r.specificFields=specific;r.updatedAt=now;r.actorMemberId=actor.id;r.actorName=actor.name;r.actorRole=actor.role;
 const st=window.GravitySystem17.getState();r.companyId=st.activeCompanyId||r.companyId||'';r.locationId=st.activeLocationId||r.locationId||'';
 r.revision=Number(r.revision||0)+1;r.revisionHistory=Array.isArray(r.revisionHistory)?r.revisionHistory:[];
 r.revisionHistory.unshift({revision:r.revision,changedAt:now,actorMemberId:actor.id,actorName:actor.name,actorRole:actor.role,previousRecord:before,recordState:r.recordState||'Draft'});
 window.GravitySystem17.saveState();window.GravitySystem17.addHistory('System 17','Development record saved',r.formId+' · '+(r.productName||'Product not named')+' · revision '+r.revision,{system17RecordId:r.id});
 s17DrawRecords();if(!quiet)s17Toast('Record saved to this browser. It has not been sent to another system.');s17RenderSafety();s17RenderHistory(r);s17RenderHandoffs(r);
}
function s17RenderSafety(){
 const r=s17Record(S17_CURRENT_ID),host=document.querySelector('#s17SafetyAlert');if(!r||!host)return;
 const flagged=r.safetySignal==='Yes'||r.qualityResult==='CRITICAL_DEFECT';
 host.innerHTML=flagged?'<div class="callout s17-critical" role="alert"><strong>Immediate escalation required.</strong><p>Use existing System 11 safety controls now and route same-shift containment through System 16. This prototype does not send the alert or replace those procedures.</p></div>':'';
}
function s17PrepareHandoff(safety){
 const r=s17Record(S17_CURRENT_ID);if(!r)return;
 const destinations=safety||r.safetySignal==='Yes'||r.qualityResult==='CRITICAL_DEFECT'?['System 11','System 16']:[r.handoffDestination].filter(Boolean);
 if(!destinations.length){s17Toast('Choose a receiving system before preparing a handoff.');return}
 const actor=s17Actor(),now=s17Now();r.handoffs=Array.isArray(r.handoffs)?r.handoffs:[];
 for(const destination of destinations)r.handoffs.unshift({id:window.GravitySystem17.newId('S17HO'),destination,reason:String(r.handoffReason||'Product-quality evidence requires a decision from the owning system.'),recordId:r.recordId,recordedAt:now,state:'Prepared',receivingOwner:r.receivingOwner||'',receivingDue:r.receivingDue||'',preparedBy:actor.name,preparedByMemberId:actor.id,sourceEnvironment:'gravity',notificationSent:false});
 r.updatedAt=now;r.revision=Number(r.revision||0)+1;r.revisionHistory=r.revisionHistory||[];r.revisionHistory.unshift({revision:r.revision,changedAt:now,actorMemberId:actor.id,actorName:actor.name,actorRole:actor.role,event:'Handoff packet prepared',destinations});
 window.GravitySystem17.saveState();window.GravitySystem17.addHistory('System 17','Handoff packet prepared',r.formId+' · '+destinations.join(', ')+' · no notification sent',{system17RecordId:r.id});
 s17DrawRecords();s17RenderHistory(r);s17RenderHandoffs(r);s17RenderSafety();s17Toast('Handoff packet prepared. Contact the receiving system through its approved channel; nothing was sent.');
}
function s17RenderHistory(r){
 const host=document.querySelector('#s17RevisionHistory');if(!host)return;const rows=(r.revisionHistory||[]).slice(0,12);
 host.innerHTML=rows.length?'<details class="s17-details"><summary>Browser revision history ('+rows.length+')</summary><ol>'+rows.map(x=>'<li><strong>Revision '+x.revision+'</strong> · '+S17_ESCAPE(s17FormatTime(x.changedAt))+' · '+S17_ESCAPE(x.actorName||'Unassigned user')+(x.event?' · '+S17_ESCAPE(x.event):'')+'</li>').join('')+'</ol><p class="small">This history is stored in browser data and is not tamper-proof or an authoritative audit trail.</p></details>':'<p class="small">No revisions have been recorded.</p>';
}
function s17RenderHandoffs(r){
 const host=document.querySelector('#s17Handoffs');if(!host)return;const rows=r.handoffs||[];
 host.innerHTML=rows.length?'<div class="s17-handoff-list"><h4>Prepared handoffs</h4>'+rows.map(h=>'<article class="callout"><strong>'+S17_ESCAPE(h.destination)+' · '+S17_ESCAPE(s17SystemLabel(h.destination))+'</strong><p>'+S17_ESCAPE(h.reason)+'</p><p class="small">'+S17_ESCAPE(h.state)+' · '+S17_ESCAPE(s17FormatTime(h.recordedAt))+' · Notification sent: no</p></article>').join('')+'</div>':'';
}
function s17DrawRecords(){
 const host=document.querySelector('#s17RecordsTable');if(!host)return;
 const rows=s17Store().slice().sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
 const table=rows.length?'<table class="table"><thead><tr><th>Form</th><th>Product / version</th><th>Record state</th><th>Quality</th><th>Owner</th><th>Updated</th><th></th></tr></thead><tbody>'+rows.map(r=>'<tr><td><strong>'+S17_ESCAPE(r.formId)+'</strong><br>'+S17_ESCAPE(r.formTitle)+'</td><td>'+S17_ESCAPE(r.productName||'Product not named')+'<br><span class="small">'+S17_ESCAPE(r.productKey||'No product key')+' · '+S17_ESCAPE(r.standardVersion||'No version')+'</span></td><td><span class="status '+s17StatusClass(r.recordState||'Draft')+'">'+S17_ESCAPE(r.recordState||'Draft')+'</span></td><td><span class="status '+s17StatusClass(r.qualityResult||'UNVERIFIED')+'">'+S17_ESCAPE(r.qualityResult||'UNVERIFIED')+'</span></td><td>'+S17_ESCAPE(r.accountableOwner||'Unassigned')+'</td><td>'+S17_ESCAPE(s17FormatTime(r.updatedAt))+'</td><td><button type="button" class="btn ghost" data-s17-open="'+S17_ESCAPE(r.id)+'">Open</button></td></tr>').join('')+'</tbody></table>':'<div class="empty">No System 17 records yet. Start a form to create the first draft.</div>';
 host.innerHTML=table;const count=document.querySelector('#s17RecordCount');if(count)count.textContent=rows.length;
}
function s17Export(){
 const data=s17Store();if(!data.length){s17Toast('There are no System 17 records to download.');return}
 const blob=new Blob([JSON.stringify({exportedAt:s17Now(),source:'System 17 controlled-development prototype',records:data},null,2)],{type:'application/json'}),a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='gravity-system-17-development-records-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function s17Toast(message){const t=document.querySelector('#s17Toast');if(!t)return;t.textContent=message;t.classList.add('visible');clearTimeout(t._timer);t._timer=setTimeout(()=>t.classList.remove('visible'),4200)}
