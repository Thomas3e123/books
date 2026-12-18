'use strict';
// Synthetic-only security acceptance for the private Control Room archive handler.
// Loads actual handler source with only the Identity/Database provider imports
// substituted, so no network, customers, real Netlify auth or database access.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const target=path.resolve(__dirname,'../functions/gravity-control-room/index.mjs');
const realSource=fs.readFileSync(target,'utf8');
const dbImport="import { getDatabase } from '@netlify/database';";
const userImport="import { getUser } from '@netlify/identity';";
assert.ok(realSource.includes(dbImport)&&realSource.includes(userImport),'The private archive provider imports changed; review test harness');
const source=realSource.replace(dbImport,'const getDatabase=()=>globalThis.__gravityQADatabase;')
  .replace(userImport,'const getUser=()=>globalThis.__gravityQAUser;');
let modulePromise;
const api=async()=>{modulePromise ||=import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));return (await modulePromise).default;};
const root='https://gravityleadershipsystem.com/gravity-control-room/';
const encrypted=()=>({version:1,alg:'AES-256-GCM',kdf:'PBKDF2-SHA256',iterations:310000,
 salt:'A'.repeat(24),iv:'B'.repeat(16),ciphertext:'C'.repeat(80)});
const actor=(id,email)=>({id,email});
const get=(route='access')=>new Request(root+route);
const put=(body,origin='https://gravityleadershipsystem.com',route='archive')=>
  new Request(root+route,{method:'PUT',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)});
const read=async(response)=>({status:response.status,headers:response.headers,body:await response.json()});
function setQa({allowlist='owner@example.invalid',user=null,database=null}={}){
  if(allowlist===null)delete process.env.GRAVITY_CONTROL_ROOM_OWNER_EMAIL;
  else process.env.GRAVITY_CONTROL_ROOM_OWNER_EMAIL=allowlist;
  globalThis.__gravityQAUser=user;
  globalThis.__gravityQADatabase=database || {
    get sql(){throw Error('Unauthenticated/invalid request must not read DB')},
    get pool(){throw Error('Unauthenticated/invalid request must not write DB')},
  };
}
function memoryStore(){
  const state=new Map(),writes=[];
  const sql=async(strings,...args)=>{
    assert.match(strings.join('?'),/WHERE identity_user_id=/);
    const uid=args[0];assert.equal(typeof uid,'string');
    return state.has(uid)?[state.get(uid)]:[];
  };
  const pool={connect:async()=>({
    query:async(statement,values=[])=>{
      writes.push({sql:statement,args:values});
      if(/^(BEGIN|COMMIT|ROLLBACK)$/.test(statement))return {rows:[]};
      if(statement.startsWith('SELECT pg_advisory_xact_lock'))return {rows:[]};
      if(statement.startsWith('SELECT revision, envelope')&&statement.includes('FOR UPDATE'))
        return {rows:state.has(values[0])?[state.get(values[0])]:[]};
      if(statement.includes('INSERT INTO gravity_control_room_owner_state')){
        const row={revision:values[1],envelope:JSON.parse(values[2]),updated_at:new Date('2026-12-17T12:00:00.000Z')};
        state.set(values[0],row);return {rows:[row]};
      }
      if(statement.includes('INSERT INTO gravity_control_room_owner_snapshots'))return {rows:[]};
      if(statement.startsWith('DELETE FROM gravity_control_room_owner_snapshots'))return {rows:[]};
      throw Error('Unknown SQL operation '+statement);
    },
    release:()=>{},
  })};
  return {state,writes,sql,pool};
}
test('Owner allowlist is mandatory; no database I/O when unset',async()=>{
  const handler=await api();setQa({allowlist:null,user:actor('A','owner@example.invalid')});
  const result=await read(await handler(get()));
  assert.equal(result.status,503);assert.equal(result.body.code,'owner_not_configured');
  assert.match(result.headers.get('cache-control'),/no-store/);
  assert.match(result.headers.get('x-robots-tag'),/noindex/);
});
test('Unauthenticated and non-owner identities cannot read case archives',async()=>{
  const handler=await api();
  setQa({user:null});let res=await read(await handler(get('archive')));
  assert.equal(res.status,401);assert.equal(res.body.code,'signed_out');
  setQa({user:actor('B','other@example.invalid')});
  res=await read(await handler(get('archive')));
  assert.equal(res.status,403);assert.equal(res.body.code,'not_owner');
});
test('Owner-only access and strict origin checks block unauthorized writes',async()=>{
  const handler=await api();setQa({user:actor('A','OWNER@example.invalid')});
  const who=await read(await handler(get('access')));assert.equal(who.status,200);
  assert.equal(who.body.owner,true);
  for(const origin of ['https://attacker.example.invalid','', 'https://gravityleadershipsystem.com.evil.invalid']){
    let req=put({expectedRevision:0,envelope:encrypted()},origin);
    const result=await read(await handler(req));
    assert.equal(result.status,403,'Reject '+origin);assert.equal(result.body.code,'origin');
  }
  let invalid=await read(await handler(put({expectedRevision:0,envelope:{...encrypted(),alg:'PLAIN'}})));
  assert.equal(invalid.status,400);assert.equal(invalid.body.code,'envelope');
  invalid=await read(await handler(put({expectedRevision:-1,envelope:encrypted()})));
  assert.equal(invalid.status,400);assert.equal(invalid.body.code,'revision');
});
test('Saved encrypted cases stay scoped to owner identity and reject revision overwrites',async()=>{
  const handler=await api(),db=memoryStore();
  setQa({user:actor('A','owner@example.invalid'),database:db});
  const saved=await read(await handler(put({expectedRevision:0,envelope:encrypted()})));
  assert.equal(saved.status,200);assert.equal(saved.body.revision,1);
  assert.equal(db.state.size,1);assert.ok(db.state.has('A'));
  const outdated=await read(await handler(put({expectedRevision:0,envelope:encrypted()})));
  assert.equal(outdated.status,409);assert.equal(outdated.body.currentRevision,1);
  assert.equal(db.state.get('A').revision,1);
  assert.deepEqual(Object.keys(db.state.get('A').envelope).sort(),
    ['alg','ciphertext','iterations','iv','kdf','salt','version']);
  setQa({allowlist:'owner@example.invalid',user:actor('B','owner@example.invalid'),database:db});
  const other=await read(await handler(get('archive')));
  assert.equal(other.status,200);assert.equal(other.body.revision,0);
  assert.equal(other.body.envelope,null,'Even identical owner email must not read another Identity ID');
  const newSave=await read(await handler(put({expectedRevision:0,envelope:{...encrypted(),ciphertext:'D'.repeat(80)}})));
  assert.equal(newSave.status,200);assert.equal(db.state.size,2);
  assert.equal(db.state.get('A').envelope.ciphertext,'C'.repeat(80));
  assert.equal(db.state.get('B').envelope.ciphertext,'D'.repeat(80));
  assert.ok(db.writes.filter(x=>x.sql.startsWith('SELECT pg_advisory_xact_lock')).length>=2);
});
