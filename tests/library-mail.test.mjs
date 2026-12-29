import test from 'node:test';
import assert from 'node:assert/strict';
import {sendLibraryLink,providerCategory} from '../functions/library-mail.mjs';
import {createHandler} from '../functions/library-access.mjs';
const base='https://gravityleadershipsystem.com';
const email='gravity-qa@example.invalid';
test('Brevo transactional send uses existing sender and short-lived link; accepted means submitted, not delivered',async()=>{
 const result=await sendLibraryLink({apiKey:'fake',email,link:base+'/register#access='+'a'.repeat(64),diagnose:false,fetcher:async(url,opts)=>{
  assert.equal(url,'https://api.brevo.com/v3/smtp/email');assert.equal(opts.headers['api-key'],'fake');
  const body=JSON.parse(opts.body);assert.equal(body.to[0].email,email);assert.equal(body.sender.email,'thomas.butler@gravityleadershipsystem.com');
  assert.match(body.textContent,/15 minutes/);assert.match(body.textContent,/request a fresh link/);
  return new Response('{}',{status:201});
 }});
 assert.deepEqual(result,{accepted:true,definiteFailure:false});
});
test('Brevo provider failures are categorized without exposing provider text or credentials',async()=>{
 assert.equal(providerCategory(401,{message:'We have detected an unrecognised IP address 12.34.56.78'}),'ip_not_authorized');
 assert.equal(providerCategory(401,{message:'Key not found'}),'authorization_rejected');
 assert.equal(providerCategory(400,{message:'Sender is invalid'}),'sender_or_domain');
 const rejected=await sendLibraryLink({apiKey:'fake',email,link:'private',diagnose:false,fetcher:async()=>Response.json({code:'unauthorized',message:'invalid API key'},{status:401})});
 assert.equal(rejected.accepted,false);assert.equal(rejected.definiteFailure,true);
 const uncertain=await sendLibraryLink({apiKey:'fake',email,link:'private',diagnose:false,fetcher:async()=>{throw new TypeError('private provider detail')}});
 assert.deepEqual(uncertain,{accepted:false,definiteFailure:false});
});
function db(){
 const members=new Set(),credentials=new Map(),limits=new Map();
 return {members,credentials,async sql(strings,...values){
  const q=strings.join('?');
  if(q.startsWith('CREATE')||q.includes('expires_at<=now()'))return [];
  if(q.startsWith('INSERT INTO gravity_library_limits')){const n=1+(limits.get(values[0])||0);limits.set(values[0],n);return [{hits:n}];}
  if(q.startsWith('INSERT INTO gravity_library_members')){members.add(values[0]);return [];}
  if(q.startsWith('SELECT 1 FROM gravity_library_members'))return members.has(values[0])?[{}]:[];
  if(q.startsWith('INSERT INTO gravity_library_credentials')){credentials.set(values[0],q.includes("'session'")?'session':'link');return [];}
  if(q.startsWith('SELECT 1 FROM gravity_library_credentials'))return credentials.get(values[0])==='session'?[{}]:[];
  if(q.startsWith('DELETE FROM gravity_library_credentials WHERE digest=')){const valid=credentials.get(values[0])==='link';if(valid)credentials.delete(values[0]);return valid?[{digest:values[0]}]:[];}
  throw Error('unexpected SQL '+q);
 }};
}
function req(action,body,cookie){
 return new Request(base+'/api/library/'+action,{method:action==='session'?'GET':'POST',headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},...(action==='session'?{}:{body:JSON.stringify(body)})});
}
const register={email,first_name:'Gravity QA',role:'Other',primary_need:'Other',founding_year_feedback_expectation:'understood'};
test('registration sends link, preserves session, redeems once, and retains anonymous gate',async()=>{
 const store=db();let link,calls=0;
 const handle=createHandler({getDb:()=>store,getKey:()=> 'fake',mailer:async input=>{calls++;link=input.link;return {accepted:true,definiteFailure:false};}});
 const ctx={ip:'test'};
 assert.equal((await handle(req('session'),ctx)).status,401);
 const result=await handle(req('register',register),ctx);assert.equal(result.status,200);assert.equal((await result.json()).emailDelivery,'accepted');
 const cookie=result.headers.get('set-cookie').split(';')[0];assert.equal((await handle(req('session',{},cookie),ctx)).status,200);assert.equal(calls,1);
 const token=link.split('#access=')[1];assert.match(token,/^[a-f0-9]{64}$/);
 const returned=await handle(req('redeem',{token}),ctx);assert.equal(returned.status,200);assert.notEqual(returned.headers.get('set-cookie'),result.headers.get('set-cookie'));
 assert.equal((await handle(req('redeem',{token}),ctx)).status,400);
});
test('email failure does not revoke successful registration; return flow reports help route and removes rejected token',async()=>{
 const store=db();let calls=0;
 const handle=createHandler({getDb:()=>store,getKey:()=> 'fake',mailer:async()=>{calls++;return {accepted:false,definiteFailure:true};}});
 const ctx={ip:'test'};
 const result=await handle(req('register',register),ctx);assert.equal(result.status,200);assert.equal((await result.json()).emailDelivery,'failed');
 assert.equal((await handle(req('session',{},result.headers.get('set-cookie').split(';')[0]),ctx)).status,200);
 const returned=await handle(req('return',{email}),ctx);assert.equal(returned.status,503);assert.match((await returned.json()).error,/registration is safe/);
 assert.equal([...store.credentials.values()].filter(x=>x==='link').length,0);
 assert.equal((await handle(req('return',{email:'unregistered@example.invalid'}),ctx)).status,200);
 assert.equal(calls,2);
});

test('library registration and return read only the dedicated transactional key',async()=>{
 const previous=globalThis.Netlify,reads=[],keys=[];
 globalThis.Netlify={env:{get(name){reads.push(name);return name==='BREVO_LIBRARY_API_KEY'?'fake-library-key':undefined;}}};
 try{
  const handle=createHandler({getDb:()=>dbInstance,mailer:async({apiKey})=>{keys.push(apiKey);return {accepted:apiKey==='fake-library-key',definiteFailure:false};}});
  const dbInstance=db(),ctx={ip:'test-dedicated-library-key'};
  const registration=await handle(req('register',register),ctx);
  assert.equal(registration.status,200);assert.equal((await registration.json()).emailDelivery,'accepted');
  assert.equal((await handle(req('return',{email}),ctx)).status,200);
  assert.deepEqual(reads,['BREVO_LIBRARY_API_KEY','BREVO_LIBRARY_API_KEY']);
  assert.deepEqual(keys,['fake-library-key','fake-library-key']);
 }finally{if(previous===undefined)delete globalThis.Netlify;else globalThis.Netlify=previous;}
});
