const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const path=require('node:path');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'functions/pilot-room/index.mjs'),'utf8');
function fixture(){
  const p={id:'synthetic',email:'tester@example.invalid',status:'enrolled'}, entries=[],messages=[];
  let plan=null,rotated=false,created=[];
  const sql=async(strings,...values)=>{
    const q=strings.join('?');
    if(q.includes('WHERE token_hash='))return [p];
    if(q.includes('SELECT status FROM gravity_pilot_plans'))return plan?[plan]:[];
    if(q.includes('INSERT INTO gravity_pilot_entries')){const row={id:values[0],entry_type:values[2],details:JSON.parse(values[4])};entries.push(row);return [row]}
    if(q.includes('qualifying_contribution=')&&q.includes('RETURNING id')){if(values[5]!==p.id)return [];p.status=values[0];p.qualifying_contribution=values[1];p.manager_notes=values[4];return [{id:p.id}]}
    if(q.includes('INSERT INTO gravity_pilot_messages')&&q.includes('RETURNING id')){if(values[2]!==p.id)return [];messages.push({id:values[0],body:values[1]});return [{id:values[0]}]}
    if(q.includes('UPDATE gravity_pilot_participants SET updated_at=NOW()'))return [];
    if(q.includes('UPDATE gravity_pilot_participants SET status=')){p.status=values[0];return []}
    if(q.includes("UPDATE gravity_pilot_plans SET status='complete'")){plan.status='complete';return []}
    if(q.includes('SELECT failed_count,locked_until'))return [];
    if(q.includes('DELETE FROM gravity_pilot_manager_attempts'))return [];
    if(q.includes('SELECT id,email FROM gravity_pilot_participants'))return [p];
    if(q.includes('SET token_hash=')){rotated=true;return []}
    if(q.includes('INSERT INTO gravity_pilot_participants')){created.push({query:q,values});return []}
    throw Error('Unexpected mock database operation');
  };
  const context={getDatabase:()=>({sql}),crypto,Response,Request,URL,Netlify:{env:{get:()=> 'test-only-manager-key'}},Buffer,console};
  const script=source.replace(/^import .*;\n/gm,'').replace('export default async function handler','async function handler').replace('export const config','const config')+'\nhandler;';
  const handler=vm.runInNewContext(script,context);
  const send=(route,data,manager=false)=>handler(new Request('https://test.invalid/pilot-room/api/'+route,{method:'POST',headers:manager?{authorization:'Bearer test-only-manager-key'}:{'x-gravity-pilot-token':'synthetic'},body:JSON.stringify(data)}));
  return {p,entries,messages,send,setPlan:()=>{plan={status:'active'};p.status='plan_ready'},rotated:()=>rotated,created};
}
test('enrollment requires consent and records its version',async()=>{const f=fixture();const payload={name:'Synthetic',email:'synthetic@example.invalid',role:'Owner',issueArea:'Tool testing'};assert.equal((await f.send('join',payload)).status,400);assert.equal(f.created.length,0);const res=await f.send('join',{...payload,consentAccepted:true});assert.equal(res.status,201);assert.equal(f.created.length,1);assert.match(f.created[0].query,/consent_version,consent_accepted_at/);assert.match(f.created[0].query,/NOW\(\)/);assert.equal(f.created[0].values[7],'pilot-room-consent-v1-2026-11-26')});
test('long protocol feedback preserves every permitted character',async()=>{const f=fixture();const report='case results\n'+'x'.repeat(12000);const res=await f.send('feedback',{title:'Test',protocol_report:report});assert.equal(res.status,201);assert.equal(f.entries[0].details.protocol_report,report);assert.equal((await f.send('feedback',{protocol_report:'x'.repeat(25001)})).status,400);assert.equal(f.entries.length,1)});
test('reviews require a plan and preserve milestone order',async()=>{const f=fixture();assert.equal((await f.send('final-review',{standard_holding:'Yes'})).status,400);f.setPlan();assert.equal((await f.send('final-review',{standard_holding:'Yes'})).status,400);assert.equal((await f.send('weekly-checkin',{completion:'Done'})).status,201);assert.equal((await f.send('midpoint-review',{decision:'Continue'})).status,201);assert.equal((await f.send('weekly-checkin',{completion:'Done'})).status,201);assert.equal(f.p.status,'midpoint_reviewed');assert.equal((await f.send('final-review',{standard_holding:'Yes'})).status,201);assert.equal(f.p.status,'complete');assert.equal((await f.send('weekly-checkin',{completion:'Done'})).status,409)});
test('return-link reissue requires manager and identity verification',async()=>{const f=fixture();const payload={participantId:'synthetic',identityVerified:true,confirmEmail:'tester@example.invalid'};assert.equal((await f.send('manager/reissue-return-link',payload)).status,401);assert.equal((await f.send('manager/reissue-return-link',{...payload,identityVerified:false},true)).status,400);assert.equal(f.rotated(),false);const res=await f.send('manager/reissue-return-link',payload,true);assert.equal(res.status,200);assert.equal(typeof (await res.json()).token,'string');assert.equal(f.rotated(),true)});
test('all Pilot Room test cases agree with the Markdown and browser guides',()=>{
  const read=name=>fs.readFileSync(path.join(root,'site',name),'utf8');
  const {suites,version}=JSON.parse(read('pilot-room-protocols.json'));
  const md=read('pilot-room-tool-process-test-protocols.md');
  const html=read('pilot-room-tool-process-test-protocols.html');
  const cases=suites.flatMap(s=>s.cases);
  const counts='Version '+version+' · '+suites.length+' guides · '+cases.length+' individual checks';
  assert.ok(md.includes(counts),'Markdown totals match the catalog');
  assert.ok(html.includes(counts),'Browser guide totals match the catalog');
  assert.equal(new Set(cases.map(c=>c[0])).size,cases.length,'Case IDs must be unique');
  const pilotCases={16:['S16-01','S16-02'],17:['S17-01','S17-02'],18:['S18-01'],19:['S19-01']};
  for(const [n,ids] of Object.entries(pilotCases)){
    const suite=suites.find(s=>s.id==='pilot-system-'+n);
    assert.ok(suite,'Missing pilot suite '+n);
    assert.equal(suite.url,'/pilot-systems/system-'+n+'.html');
    assert.deepEqual(suite.cases.map(c=>c[0]),ids);
  }
  const escapeHtml=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  for(const c of cases){
    for(const text of c)assert.ok(md.includes(text),'Markdown missing '+c[0]+': '+text);
    for(const text of c)assert.ok(html.includes(escapeHtml(text)),'Browser guide missing '+c[0]+': '+text);
  }
});


test('pilot API has shared-network headroom for the first ten participants',()=>{assert.match(source,/windowLimit:100,windowSize:60,aggregateBy:\['ip','domain'\]/)});
test('enrollment shortcut and orientation visibility follow the workspace state',()=>{const page=fs.readFileSync(path.join(root,'site/pilot-room.html'),'utf8');assert.match(page,/id="pilot-enroll-shortcut"[^>]*href="#join-card"/);assert.match(page,/id="join-card"/);assert.match(page,/id="pilot-video-intro"/);assert.match(page,/body:has\(#workspace:not\(\.pr-hidden\)\) #pilot-video-intro,body:has\(#workspace:not\(\.pr-hidden\)\) #pilot-enroll-shortcut\{display:none\}/);assert.match(page,/gravity-full-overview\.mp4/);assert.match(page,/\.pr-entry,\.pr-message\{overflow-wrap:anywhere\}/)});
test('printing the plan excludes unrelated participant panels and the private return link',()=>{const page=fs.readFileSync(path.join(root,'site/pilot-room.html'),'utf8');assert.match(page,/#workspace \.pr-panel,#return-fallback,#workspace-status\{display:none!important\}#workspace #panel-plan\{display:block!important\}/)});
test('manager records and replies report success only for an existing participant',async()=>{const f=fixture();const update={participantId:'synthetic',status:'active',qualifyingContribution:true,managerNotes:'Verified contribution'};assert.equal((await f.send('manager/update',update,true)).status,200);assert.equal(f.p.manager_notes,'Verified contribution');assert.equal(f.p.qualifying_contribution,true);assert.equal((await f.send('manager/update',{...update,participantId:'removed'},true)).status,404);assert.equal((await f.send('manager/reply',{participantId:'synthetic',body:'Thank you'},true)).status,201);assert.equal(f.messages[0].body,'Thank you');assert.equal((await f.send('manager/reply',{participantId:'removed',body:'Thank you'},true)).status,404);assert.equal(f.messages.length,1)});
