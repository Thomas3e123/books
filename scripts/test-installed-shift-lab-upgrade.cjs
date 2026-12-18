'use strict';
// Old October 19 Shift Lab installer -> new candidate using the SAME isolated
// Windows profile. Synthetic records only. GitHub Windows runner only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),cp=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
if(process.platform!=='win32'||process.env.GITHUB_ACTIONS!=='true')
 throw Error('This test is permitted only on an ephemeral Windows GitHub Actions runner');
const phase=process.argv[2],exe=process.argv[3];
if(!['seed','verify','recover'].includes(phase)||!exe||!fs.existsSync(exe))
 throw Error('Usage: node test-installed-shift-lab-upgrade.cjs seed|verify|recover installed-exe');
const runner=path.resolve(process.env.RUNNER_TEMP||'C:/not-a-runner');
const root=path.resolve(process.env.UPGRADE_TEST_ROOT||'C:/missing-upgrade-root');
if(!root.toLowerCase().startsWith(runner.toLowerCase()+path.sep))throw Error('Test profile must be under RUNNER_TEMP');
const roaming=path.join(root,'Roaming'),local=path.join(root,'Local');
fs.mkdirSync(roaming,{recursive:true});fs.mkdirSync(local,{recursive:true});
const SNAPSHOT=path.join(root,'shift-lab-synthetic-snapshot.json'),PORT=phase==='seed'?19451:(phase==='verify'?19452:19453);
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
   const p=pages.find(x=>x.type==='page'&&x.webSocketDebuggerUrl&&/gravity-shift-lab\.html/.test(x.url||''));
   if(p)return p;
  }catch{}await delay(500)
 }throw Error('Could not discover Shift Lab window on localhost-only DevTools port');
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

const PROJECT_WEEK='2026-10-18';
const PROFILE_KEY='gravityShiftLabProfileV3';
const SCHEDULE_KEY='gravityShiftLabSchedulesV3';
const TEST_NAME='Gravity Upgrade Shift Tester';
function project(record){
  return {restaurant:record.restaurant,store:record.store,week:record.week,
    employee:record.employee,shifts:record.shifts,sales:record.sales};
}
async function readyCheck(){
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  for(let i=0;i<100;i++){
    if(document.getElementById('lab-save')&&
       document.querySelector('#lab-body tr[data-employee-id]')&&
       document.getElementById('g-hours'))return true;
    await sleep(120);
  }
  throw Error('Shift Lab did not render its actual installed scheduling application');
}
async function makeFixture(){
  const g=id=>document.getElementById(id);
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  function set(el,value,type='input'){
    if(!el)throw Error('Missing Shift Lab field');
    el.value=value;
    el.dispatchEvent(new Event(type,{bubbles:true}));
  }
  set(g('lab-week'),'2026-10-18','change');
  await sleep(180);
  set(g('lab-restaurant'),'Upgrade QA Restaurant');
  set(g('lab-store'),'SYNTHETIC-SHIFT-001');
  set(g('lab-sales'),'12000');
  const row=document.querySelector('#lab-body tr[data-employee-id]');
  if(!row)throw Error('No first schedule row');
  set(row.querySelector('.employee-name'),'Gravity Upgrade Shift Tester');
  set(row.querySelector('.employee-role'),'Cook');
  set(row.querySelector('.employee-section'),'Pizza','change');
  const shifts=row.querySelectorAll('.shift-input');
  if(shifts.length!==7)throw Error('Expected seven shift day fields');
  set(shifts[0],'10a-6p','change');
  g('lab-save').click();
  await sleep(320);
  const profile=JSON.parse(localStorage.getItem('gravityShiftLabProfileV3')||'null');
  const schedules=JSON.parse(localStorage.getItem('gravityShiftLabSchedulesV3')||'null');
  if(!profile||!schedules)throw Error('Old installed app did not save profile and schedules');
  const emp=profile.employees.find(e=>e.name==='Gravity Upgrade Shift Tester');
  const week=schedules['2026-10-18'];
  const hourText=g('g-hours')?.textContent||'';
  if(!emp||!week||!week.shifts[emp.id]||week.shifts[emp.id][0]!=='10a-6p')
    throw Error('Old version did not persist the actual employee shift');
  if(Math.abs(parseFloat(hourText)-8)>0.05)throw Error('Old version did not calculate eight scheduled hours: '+hourText);
  if(profile.restaurant!=='Upgrade QA Restaurant'||profile.store!=='SYNTHETIC-SHIFT-001'||String(week.sales)!=='12000')
    throw Error('Old installed app did not save restaurant, store or weekly sales');
  return {restaurant:profile.restaurant,store:profile.store,week:'2026-10-18',
    employee:{id:emp.id,name:emp.name,role:emp.role,homeSection:emp.homeSection},
    shifts:week.shifts[emp.id],sales:String(week.sales)};
}
async function readFixture(){
  const g=id=>document.getElementById(id);
  const profile=JSON.parse(localStorage.getItem('gravityShiftLabProfileV3')||'null');
  const schedules=JSON.parse(localStorage.getItem('gravityShiftLabSchedulesV3')||'null');
  if(!profile||!schedules)throw Error('Original schedule missing after Windows in-place upgrade');
  const emp=profile.employees.find(e=>e.name==='Gravity Upgrade Shift Tester');
  const week=schedules['2026-10-18'];
  if(!emp||!week||!week.shifts[emp.id])throw Error('Original employee shift record missing');
  // The newest app can open a different calendar week by default; explicitly
  // open the original saved week before asserting the visible rendered hours.
  const weekInput=g('lab-week');
  if(!weekInput)throw Error('Updated Shift Lab has no calendar week selector');
  const initialWeek=weekInput.value;
  if(initialWeek!=='2026-10-18'){
    weekInput.value='2026-10-18';
    weekInput.dispatchEvent(new Event('change',{bubbles:true}));
    await new Promise(r=>setTimeout(r,220));
  }
  if(weekInput.value!=='2026-10-18')throw Error('Could not reopen saved October shift week');
  const visible=[...document.querySelectorAll('#lab-body tr[data-employee-id]')]
    .find(r=>r.querySelector('.employee-name')?.value==='Gravity Upgrade Shift Tester');
  if(!visible)throw Error('Upgraded app did not render the saved employee');
  const hourText=g('g-hours')?.textContent||'';
  if(Math.abs(parseFloat(hourText)-8)>0.05)throw Error('Updated app did not calculate inherited eight hours: '+hourText);
  return {restaurant:profile.restaurant,store:profile.store,week:'2026-10-18',
    employee:{id:emp.id,name:emp.name,role:emp.role,homeSection:emp.homeSection},
    shifts:week.shifts[emp.id],sales:String(week.sales)};
}
async function addPostUpgradeEmployee(){
  const g=id=>document.getElementById(id);
  const before=JSON.parse(localStorage.getItem('gravityShiftLabProfileV3')).employees.length;
  g('lab-add').click();
  const rows=[...document.querySelectorAll('#lab-body tr[data-employee-id]')];
  if(rows.length!==before+1)throw Error('Upgraded app did not create an additional employee row');
  const newest=rows[rows.length-1];
  const input=newest.querySelector('.employee-name');
  input.value='Post Upgrade Shift Tester';
  input.dispatchEvent(new Event('input',{bubbles:true}));
  g('lab-save').click();
  await new Promise(r=>setTimeout(r,280));
  const profile=JSON.parse(localStorage.getItem('gravityShiftLabProfileV3')||'null');
  if(profile.employees.length!==before+1||!profile.employees.find(e=>e.name==='Post Upgrade Shift Tester'))
    throw Error('Upgraded app failed to save new staff data');
  if(!profile.employees.find(e=>e.name==='Gravity Upgrade Shift Tester'))
    throw Error('Old record changed during post-upgrade write');
  return profile.employees.length;
}
async function run(){
  try{
    const env={...process.env,APPDATA:roaming,LOCALAPPDATA:local,
      GRAVITY_SHIFT_SMOKE:'',GRAVITY_DISABLE_USAGE_ANALYTICS:'1'};
    delete env.ELECTRON_RUN_AS_NODE;
    child=cp.spawn(exe,[
      '--user-data-dir='+browserProfile,'--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port='+PORT],{cwd:path.dirname(exe),env,windowsHide:false,stdio:'ignore'});
    child.on('error',e=>console.error('Shift Lab executable launch error: '+e.message));
    const page=await findPage();client=await connect(page);
    assert.equal(await client.eval('('+readyCheck.toString()+')()'),true);
    if(phase==='seed'){
      const before=await client.eval('('+makeFixture.toString()+')()');
      assert.equal(before.employee.name,TEST_NAME);
      fs.writeFileSync(SNAPSHOT,JSON.stringify(project(before),null,2)+'\n');
      console.log('PASS: published October installed Shift Lab created and saved a synthetic restaurant, employee and 8h shift');
    }else if(phase==='recover'){
      assert.ok(fs.existsSync(SNAPSHOT),'Original Shift Lab snapshot missing');
      const before=JSON.parse(fs.readFileSync(SNAPSHOT,'utf8'));
      const recovered=await client.eval('('+readFixture.toString()+')()');
      assert.deepEqual(project(recovered),before,'Restored original employee or eight-hour schedule differs from protected snapshot');
      console.log('PASS: Shift Lab recovered original restaurant, staff, week, sales and eight-hour shift from offline pre-upgrade profile');
    }else{
      assert.ok(fs.existsSync(SNAPSHOT),'October installed Shift Lab snapshot missing');
      const before=JSON.parse(fs.readFileSync(SNAPSHOT,'utf8'));
      const after=await client.eval('('+readFixture.toString()+')()');
      assert.deepEqual(project(after),before,'Original shift and employee records changed during in-place upgrade');
      const count=await client.eval('('+addPostUpgradeEmployee.toString()+')()');
      assert.ok(count>=2,'Upgraded Shift Lab cannot create new employee');
      console.log('PASS: updated installed Shift Lab kept restaurant, employee, 8h weekly schedule and saved new employee');
    }
    await delay(2000);
    const storage=path.join(browserProfile,'Local Storage','leveldb');
    assert.ok(fs.existsSync(storage),'Electron ignored isolated profile; do not certify saved-data continuity');
    assert.ok(fs.readdirSync(storage).length>0,'No persistent Chromium database found in isolated profile');
    console.log('Verified actual Electron localStorage database under the same isolated profile');
  }finally{
    if(client){try{await client.eval('window.close()')}catch{}client.close();}
    await delay(900);
    if(child?.pid){try{cp.spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{timeout:8000,stdio:'ignore'});}catch{}}
  }
}
run().catch(err=>{console.error('FAILED installed Shift Lab upgrade:',err.stack||err);process.exitCode=1});
