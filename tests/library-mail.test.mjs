import test from 'node:test';
import assert from 'node:assert/strict';
import {sendLibraryLink,smtpCategory,isLibraryEmail} from '../functions/library-mail.mjs';
import {createHandler} from '../functions/library-access.mjs';
const base='https://gravityleadershipsystem.com';
const email='gravity-qa@example.invalid';
const config={user:'fake-user',pass:'fake-password'};
const link=base+'/register#access='+'a'.repeat(64);
test('Brevo SMTP sends the exact single recipient and one-use link using verified encrypted transport',async()=>{
 let closed=0;
 const result=await sendLibraryLink({config,email,link,createTransport:opts=>{
  assert.deepEqual(opts.auth,config);assert.equal(opts.host,'smtp-relay.brevo.com');
  assert.equal(opts.port,465);assert.equal(opts.secure,true);
  assert.equal(opts.tls.rejectUnauthorized,true);assert.equal(opts.tls.minVersion,'TLSv1.2');
  assert.equal(opts.logger,false);assert.equal(opts.debug,false);
  return {sendMail:async body=>{
   assert.deepEqual(body.envelope.to,[email]);assert.equal(body.to[0].address,email);
   assert.equal(body.from.address,'thomas.butler@gravityleadershipsystem.com');
   assert.match(body.text,/15 minutes/);assert.match(body.text,/request a fresh link/);
   assert(body.text.includes(link));return {accepted:[email]};
  },close(){closed++}};
 }});
 assert.deepEqual(result,{accepted:true,definiteFailure:false});assert.equal(closed,1);
});
test('SMTP rejections are definite; failures with uncertain delivery preserve the link',async()=>{
 assert.equal(smtpCategory({code:'EAUTH',responseCode:535}),'smtp_authentication_rejected');
 assert.equal(smtpCategory({responseCode:550}),'smtp_permanent_rejection');
 assert.equal(smtpCategory({responseCode:421}),'smtp_temporary_rejection');
 assert.equal(smtpCategory({code:'ETIMEDOUT'}),'smtp_timeout');
 const send=error=>sendLibraryLink({config,email,link,createTransport:()=>({sendMail:async()=>{throw error},close(){}})});
 assert.deepEqual(await send({code:'EAUTH',responseCode:535,message:'private'}),{accepted:false,definiteFailure:true});
 assert.deepEqual(await send({code:'ETIMEDOUT',message:'private'}),{accepted:false,definiteFailure:false});
 const outcome=await sendLibraryLink({config,email,link,createTransport:()=>({sendMail:async()=>({accepted:[]}),close(){}})});
 assert.deepEqual(outcome,{accepted:false,definiteFailure:false});
});
test('missing credentials and multi-address injection fail before initiating SMTP',async()=>{
 const fail=()=>{throw Error('connection must not start')};
 assert.deepEqual(await sendLibraryLink({config:{},email,link,createTransport:fail}),{accepted:false,definiteFailure:true});
 for(const value of ['one@example.com,two@example.com','a@example.com\r\nBcc: other@example.com','Name <a@example.com>','x@@example.com']){
  assert.equal(isLibraryEmail(value),false);
  assert.deepEqual(await sendLibraryLink({config,email:value,link,createTransport:fail}),{accepted:false,definiteFailure:true});
 }
 assert.equal(isLibraryEmail('thomas3e+gravity-test@gmail.com'),true);
 assert.deepEqual(await sendLibraryLink({config,email,link:'https://other.example/',createTransport:fail}),{accepted:false,definiteFailure:true});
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
 const handle=createHandler({getDb:()=>store,getConfig:()=>config,mailer:async input=>{calls++;link=input.link;return {accepted:true,definiteFailure:false};}});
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
 const handle=createHandler({getDb:()=>store,getConfig:()=>config,mailer:async()=>{calls++;return {accepted:false,definiteFailure:true};}});
 const ctx={ip:'test'};
 const result=await handle(req('register',register),ctx);assert.equal(result.status,200);assert.equal((await result.json()).emailDelivery,'failed');
 assert.equal((await handle(req('session',{},result.headers.get('set-cookie').split(';')[0]),ctx)).status,200);
 const returned=await handle(req('return',{email}),ctx);assert.equal(returned.status,503);assert.match((await returned.json()).error,/registration is safe/);
 assert.equal([...store.credentials.values()].filter(x=>x==='link').length,0);
 assert.equal((await handle(req('return',{email:'unregistered@example.invalid'}),ctx)).status,200);
 assert.equal(calls,2);
});

test('library registration and return read only the dedicated SMTP credential',async()=>{
 const previous=globalThis.Netlify,reads=[],configs=[];
 globalThis.Netlify={env:{get(name){reads.push(name);return name==='BREVO_LIBRARY_SMTP_USER'?'fake-user':name==='BREVO_LIBRARY_SMTP_KEY'?'fake-password':undefined;}}};
 try{
  const handle=createHandler({getDb:()=>dbInstance,mailer:async({config})=>{configs.push(config);return {accepted:config?.user==='fake-user'&&config?.pass==='fake-password',definiteFailure:false};}});
  const dbInstance=db(),ctx={ip:'test-dedicated-smtp-key'};
  const registration=await handle(req('register',register),ctx);
  assert.equal(registration.status,200);assert.equal((await registration.json()).emailDelivery,'accepted');
  assert.equal((await handle(req('return',{email}),ctx)).status,200);
  assert.deepEqual(reads,['BREVO_LIBRARY_SMTP_USER','BREVO_LIBRARY_SMTP_KEY','BREVO_LIBRARY_SMTP_USER','BREVO_LIBRARY_SMTP_KEY']);
  assert.deepEqual(configs,[config,config]);
 }finally{if(previous===undefined)delete globalThis.Netlify;else globalThis.Netlify=previous;}
});

test('Reader magic-link handoff accepts only the designated internal Reader return path',async()=>{
 const store=db();const links=[];
 const handle=createHandler({getDb:()=>store,getConfig:()=>config,mailer:async input=>{links.push(input.link);return {accepted:true,definiteFailure:false};}});
 const ctx={ip:'reader-test'};
 assert.equal((await handle(req('register',{...register,returnTo:'reader'}),ctx)).status,200);
 assert.match(links[0],/^https:\/\/gravityleadershipsystem\.com\/register\?return=reader#access=[a-f0-9]{64}$/);
 assert.equal((await handle(req('return',{email,returnTo:'reader'}),ctx)).status,200);
 assert.match(links[1],/\?return=reader#access=/);
 assert.equal((await handle(req('return',{email,returnTo:'https://untrusted.example'}),ctx)).status,200);
 assert.match(links[2],/^https:\/\/gravityleadershipsystem\.com\/register#access=/);
 const code=links[1].split('#access=')[1];
 const redeemed=await handle(req('redeem',{token:code}),ctx);
 assert.equal(redeemed.status,200);
 assert.equal((await handle(req('session',{},redeemed.headers.get('set-cookie').split(';')[0]),ctx)).status,200);
 assert.equal((await handle(req('redeem',{token:code}),ctx)).status,400);
 let sent=0;
 const transport=()=>({sendMail:async body=>{sent++;assert(body.text.includes(links[1]));assert(body.text.includes('Gravity Book Reader'));return {accepted:[email]};},close(){}});
 assert.equal((await sendLibraryLink({config,email,link:links[1],createTransport:transport})).accepted,true);
 assert.equal((await sendLibraryLink({config,email,link:base+'/register?return=https://untrusted.example#access='+'a'.repeat(64),createTransport:transport})).accepted,false);
 assert.equal(sent,1);
});
