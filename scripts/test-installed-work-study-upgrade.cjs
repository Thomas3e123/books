'use strict';
// Old October 19 Work Study installer -> new candidate using the SAME isolated
// Windows profile. Synthetic records only. GitHub Windows runner only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),cp=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
if(process.platform!=='win32'||process.env.GITHUB_ACTIONS!=='true')
 throw Error('This test is permitted only on an ephemeral Windows GitHub Actions runner');
const phase=process.argv[2],exe=process.argv[3];
if(!['seed','verify','recover'].includes(phase)||!exe||!fs.existsSync(exe))
 throw Error('Usage: node test-installed-work-study-upgrade.cjs seed|verify|recover installed-exe');
const runner=path.resolve(process.env.RUNNER_TEMP||'C:/not-a-runner');
const root=path.resolve(process.env.UPGRADE_TEST_ROOT||'C:/missing-upgrade-root');
if(!root.toLowerCase().startsWith(runner.toLowerCase()+path.sep))throw Error('Test profile must be under RUNNER_TEMP');
const roaming=path.join(root,'Roaming'),local=path.join(root,'Local');
fs.mkdirSync(roaming,{recursive:true});fs.mkdirSync(local,{recursive:true});
const SNAPSHOT=path.join(root,'work-study-synthetic-snapshot.json'),PORT=phase==='seed'?19551:(phase==='verify'?19552:19553);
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
   const p=pages.find(x=>x.type==='page'&&x.webSocketDebuggerUrl&&/index\.html/.test(x.url||''));
   if(p)return p;
  }catch{}await delay(500)
 }throw Error('Could not discover Work Study window on localhost-only DevTools port');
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

const STUDY_ID='synthetic_upgrade_study_001';
const STUDY_NAME='SYNTHETIC Work Study (No Customer Data)';
const EVIDENCE_ID=STUDY_ID;
const expected=()=>{
 const s={id:STUDY_ID,title:STUDY_NAME,problem:'Verify safe Work Study saved-data migration',
  status:'Draft',createdAt:'2026-10-19T12:00:00.000Z',
  location:'SYNTHETIC SERVICE LINE',measuredSeconds:82,steps:[{label:'Synthetic order task',seconds:82}]};
 const evidence={packageType:'gravity-work-study-evidence-package',packageVersion:1,studyId:EVIDENCE_ID,
  study:{...s},observations:[{step:'Synthetic step',seconds:82}],recoveryProof:'NO REAL DATA'};
 return {study:s,evidence};
};
async function ready(){
 for(let n=0;n<100;n++){
  if(window.gravityDesktop&&typeof window.gravityDesktop.saveStudy==='function'&&
    typeof window.gravityDesktop.saveEvidencePackage==='function'&&
    typeof window.gravityDesktop.loadStudy==='function')return true;
  await new Promise(r=>setTimeout(r,110));
 }
 throw Error('Actual Work Study desktop APIs not found');
}
async function seed(){
 const fixture=EXPECTED_FIXTURE;
 const api=window.gravityDesktop;
 const before=await api.info();
 const study=await api.saveStudy(fixture.study);
 if(study.id!==fixture.study.id||study.measuredSeconds!==82)throw Error('Original installed app could not save study');
 await api.saveEvidencePackage(fixture.evidence);
 const retrieved=await api.loadStudy(fixture.study.id);
 const evidence=await api.loadEvidencePackage(fixture.study.id);
 const list=await api.listStudies();
 if(!retrieved||retrieved.id!==fixture.study.id||!list.some(x=>x.id===fixture.study.id))
  throw Error('Original installed app failed to reopen the saved synthetic study');
 if(!evidence||evidence.observations?.[0]?.seconds!==82)
  throw Error('Original installed app failed to reopen complete evidence package');
 if(!before.dataPath)throw Error('Old app did not return persistent data path');
 return {study:retrieved,evidence,dataPath:before.dataPath,version:before.version};
}
async function verify(){
 const fixture=EXPECTED_FIXTURE,api=window.gravityDesktop;
 const info=await api.info();
 const study=await api.loadStudy(fixture.study.id);
 const evidence=await api.loadEvidencePackage(fixture.study.id);
 const list=await api.listStudies();
 const eList=await api.listEvidencePackages();
 if(!study||!evidence||!list.some(x=>x.id===fixture.study.id)||!eList.some(x=>x.id===fixture.study.id))
  throw Error('Evidence or study disappeared after in-place installation');
 if(study.title!==fixture.study.title||study.problem!==fixture.study.problem||
    study.measuredSeconds!==82||study.steps?.[0]?.seconds!==82||
    study.location!==fixture.study.location)
  throw Error('Saved original Work Study details changed across the upgrade');
 if(evidence.study?.id!==fixture.study.id||evidence.observations?.[0]?.seconds!==82||
    evidence.recoveryProof!=='NO REAL DATA')
  throw Error('Complete saved evidence changed across the upgrade');
 const afterSave=await api.saveStudy({...study,status:'Reviewed'});
 const reread=await api.loadStudy(study.id);
 if(afterSave.status!=='Reviewed'||reread.status!=='Reviewed')throw Error('Updated app failed to write an existing study');
 const another=await api.saveStudy({id:'synthetic_post_upgrade_002',
  title:'Post Upgrade Synthetic Work Study',problem:'New saved task',status:'Draft'});
 if(!another?.id)throw Error('Updated app failed new synthetic study save');
 return {study,recoveryProof:evidence.recoveryProof,evidence,info,postUpgradeStatus:reread.status,newStudyId:another.id};
}
async function recover(){
 const api=window.gravityDesktop,fixture=EXPECTED_FIXTURE;
 const info=await api.info(),study=await api.loadStudy(fixture.study.id);
 const evidence=await api.loadEvidencePackage(fixture.study.id);
 const studies=await api.listStudies(),packs=await api.listEvidencePackages();
 if(!study||!evidence||!studies.some(x=>x.id===fixture.study.id)||!packs.some(x=>x.id===fixture.study.id))
  throw Error('Original saved Work Study or evidence missing after offline recovery');
 if(study.title!==fixture.study.title||study.status!=='Draft'||study.measuredSeconds!==82||
   study.problem!==fixture.study.problem||study.location!==fixture.study.location||
   study.steps?.[0]?.seconds!==82||evidence.observations?.[0]?.seconds!==82||
   evidence.study?.id!==fixture.study.id||evidence.recoveryProof!=='NO REAL DATA')
  throw Error('Recovered Work Study or complete evidence differs from prior snapshot');
 if(studies.some(x=>x.id==='synthetic_post_upgrade_002'))
  throw Error('Restored old snapshot should not retain later post-backup test study');
 return {info,study,evidence};
}
async function run(){
 try{
  const env={...process.env,APPDATA:roaming,LOCALAPPDATA:local,
   GRAVITY_GUIDED_SMOKE:'',GRAVITY_DISABLE_USAGE_ANALYTICS:'1'};
  delete env.ELECTRON_RUN_AS_NODE;
  child=cp.spawn(exe,['--user-data-dir='+browserProfile,
   '--remote-debugging-address=127.0.0.1','--remote-debugging-port='+PORT],
   {cwd:path.dirname(exe),env,windowsHide:false,stdio:'ignore'});
  child.on('error',e=>console.error('Work Study executable failed to launch: '+e.message));
  const page=await findPage();client=await connect(page);
  if(!await client.eval('('+ready.toString()+')()'))throw Error('Work Study app failed startup');
  const fixture=expected();
  const assignment='const EXPECTED_FIXTURE='+JSON.stringify(fixture)+';';
  if(phase==='seed'){
   const before=await client.eval('(async()=>{'+assignment+'return await ('+seed.toString()+')()})()');
   if(!before||before.study.id!==STUDY_ID)throw Error('Old Work Study data save incomplete');
   const snapshot={study:before.study,evidence:before.evidence,dataPath:before.dataPath,
    version:before.version};
   fs.writeFileSync(SNAPSHOT,JSON.stringify(snapshot,null,2)+'\n');
   console.log('PASS: October installed Work Study saved synthetic study and full evidence through actual desktop APIs');
  }else if(phase==='recover'){
   assert.ok(fs.existsSync(SNAPSHOT),'Original installed Work Study snapshot missing');
   const before=JSON.parse(fs.readFileSync(SNAPSHOT,'utf8'));
   const after=await client.eval('(async()=>{'+assignment+'return await ('+recover.toString()+')()})()');
   assert.equal(after.study.id,before.study.id);assert.equal(after.study.title,before.study.title);
   assert.equal(after.study.status,before.study.status);
   assert.equal(after.study.measuredSeconds,before.study.measuredSeconds);
   assert.equal(after.evidence.recoveryProof,before.evidence.recoveryProof);
   assert.equal(after.evidence.observations[0].seconds,before.evidence.observations[0].seconds);
   assert.equal(after.info.dataPath,before.dataPath);
   console.log('PASS: offline protected profile recovered the original Work Study and full evidence');
  }else{
   assert.ok(fs.existsSync(SNAPSHOT),'Original installed Work Study snapshot missing');
   const before=JSON.parse(fs.readFileSync(SNAPSHOT,'utf8'));
   const after=await client.eval('(async()=>{'+assignment+'return await ('+verify.toString()+')()})()');
   assert.equal(after.study.id,before.study.id);
   assert.equal(after.study.title,before.study.title);
   assert.equal(after.study.measuredSeconds,before.study.measuredSeconds);
   assert.equal(after.evidence.observations[0].seconds,before.evidence.observations[0].seconds);
   assert.equal(after.info.dataPath,before.dataPath,'Windows app profile moved during upgrade');
   assert.ok(after.postUpgradeStatus==='Reviewed'&&after.newStudyId);
   console.log('PASS: current Work Study preserved old study and complete evidence, edited records and saved a new study');
  }
  await delay(800);
  const pathData=await client.eval('window.gravityDesktop.info()');
  const actual=path.resolve(pathData.dataPath);
  if(!actual.toLowerCase().startsWith(path.resolve(browserProfile).toLowerCase()+path.sep))
   throw Error('Work Study stored outside isolated user-data directory; refuse to certify migration');
  if(!fs.existsSync(path.join(actual,'studies',STUDY_ID+'.json')))
   throw Error('Persisted study JSON not on disk in isolated Windows profile');
  if(!fs.existsSync(path.join(actual,'evidence-packages',STUDY_ID+'.gravity-study.json')))
   throw Error('Complete evidence package missing from isolated Windows profile');
  console.log('Confirmed Work Study persisted study and evidence files inside isolated GitHub runner profile');
 }finally{
  if(client){try{await client.eval('window.close()')}catch{}client.close();}
  await delay(900);
  if(child?.pid){try{cp.spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{timeout:8000,stdio:'ignore'});}catch{}}
 }
}
run().catch(e=>{console.error('FAILED installed Work Study upgrade:',e.stack||e);process.exitCode=1});
