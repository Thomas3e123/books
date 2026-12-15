import {getDatabase} from '@netlify/database';
import {createHash,randomBytes} from 'node:crypto';
export const config={path:'/api/library/:action'};
const legacy=new Set([/*REGISTERED_HASHES*/]);
const hash=x=>createHash('sha256').update(x).digest('hex');
const token=()=>randomBytes(32).toString('hex');
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store',...headers}});
const fail=(error,status=400)=>reply({error},status);
let ready;
async function prepare(db){
 await db.sql`CREATE TABLE IF NOT EXISTS gravity_library_members (member_hash text PRIMARY KEY,registered_at timestamptz DEFAULT now())`;
 await db.sql`CREATE TABLE IF NOT EXISTS gravity_library_credentials (digest text PRIMARY KEY,kind text NOT NULL,expires_at timestamptz NOT NULL)`;
 await db.sql`CREATE TABLE IF NOT EXISTS gravity_library_limits (bucket text PRIMARY KEY,hits integer NOT NULL,expires_at timestamptz NOT NULL)`;
}
async function issue(db){
 const value=token();
 await db.sql`INSERT INTO gravity_library_credentials VALUES (${hash(value)},'session',now()+interval '30 days')`;
 return reply({ok:true},200,{'Set-Cookie':'__Host-gravity-library='+value+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000'});
}
async function limited(db,key,max){
 const bucket=hash(key+':'+Math.floor(Date.now()/900000));
 const [r]=await db.sql`INSERT INTO gravity_library_limits VALUES (${bucket},1,now()+interval '30 minutes') ON CONFLICT(bucket) DO UPDATE SET hits=gravity_library_limits.hits+1 RETURNING hits`;
 return r.hits>max;
}
export default async function handler(req,ctx){
 const url=new URL(req.url),action=url.pathname.split('/').pop();
 const value=(req.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-gravity-library=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(action==='session'&&!value)return reply({active:false},401);
 if(action!=='session'&&(req.method!=='POST'||req.headers.get('origin')!==url.origin))return fail('Use the registration page.',403);
 try{
  const db=getDatabase();
  await (ready??=prepare(db).catch(err=>{ready=null;throw err}));
  if(action==='session'){
   const rows=await db.sql`SELECT 1 FROM gravity_library_credentials WHERE digest=${hash(value)} AND kind='session' AND expires_at>now()`;
   return reply({active:!!rows.length},rows.length?200:401);
  }
  const raw=await req.text();if(raw.length>6000)return fail('Please shorten your entry.');
  const data=JSON.parse(raw),email=String(data.email||'').trim().toLowerCase();
  if(await limited(db,'ip:'+ctx.ip,30))return fail('Please wait 15 minutes before trying again.',429);
  await db.sql`DELETE FROM gravity_library_credentials WHERE expires_at<=now()`;
  await db.sql`DELETE FROM gravity_library_limits WHERE expires_at<=now()`;
  if(action==='redeem'){
   if(!/^[a-f0-9]{64}$/.test(data.token))return fail('Invalid link.');
   const rows=await db.sql`DELETE FROM gravity_library_credentials WHERE digest=${hash(data.token)} AND kind='link' AND expires_at>now() RETURNING digest`;
   if(!rows.length)return fail('This link expired or was already used. Request another.');
   return await issue(db);
  }
  if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))return fail('Use your registration email.');
  const member=hash(email);
  if(action==='register'){
   if(!['first_name','role','primary_need'].every(k=>typeof data[k]==='string'&&data[k].trim())||data.founding_year_feedback_expectation!=='understood'||data['bot-field'])return fail('Please complete the required registration fields.');
   await db.sql`INSERT INTO gravity_library_members(member_hash) VALUES (${member}) ON CONFLICT DO NOTHING`;
   return await issue(db);
  }
  if(action!=='return')return fail('Unknown action.',404);
  const apiKey=Netlify.env.get('BREVO_API_KEY');
  if(!apiKey)return fail('Email delivery is unavailable. Contact the Help Center.',503);
  const response=()=>reply({ok:true});
  if(await limited(db,'mail:'+member,3))return response();
  const members=await db.sql`SELECT 1 FROM gravity_library_members WHERE member_hash=${member}`;
  if(!members.length&&!legacy.has(member))return response();
  const code=token(),link='https://gravityleadershipsystem.com/register#access='+code;
  await db.sql`INSERT INTO gravity_library_credentials VALUES (${hash(code)},'link',now()+interval '15 minutes')`;
  const result=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',signal:AbortSignal.timeout(9000),headers:{'api-key':apiKey,'Content-Type':'application/json'},body:JSON.stringify({sender:{name:'Gravity',email:'thomas.butler@gravityleadershipsystem.com'},to:[{email}],subject:'Your Gravity library sign-in link',textContent:'Use this one-time link within 15 minutes to return to the Gravity Customer Portal.\n\n'+link+'\n\nIf you did not request this link, ignore this message. Never forward sign-in links.'})});
  if(!result.ok)return fail('Email delivery is temporarily unavailable. Please use the Help Center.',503);
  return response();
 }catch{return fail('Library access could not be confirmed. Please try again or contact the Help Center.',503)}
}
