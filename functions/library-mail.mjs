// Transactional library mail only. Use Brevo's dedicated SMTP credential over
// authenticated TLS. Do not log addresses, credentials, tokens or provider text.
import nodemailer from 'nodemailer';
const HOST='smtp-relay.brevo.com';
const SENDER='thomas.butler@gravityleadershipsystem.com';
export function isLibraryEmail(email){
 // A single mailbox, never a display name, list or SMTP control/header data.
 return typeof email==='string'&&email.length<=254&&/^[^\s@,;<>"()\\\x00-\x1f\x7f]+@[^\s@,;<>"()\\\x00-\x1f\x7f]+\.[^\s@,;<>"()\\\x00-\x1f\x7f]+$/.test(email);
}
export function smtpCategory(error){
 const code=String(error?.code||'');
 const status=Number(error?.responseCode||0);
 if(code==='EAUTH'||status===535||status===534)return 'smtp_authentication_rejected';
 if(code==='ETIMEDOUT')return 'smtp_timeout';
 if(code==='ESOCKET'||code==='ECONNECTION'||code==='EDNS')return 'smtp_connection_failed';
 if(code==='ETLS')return 'smtp_tls_failed';
 if(code==='EENVELOPE')return 'smtp_envelope_rejected';
 if(status>=400&&status<=499)return 'smtp_temporary_rejection';
 if(status>=500&&status<=599)return 'smtp_permanent_rejection';
 return 'smtp_send_failed';
}
export async function sendLibraryLink({config,email,link,createTransport=nodemailer.createTransport.bind(nodemailer)}){
 if(!config?.user||!config?.pass){console.warn('Library Brevo SMTP missing configuration');return {accepted:false,definiteFailure:true};}
 if(!isLibraryEmail(email)||!/^https:\/\/gravityleadershipsystem\.com\/register(?:\?return=reader)?#access=[a-f0-9]{64}$/.test(link)){
  console.warn('Library Brevo SMTP invalid message');return {accepted:false,definiteFailure:true};
 }
 let transport;
 try{
  transport=createTransport({
   host:HOST,port:465,secure:true,
   auth:{user:config.user,pass:config.pass},
   tls:{servername:HOST,minVersion:'TLSv1.2',rejectUnauthorized:true},
   connectionTimeout:5000,greetingTimeout:5000,socketTimeout:8500,
   disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false
  });
  const result=await transport.sendMail({
   from:{name:'Gravity',address:SENDER},to:[{address:email}],
   envelope:{from:SENDER,to:[email]},
   subject:'Your Gravity library sign-in link',
   text:'Use this one-time link within 15 minutes to return to '+(link.includes('?return=reader#')?'the Gravity Book Reader':'the Gravity Customer Portal')+'.\n\n'+link+'\n\nIf you need access later, request a fresh link at https://gravityleadershipsystem.com/register. If you did not request this link, ignore this message. Never forward sign-in links.',
   disableFileAccess:true,disableUrlAccess:true
  });
  const accepted=Array.isArray(result?.accepted)&&result.accepted.length===1&&String(result.accepted[0]).toLowerCase()===email.toLowerCase();
  if(accepted){console.info('Library Brevo SMTP send accepted');return {accepted:true,definiteFailure:false};}
  console.warn('Library Brevo SMTP no confirmed acceptance');return {accepted:false,definiteFailure:false};
 }catch(error){
  const status=Number(error?.responseCode||0),category=smtpCategory(error);
  console.warn('Library Brevo SMTP send failed',JSON.stringify({status:status>=400&&status<=599?status:null,category}));
  // Preserve a one-use token on an uncertain network outcome; a provider
  // rejection confirms no message was accepted. Never retry automatically.
  return {accepted:false,definiteFailure:(status>=400&&status<=599)||category==='smtp_authentication_rejected'||category==='smtp_envelope_rejected'};
 }finally{try{transport?.close();}catch{}}
}
