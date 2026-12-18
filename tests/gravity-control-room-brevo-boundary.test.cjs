'use strict';
// Synthetic provider test only. Does not send live email or read customer data.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../functions/gravity-control-room-email/index.mjs'),'utf8');
const dbImport="import { getDatabase } from '@netlify/database';";
const sharedImport="import { authorizeOwner, env, fail, ownerEmails, reply, sameOrigin } from '../../netlify/lib/gravity-control-room-twilio.mjs';";
assert.ok(source.includes(dbImport)&&source.includes(sharedImport),'Email provider boundary changed: review test');
const mocks=[
"const qa=()=>globalThis.__gravityEmailQa;",
"const getDatabase=()=>qa().db;",
"const authorizeOwner=async()=>qa().auth;",
"const env=name=>qa().env[name]||'';",
"const ownerEmails=()=>qa().owners;",
"const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex,nofollow'}});",
"const fail=(m,status,code,extra={})=>reply({ok:false,code,error:m,...extra},status);",
"const sameOrigin=r=>r.headers.get('origin')===new URL(r.url).origin;"
].join('\n');
const rewritten=source.replace(dbImport,'').replace(sharedImport,mocks);
let loaded;
const handler=async()=>{
 loaded ||=import('data:text/javascript;base64,'+Buffer.from(rewritten).toString('base64'));
 return (await loaded).default;
};
const base='https://gravityleadershipsystem.com/gravity-control-room/email/';
const payload=()=>({confirmed:true,ref:'ref-000001',to:'synthetic@example.invalid',subject:'Synthetic case',body:'FAKE QA MESSAGE'});
const req=(route,method='GET',body,origin='https://gravityleadershipsystem.com')=>
 new Request(base+route,{method,headers:method==='GET'?{}:{origin,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
const parse=async response=>({status:response.status,body:await response.json(),cache:response.headers.get('cache-control')});
function ledger(count=0){
 const refs=new Set(),queries=[];
 const pool={connect:async()=>({query:async(sql,args=[])=>{
   queries.push({sql,args});
   if(['BEGIN','COMMIT','ROLLBACK'].includes(sql)||sql.startsWith('SELECT pg_advisory_xact_lock'))return {rows:[]};
   if(sql.includes('SELECT COUNT(*)'))return {rows:[{n:count}]};
   if(sql.includes('INSERT INTO gravity_control_room_owner_email_sends')){
     if(refs.has(args[1]))return {rowCount:0,rows:[]};
     refs.add(args[1]);return {rowCount:1,rows:[{ref:args[1]}]};
   }
   if(sql.includes('UPDATE gravity_control_room_owner_email_sends'))return {rowCount:1,rows:[]};
   throw Error('Unknown synthetic ledger SQL '+sql);
 },release:()=>{}})};
 return {pool,refs,queries};
}
function setup({enabled=false,owner=true,verified=true,count=0}={}){
 const fake={
  env:{GRAVITY_SUPPORT_EMAIL_ENABLED:enabled?'true':'',GRAVITY_SUPPORT_EMAIL_FROM:'support@example.invalid',
       BREVO_API_KEY:'xkeysib-'+('S'.repeat(48)),GRAVITY_CONTROL_ROOM_OWNER_EMAIL:'owner@example.invalid'},
  owners:['owner@example.invalid'],
  auth:owner?{user:{id:'synthetic-owner'}}:{response:new Response(JSON.stringify({ok:false,code:'not_owner'}),{status:403})},
  db:ledger(count),smtp:[],senderChecks:[],verified
 };
 globalThis.__gravityEmailQa=fake;
 globalThis.fetch=async(url,options)=>{
  if(url==='https://api.brevo.com/v3/senders'){
   fake.senderChecks.push(url);
   return new Response(JSON.stringify({senders:[{email:'support@example.invalid',active:fake.verified}]}),{status:200});
  }
  if(url==='https://api.brevo.com/v3/smtp/email'){
   fake.smtp.push(JSON.parse(options.body));
   return new Response(JSON.stringify({messageId:'FAKE-MESSAGE-ID'}),{status:201});
  }
  throw Error('Unexpected external URL '+url);
 };
 return fake;
}
test('Email stays locked until sender settings exist',async()=>{
 const h=await handler(),f=setup();
 const s=await parse(await h(req('status')));
 assert.equal(s.status,200);assert.equal(s.body.ready,false);
 assert.ok(s.body.missing.includes('GRAVITY_SUPPORT_EMAIL_ENABLED'));
 const sent=await parse(await h(req('send','POST',payload())));
 assert.equal(sent.status,503);assert.equal(sent.body.code,'email_not_configured');
 assert.match(s.cache,/no-store/);assert.equal(f.smtp.length,0);assert.equal(f.db.queries.length,0);
});
test('Non-owner, foreign-origin, unconfirmed or malformed emails cannot send',async()=>{
 const h=await handler();let f=setup({enabled:true,owner:false});
 let x=await parse(await h(req('send','POST',payload())));
 assert.equal(x.status,403);assert.equal(x.body.code,'not_owner');
 f=setup({enabled:true});
 x=await parse(await h(req('send','POST',payload(),'https://untrusted.example.invalid')));
 assert.equal(x.status,403);assert.equal(x.body.code,'origin');
 x=await parse(await h(req('send','POST',{...payload(),confirmed:false})));
 assert.equal(x.status,400);assert.equal(x.body.code,'not_confirmed');
 x=await parse(await h(req('send','POST',{...payload(),subject:'A\nB'})));
 assert.equal(x.status,400);assert.equal(x.body.code,'subject');
 assert.equal(f.senderChecks.length,0);assert.equal(f.db.queries.length,0);assert.equal(f.smtp.length,0);
});
test('Inactive provider sender blocks sending before database writes',async()=>{
 const h=await handler(),f=setup({enabled:true,verified:false});
 const r=await parse(await h(req('send','POST',payload())));
 assert.equal(r.status,503);assert.equal(r.body.code,'sender_not_verified');
 assert.equal(f.senderChecks.length,1);assert.equal(f.db.queries.length,0);assert.equal(f.smtp.length,0);
});
test('Send references prevent duplicates and server ledger omits message details',async()=>{
 const h=await handler(),f=setup({enabled:true});
 const first=await parse(await h(req('send','POST',payload())));
 assert.equal(first.status,200);assert.equal(first.body.status,'sent');
 const repeat=await parse(await h(req('send','POST',payload())));
 assert.equal(repeat.status,409);assert.equal(repeat.body.code,'already_attempted');
 assert.equal(f.smtp.length,1);assert.equal(f.db.refs.size,1);
 assert.equal(f.smtp[0].textContent,payload().body);
 assert.doesNotMatch(JSON.stringify(f.db.queries),/synthetic@example\.invalid|Synthetic case|FAKE QA MESSAGE/);
});
test('Daily cap blocks provider request before delivery',async()=>{
 const h=await handler(),f=setup({enabled:true,count:40});
 const r=await parse(await h(req('send','POST',payload())));
 assert.equal(r.status,429);assert.equal(r.body.code,'daily_cap');
 assert.equal(f.smtp.length,0);
});
