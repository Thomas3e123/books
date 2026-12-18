'use strict';
// Fake Twilio calls only. Imports the actual signature verifier into a test
// harness; no customer records, real webhook endpoints or paid minutes.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHmac}=require('node:crypto');
const h=fs.readFileSync(path.resolve(__dirname,'../functions/gravity-control-room-twilio-webhook/index.mjs'),'utf8');
const lib=fs.readFileSync(path.resolve(__dirname,'../netlify/lib/gravity-control-room-twilio.mjs'),'utf8');
const db="import { getDatabase } from '@netlify/database';";
const imp="import {\n  OWNER_CLIENT_IDENTITY, RECORDING_NOTICE, isUsNumber, normalizeUsNumber, ownerKeyRegistered, readFormBody,\n  storeSealedEvent, twilioConfig, validTwilioSignature, xml,\n} from '../../netlify/lib/gravity-control-room-twilio.mjs';";
assert.ok(h.includes(db)&&h.includes(imp),'Webhook dependency changed');
const x=lib.indexOf('export function validTwilioSignature('),y=lib.indexOf('export async function readFormBody',x);
assert.ok(x>=0&&y>x,'Real signature verifier changed');
const actual=lib.slice(x,y).replace('export function validTwilioSignature','function validTwilioSignature');
const shim=[
"import {createHmac,timingSafeEqual} from 'node:crypto';",
"const fake=()=>globalThis.__gravityTwilioQa;",
"const getDatabase=()=>({pool:fake()});",
"const ownerKeyRegistered=async()=>fake().keyReady;",
"const storeSealedEvent=async(pool,event)=>{fake().events.push(event);return true;};",
"const twilioConfig=()=>fake().config;",
"const readFormBody=async request=>request.text();",
"const OWNER_CLIENT_IDENTITY='gravity_owner';",
"const RECORDING_NOTICE='This call is recorded for quality assurance and training.';",
"const isUsNumber=v=>/^\\+1[2-9]\\d{9}$/.test(String(v||''));",
"const normalizeUsNumber=v=>{let n=String(v||'').replace(/[^0-9]/g,'');return n.length===10?'+1'+n:n.length===11&&n[0]==='1'?'+'.concat(n):'';};",
"const xml=v=>String(v).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&apos;'}[c]));",
actual
].join('\n');
let load;
const handler=async()=>{load ||=import('data:text/javascript;base64,'+Buffer.from(h.replace(db,'').replace(imp,shim)).toString('base64'));return (await load).default;};
const base='https://gravityleadershipsystem.com/gravity-control-room/twilio-webhook/';
const config=()=>({accountSid:'AC'+'a'.repeat(32),authToken:'b'.repeat(32),appSid:'AP'+'c'.repeat(32),businessNumber:'+15018882345',canValidate:true,ready:true});
const state=(keyReady=true)=>{let a={config:config(),keyReady,events:[]};globalThis.__gravityTwilioQa=a;return a;};
function request(route,data={},bad=false,method='POST'){
 const url=base+route,form=new URLSearchParams({AccountSid:config().accountSid,...data});
 const keys=[...new Set([...form.keys()])].sort();
 let signed=url;for(const k of keys)for(const v of form.getAll(k).sort())signed+=k+v;
 const sig=createHmac('sha1',config().authToken).update(signed,'utf8').digest('base64');
 return new Request(url,{method,headers:{'content-type':'application/x-www-form-urlencoded','x-twilio-signature':bad?'INVALID':sig},
 body:method==='GET'?undefined:form.toString()});
}
const call='CA'+'d'.repeat(32),sms='SM'+'e'.repeat(32);
test('Unknown, GET, missing key and forged signature refuse access',async()=>{
 const fn=await handler(),s=state();
 assert.equal((await fn(request('bad-route'))).status,404);
 assert.equal((await fn(request('voice/inbound',{},false,'GET'))).status,405);
 s.config.canValidate=false;
 assert.equal((await fn(request('voice/inbound',{CallSid:call}))).status,503);
 s.config.canValidate=true;
 assert.equal((await fn(request('voice/inbound',{CallSid:call},true))).status,403);
 assert.equal((await fn(request('voice/inbound',{CallSid:call,AccountSid:'AC'+'f'.repeat(32)}))).status,403);
 assert.equal(s.events.length,0);
});
test('Without the owner decryption key, valid signed calls do not ring the owner',async()=>{
 const fn=await handler(),s=state(false);
 const res=await fn(request('voice/inbound',{CallSid:call,To:config().businessNumber,From:'+15016667788'}));
 const body=await res.text();
 assert.equal(res.status,200);assert.match(body,/not available right now/);
 assert.doesNotMatch(body,/<Dial/);assert.equal(s.events.length,0);
});
test('Inbound plays hold and recording notice before Dial/record, logged once',async()=>{
 const fn=await handler(),s=state();
 const res=await fn(request('voice/inbound',{CallSid:call,To:config().businessNumber,From:'+15016667788'}));
 const body=await res.text(),hold=body.indexOf('Please hold'),notice=body.indexOf('This call is recorded'),dial=body.indexOf('<Dial');
 assert.ok(hold>0&&notice>hold&&dial>notice,'Never ring before recording notice');
 assert.match(body,/answerOnBridge="true"/);assert.match(body,/record="record-from-answer-dual"/);
 assert.match(body,/<Client>gravity_owner<\/Client>/);assert.equal(s.events.length,1);
 assert.equal(s.events[0].type,'call.inbound.received');
});
test('Outbound records only valid owner client and plays separate customer whisper',async()=>{
 const fn=await handler(),s=state();
 const args={CallSid:call,ApplicationSid:config().appSid,From:'client:gravity_owner',To:'+15012223344',GravityRef:'synthetic-ref-123'};
 let response=await fn(request('voice/outbound',{...args,From:'client:attacker'}));
 assert.doesNotMatch(await response.text(),/<Number/);assert.equal(s.events.length,0);
 response=await fn(request('voice/outbound',args));
 const body=await response.text();
 assert.ok(body.indexOf('This call is recorded')<body.indexOf('<Dial'));
 assert.match(body,/record="record-from-answer-dual"/);assert.match(body,/voice\/whisper/);
 assert.equal(s.events.length,1);
 assert.match(await (await fn(request('voice/whisper',{CallSid:call}))).text(),/This call is recorded/);
});
test('Inbound SMS only records events to configured business number',async()=>{
 const fn=await handler(),s=state();
 await fn(request('sms/inbound',{MessageSid:sms,To:'+15012223344',From:'+15016667788',Body:'SYNTHETIC'}));
 assert.equal(s.events.length,0);
 await fn(request('sms/inbound',{MessageSid:sms,To:config().businessNumber,From:'+15016667788',Body:'SYNTHETIC'}));
 assert.equal(s.events.length,1);assert.equal(s.events[0].type,'sms.inbound');
});
