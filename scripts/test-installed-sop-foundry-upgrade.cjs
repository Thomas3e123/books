'use strict';
// Old October 19 SOP Foundry installer -> new candidate using the SAME isolated
// Windows profile. Synthetic records only. GitHub Windows runner only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),cp=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
if(process.platform!=='win32'||process.env.GITHUB_ACTIONS!=='true')
 throw Error('This test is permitted only on an ephemeral Windows GitHub Actions runner');
const phase=process.argv[2],exe=process.argv[3];
if(!['seed','verify','recover'].includes(phase)||!exe||!fs.existsSync(exe))
 throw Error('Usage: node test-installed-sop-foundry-upgrade.cjs seed|verify|recover installed-exe');
const runner=path.resolve(process.env.RUNNER_TEMP||'C:/not-a-runner');
const root=path.resolve(process.env.UPGRADE_TEST_ROOT||'C:/missing-upgrade-root');
if(!root.toLowerCase().startsWith(runner.toLowerCase()+path.sep))throw Error('Test profile must be under RUNNER_TEMP');
const roaming=path.join(root,'Roaming'),local=path.join(root,'Local');
fs.mkdirSync(roaming,{recursive:true});fs.mkdirSync(local,{recursive:true});
const SNAPSHOT=path.join(root,'sop-foundry-synthetic-snapshot.json'),PORT=phase==='seed'?19651:(phase==='verify'?19652:19653);
const browserProfile=path.join(root,'ChromiumProfile');
let child,client;
function getJson(url){return new Promise((resolve,reject)=>{
 const req=http.get(url,{timeout:1800},res=>{let body='';res.setEncoding('utf8');res.on('data',x=>body+=x);res.on('end',()=>{try{resolve(JSON.parse(body))}catch(e){reject(e)}})});
 req.on('timeout',()=>req.destroy(Error('CDP HTTP timeout')));req.on('error',reject);
})}
async function findPage(){
 for(let i=0;i<100;i++){
  try{
   const pages=await getJson('http://127.0.0.1:'+PORT+'/json/list');
   const p=pages.find(x=>x.type==='page'&&x.webSocketDebuggerUrl&&/gravityfoundry:\/\/app\/apps\/sop-foundry\//.test(x.url||''));
   if(p)return p;
  }catch{}await delay(500)
 }throw Error('Could not discover SOP Foundry window on localhost-only DevTools port');
}
async function connect(page){
 const ws=new WebSocket(page.webSocketDebuggerUrl),pending=new Map();let seq=0;
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Local DevTools websocket timeout')),10000);
  ws.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});
  ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Local DevTools websocket connection failed'))},{once:true});
 });
 ws.addEventListener('message',event=>{
  let msg;try{msg=JSON.parse(event.data)}catch{return}
  let p=pending.get(msg.id);if(!p)return;clearTimeout(p.timer);pending.delete(msg.id);
  if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
 });
 return {eval:async expression=>{
  const id=++seq;
  let response=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(id);reject(Error('Renderer evaluate timed out'))},30000);
   pending.set(id,{timer,resolve,reject});
   ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}))
  });
  if(response.exceptionDetails)throw Error('Renderer exception: '+JSON.stringify(response.exceptionDetails));
  return response.result?.value;
 },close:()=>ws.close()};
}


const SOP_ID='synthetic_foundry_upgrade_sop_01';
const BRAND='Synthetic QA Restaurant — NO CUSTOMER DATA';
const proposed=()=>({
 id:SOP_ID,title:'Synthetic opening station test',purpose:'Safeguard existing SOPs across Windows upgrades.',
 role:'Synthetic station employee',frequency:'Every shift',
 steps:['Inspect synthetic workstation.','Record synthetic verification.'],
 checks:'Synthetic manager reviews test.',records:'Test-only shift log.',
 correction:'Repeat synthetic inspection.',safety:'Use approved safety standards.',
 approvedBy:'QA Reviewer',effectiveDate:'2026-12-18',trainingRequirement:'review',
 changeSummary:'Test the installed upgrade',status:'Draft',isSample:false
});
async function login(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 for(let n=0;n<60;n++){
  const r=await fetch('/api/room-access').then(x=>x.json()).catch(()=>({}));
  if(r.role==='build')return true;
  const form=document.querySelector('#entry');
  if(form){
   document.querySelector('[data-room="build"]').click();
   document.querySelector('#pin').value='0000';
   form.requestSubmit();
   return true;
  }
  await wait(110);
 }
 throw Error('Could not enter isolated Build Room with documented smoke PIN');
}
async function readyForSops(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 for(let n=0;n<240;n++){
  try{
   const auth=await fetch('/api/room-access').then(x=>x.json());
   if(auth.role==='build'&&window.GravityFoundryWeb){
    const state=await window.GravityFoundryWeb.load();
    if(state?.workroom?.sops?.length>=525&&document.querySelector('#app .gravity-hero'))return true;
   }
  }catch{}
  await wait(170);
 }
 throw Error('Installed SOP Foundry did not finish importing its 525 master SOPs');
}
async function seed(){
 const api=window.GravityFoundryWeb,state=await api.load();
 if(!state?.workroom?.sops?.length)throw Error('Old Foundry has no SOP library');
 if(state.workroom.sops.some(x=>x.id===SOP_ID))throw Error('Synthetic record unexpectedly pre-exists');
 const clean=structuredClone(state);
 clean.branding={...clean.branding,name:BRAND};
 clean.workroom={...clean.workroom,sops:[...clean.workroom.sops,PROPOSED_SOP]};
 await api.save(clean);
 const reread=await api.load();
 if(reread.branding?.name!==BRAND||!reread.workroom?.sops?.some(x=>x.id===SOP_ID))
  throw Error('Old installer did not save the synthetic manager branding and SOP');
 return {branding:reread.branding.name,id:SOP_ID,
  sop:reread.workroom.sops.find(x=>x.id===SOP_ID),
  count:reread.workroom.sops.length,published:!!reread.publishedSops[SOP_ID]};
}
async function verify(){
 const api=window.GravityFoundryWeb,state=await api.load();
 const same=state.workroom?.sops?.find(x=>x.id===SOP_ID);
 if(state.branding?.name!==BRAND||!same)throw Error('Manager branding or SOP lost across installation');
 if(same.title!==PROPOSED_SOP.title||same.steps?.length!==2||
    same.steps?.[0]!==PROPOSED_SOP.steps[0])
  throw Error('Original synthetic SOP text changed in the newer application');
 if(state.publishedSops[SOP_ID])throw Error('Draft SOP was published without approval after upgrade');
 const next=structuredClone(state),extra={
  ...PROPOSED_SOP,id:'synthetic_foundry_post_upgrade_02',
  title:'Second synthetic QA-only SOP'};
 next.workroom={...next.workroom,sops:[...next.workroom.sops,extra]};
 await api.save(next);
 const reread=await api.load();
 if(!reread.workroom.sops.some(x=>x.id===extra.id))
  throw Error('New installer cannot save additional SOPs');
 return {branding:reread.branding.name,id:SOP_ID,sop:same,
  count:reread.workroom.sops.length,published:!!reread.publishedSops[SOP_ID],
  postUpgradeId:extra.id};
}
async function recover(){
 const state=await window.GravityFoundryWeb.load();
 const original=state.workroom?.sops?.find(x=>x.id===SOP_ID);
 if(state.branding?.name!==BRAND||!original||original.title!==PROPOSED_SOP.title||
    original.steps?.length!==2||original.steps?.[0]!==PROPOSED_SOP.steps[0])
  throw Error('Recovered Foundry owner branding or draft SOP incomplete');
 if(state.publishedSops[SOP_ID])throw Error('Previously unpublished draft became public');
 if(state.workroom.sops.some(x=>x.id==='synthetic_foundry_post_upgrade_02'))
  throw Error('Recovered prior snapshot unexpectedly includes later new SOP');
 return {branding:state.branding.name,id:SOP_ID,sop:original,
   count:state.workroom.sops.length,published:!!state.publishedSops[SOP_ID]};
}
async function run(){
 try{
  const env={...process.env,APPDATA:roaming,LOCALAPPDATA:local,
   GRAVITY_FOUNDRY_SMOKE:'',GRAVITY_DISABLE_USAGE_ANALYTICS:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  child=cp.spawn(exe,['--user-data-dir='+browserProfile,
   '--remote-debugging-address=127.0.0.1','--remote-debugging-port='+PORT],
   {cwd:path.dirname(exe),env,windowsHide:false,stdio:'ignore'});
  child.on('error',e=>console.error('Foundry executable launch error: '+e.message));
  const page=await findPage();client=await connect(page);
  try{await client.eval('('+login.toString()+')()')}catch(e){
   // A successful login navigates the current renderer, which may destroy
   // an in-flight DevTools evaluation context; the next step validates role.
   if(!/context|execution|navigat/i.test(String(e)))throw e;
  }
  const delayMs=ms=>new Promise(r=>setTimeout(r,ms));
  await delayMs(900);
  await client.eval('('+readyForSops.toString()+')()');
  const args='const SOP_ID='+JSON.stringify(SOP_ID)+';const BRAND='+JSON.stringify(BRAND)+
   ';const PROPOSED_SOP='+JSON.stringify(proposed())+';';
  if(phase==='seed'){
   const original=await client.eval('(async()=>{'+args+'return await ('+seed.toString()+')()})()');
   assert.equal(original.branding,BRAND);assert.equal(original.published,false);
   fs.writeFileSync(SNAPSHOT,JSON.stringify(original,null,2)+'\n');
   console.log('PASS: October Foundry saved synthetic restaurant branding and draft SOP without publishing it');
  }else if(phase==='recover'){
   assert.ok(fs.existsSync(SNAPSHOT),'Original installed Foundry snapshot missing');
   const before=JSON.parse(fs.readFileSync(SNAPSHOT,'utf8'));
   const after=await client.eval('(async()=>{'+args+'return await ('+recover.toString()+')()})()');
   assert.equal(after.branding,before.branding);
   assert.deepEqual(after.sop,before.sop,'Restored Foundry draft differs from original saved SOP');
   assert.equal(after.count,before.count,'Foundry catalog count changed after prior profile recovery');
   assert.equal(after.published,false);
   console.log('PASS: offline protected profile recovered Foundry branding and the unpublished original draft');
  }else{
   assert.ok(fs.existsSync(SNAPSHOT),'Original installed Foundry snapshot missing');
   const before=JSON.parse(fs.readFileSync(SNAPSHOT,'utf8'));
   const after=await client.eval('(async()=>{'+args+'return await ('+verify.toString()+')()})()');
   assert.equal(after.branding,before.branding);
   assert.deepEqual(after.sop,before.sop,'Synthetic SOP altered after in-place upgrade');
   assert.equal(after.published,false);
   assert.ok(after.count>=before.count+1,'Cannot save a new SOP after upgrade');
   console.log('PASS: current installed Foundry preserved branded restaurant and synthetic SOP draft, and can save new SOP');
  }
  await delay(500);
  const storage=path.join(browserProfile,'IndexedDB');
  assert.ok(fs.existsSync(storage),'Foundry IndexedDB not stored in isolated Windows Chromium profile');
  assert.ok(fs.readdirSync(storage).length>0,'No stored IndexedDB found in isolated profile');
  console.log('Confirmed persistent SOP data in the isolated Chromium IndexedDB directory');
 }finally{
  if(client){try{await client.eval('window.close()')}catch{}client.close();}
  await delay(900);
  if(child?.pid){try{cp.spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{timeout:8000,stdio:'ignore'});}catch{}}
 }
}
run().catch(err=>{console.error('FAILED installed SOP Foundry upgrade:',err.stack||err);process.exitCode=1});
