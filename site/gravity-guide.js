(()=>{
const KEY='gravityGuideV2';let db=window.__GRAVITY_GUIDE_REGISTRY__||null,state={topic:null,last:null,history:[]};
const $=s=>document.querySelector(s), root=$('#gravity-guide-root'),launch=$('#gravity-guide-launcher'),panel=$('#gravity-guide-panel'),close=$('#gravity-guide-close'),form=$('#gravity-guide-form'),input=$('#gravity-guide-input'),messages=$('#gravity-guide-messages'),starters=$('#gravity-guide-starters'),reset=$('#gravity-guide-reset');if(!root)return;
const norm=s=>(s||'').toLowerCase().replace(/[^a-z0-9&'\-\s]/g,' ').replace(/\s+/g,' ').trim();
const words=s=>norm(s).split(' ').filter(x=>x.length>2&&!['the','and','for','with','this','that','from','your','you','are','can','how','what','where','need','help'].includes(x));
try{Object.assign(state,JSON.parse(sessionStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{sessionStorage.setItem(KEY,JSON.stringify(state))}catch(e){}};
let collisionFrame=0;
function overlaps(a,b){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top}
function guideOverlapsCard(){
  if(!launch||launch.hidden||!panel.hidden)return false;
  const guide=launch.getBoundingClientRect();
  return Array.from(document.querySelectorAll('.system-card')).some(card=>{
    const rect=card.getBoundingClientRect();
    return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth&&overlaps(guide,rect);
  });
}
function updateGuidePosition(){
  if(!root||!launch||launch.hidden||!panel.hidden){root.classList.remove('gg-avoid-overlap');return}
  if(!document.querySelector('.system-card')){root.style.left='';root.style.right='';root.style.top='';root.style.bottom='';root.classList.remove('gg-avoid-overlap');return}
  const header=document.querySelector('.site-header');
  const top=Math.max(78,(header?header.getBoundingClientRect().bottom:0)+12);
  const positions=[
    {left:'',right:'22px',top:'',bottom:'22px'},
    {left:'22px',right:'',top:'',bottom:'22px'},
    {left:'',right:'22px',top:top+'px',bottom:''},
    {left:'22px',right:'',top:top+'px',bottom:''}
  ];
  for(const pos of positions){
    root.style.left=pos.left;root.style.right=pos.right;root.style.top=pos.top;root.style.bottom=pos.bottom;
    if(!guideOverlapsCard()){root.classList.remove('gg-avoid-overlap');return}
  }
  root.classList.add('gg-avoid-overlap');
}
function scheduleGuidePosition(){
  if(collisionFrame)return;
  collisionFrame=requestAnimationFrame(()=>{collisionFrame=0;updateGuidePosition()});
}
window.addEventListener('scroll',scheduleGuidePosition,{passive:true});
window.addEventListener('resize',scheduleGuidePosition,{passive:true});
setTimeout(scheduleGuidePosition,0);
function add(role,text,actions=[],choices=[]){const n=document.createElement('div');n.className='gg-message '+role;const p=document.createElement('p');p.textContent=text;n.appendChild(p);if(actions.length){const d=document.createElement('div');d.className='gg-actions';actions.forEach((a,i)=>{if(!a||!a.url)return;const x=document.createElement('a');x.href=a.url;x.textContent=a.label||'Open';if(i===0)x.className='primary';d.appendChild(x)});n.appendChild(d)}if(choices.length){const d=document.createElement('div');d.className='gg-choices';choices.forEach(c=>{const b=document.createElement('button');b.type='button';b.textContent=c;b.onclick=()=>ask(c);d.appendChild(b)});n.appendChild(d)}messages.appendChild(n);requestAnimationFrame(()=>{const b=panel.querySelector('.gg-body');b.scrollTop=b.scrollHeight})}
const res=id=>db?.resources?.find(r=>r.id===id);
function resourceScore(r,q){if(!r.public_recommend||!['live','in_development'].includes(r.status))return -99;const nq=norm(q),qw=words(q);let s=0,nm=norm(r.name),pur=norm(r.purpose),kw=(r.keywords||[]).map(norm),tags=(r.tags||[]).map(norm);if(nq===nm)s+=30;if(nq.includes(nm)&&nm.length>5)s+=14;for(const w of qw){if(nm.includes(w))s+=5;if(pur.includes(w))s+=2;if(kw.some(k=>k===w||k.includes(w)))s+=3;if(tags.some(t=>t.includes(w)))s+=3}if(/book|workbook/.test(nq)&&/book|workbook/.test(r.type))s+=4;if(/form|checklist|log|sheet|worksheet/.test(nq)&&/(form|checklist|log|sheet|worksheet)/.test(nm+' '+r.type))s+=5;if(/system/.test(nq)&&r.type==='operating_system')s+=5;return s}
function topResources(q,limit=2){return (db?.resources||[]).map(r=>({r,s:resourceScore(r,q)})).filter(x=>x.s>=5).sort((a,b)=>b.s-a.s).slice(0,limit).map(x=>x.r)}
function detectIntent(q){const nq=norm(q);let best=null,score=0;for(const i of db?.intents||[]){let s=0;for(const p of i.patterns||[]){const np=norm(p);if(nq.includes(np))s+=8;else{const hits=words(np).filter(w=>nq.includes(w)).length;s+=hits*2}}if(s>score){score=s;best=i}}return score>=4?best:null}
function actionFor(r,label){return r?{label:label||('Open '+r.name),url:r.url}:null}
function direct(i,q){const r=res(i.primary_resource);if(i.id==='personalize_existing')return{text:'Yes. Use Gravity Forms Personalizer when you already have a Gravity form or supported material and want to adapt it for your restaurant.',actions:[actionFor(r,'Open Forms Personalizer'),actionFor(res('gravity-document-studio'),'Create a New Document')]};if(i.id==='create_document')return{text:'Use Gravity Document Studio when you need to create a new restaurant-specific document rather than personalize an existing one.',actions:[actionFor(r,'Open Document Studio')]};if(i.id==='schedule')return{text:'Start with Gravity Shift Lab. It brings scheduling, staffing, availability, qualifications, coverage, planned hours, and labor decisions into one workspace.',actions:[actionFor(r,'Open Shift Lab'),actionFor(res('gravity-numbers-lab'),'Calculate Labor First')]};if(i.id==='coverage')return{text:'Use Gravity Shift Lab to work through coverage using availability, qualifications, existing shifts, and planned-hour or overtime concerns.',actions:[actionFor(r,'Find Coverage')]};if(i.id==='calculate')return{text:'Use Gravity Numbers Lab for restaurant calculations such as labor, food cost, recipe cost, yield, margin, markup, inventory, productivity, sales, and pars.',actions:[actionFor(r,'Open Numbers Lab')]};if(i.id==='sop')return{text:'Start by checking the current SOP masters first. Gravity SOP Foundry has 525 controlled masters across Volumes 1, 2, and 3, and it is the place to customize or build the procedure you need.',actions:[actionFor(r,'Open SOP Foundry'),actionFor(res('standards-library'),'Browse SOP Library')]};if(i.id==='ai_prompts')return{text:'The Restaurant AI Prompts & Systems Workbook currently contains 400 prompts. Use the prompt search to find the one closest to the work you are doing.',actions:[actionFor(r,'Search 400 Prompts')]};if(i.id==='start')return{text:'Tell me which area is creating the most pressure right now. I will narrow it to the shortest useful Gravity path.',choices:['Labor & Scheduling','Food Cost & Inventory','Hiring & Retention','Training','Guest Service','Management','SOPs & Procedures','Forms & Documents','Sales & Performance']};return{text:r?.purpose||db.principles.unknown_answer,actions:[actionFor(r,i.action)]}}
function generic(q){const hits=topResources(q,3);if(!hits.length)return{text:db?.principles?.unknown_answer||'I do not have a verified Gravity answer for that yet.',actions:[actionFor(res('start-here'),'Start Here')]};const a=hits[0],b=hits[1];let text=a.purpose||(`${a.name} is the closest current Gravity resource for that question.`);if(a.status==='in_development'&&a.status_note)text=a.status_note;const acts=[actionFor(a,'Open '+a.name)];if(b&&resourceScore(a,q)-resourceScore(b,q)<=3)acts.push(actionFor(b,'Also Consider '+b.name));return{text,actions:acts}}
function ask(q){q=(q||'').trim();if(!q)return;add('user',q);starters.hidden=true;let i=detectIntent(q),out=i?direct(i,q):generic(q);if(i){state.topic=i.id;state.last=i.primary_resource}state.history.push({role:'user',text:q},{role:'guide',text:out.text});state.history=state.history.slice(-12);save();add('guide',out.text,out.actions||[],out.choices||[])}
function open(){panel.hidden=false;launch.hidden=true;launch.setAttribute('aria-expanded','true');if(!messages.children.length){const path=location.pathname.replace(/^\//,'').replace(/\/$/,'')||'index',current=res(path);add('guide',current?`I can help with this page or any other part of Gravity. ${current.purpose||'What are you trying to accomplish?'}`:'Ask in normal language. You do not need to know which Gravity product you need.')}setTimeout(()=>input.focus(),0)}
function shut(){panel.hidden=true;launch.hidden=false;launch.setAttribute('aria-expanded','false')}
function restart(){state={topic:null,last:null,history:[]};try{sessionStorage.removeItem(KEY)}catch(e){}messages.innerHTML='';starters.hidden=false;add('guide','What are you trying to do, fix, find, understand, or improve?');input.focus()}
launch.onclick=open;close.onclick=shut;reset.onclick=restart;form.onsubmit=e=>{e.preventDefault();const q=input.value;input.value='';ask(q)};root.addEventListener('click',e=>{const b=e.target.closest('[data-gg-question]');if(b)ask(b.dataset.ggQuestion||b.textContent)});
if(!db){add('guide','Gravity Guide is temporarily unavailable. Use Start Here, Gravity Assist, the Operating Systems, Forms & Tools, Books, or the Help Center.');}
})();
