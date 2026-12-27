// Transactional access mail only. Never log addresses, tokens, provider bodies,
// request headers, API keys, or full provider account data.
const BASE='https://api.brevo.com/v3';
const SENDER='thomas.butler@gravityleadershipsystem.com';
const DOMAIN='gravityleadershipsystem.com';
export function providerCategory(status,body){
 const message=String(body?.message||'').toLowerCase(),code=String(body?.code||'').toLowerCase();
 if(/(?:unrecogni[sz]ed|unauthori[sz]ed|blocked|allowlist|whitelist).*\bip\b|\bip\b.*(?:unrecogni[sz]ed|unauthori[sz]ed|blocked|allowlist|whitelist)/.test(message))return 'ip_not_authorized';
 if(/(?:api.?key|credential).*(?:invalid|not found|expired|revoked)|(?:invalid|expired|missing|revoked).*api.?key/.test(message))return 'api_key_rejected';
 if(/sender|domain|dkim|spf/.test(message))return 'sender_or_domain';
 if(/credit|quota|limit|plan|balance/.test(message)||status===402||status===429)return 'quota_or_rate_limit';
 if(/transactional.*(?:disabled|not activated|suspend|restrict)|account.*(?:disabled|suspend|restrict|inactive|blocked)/.test(message))return 'account_or_transactional_restricted';
 if(status===401||status===403||code==='unauthorized')return 'authorization_rejected';
 if(status>=500)return 'provider_server_error';
 return 'provider_request_rejected';
}
function settings(apiKey){return {accept:'application/json','api-key':apiKey,'content-type':'application/json'};}
async function diagnostic(apiKey,fetcher){
 const check=async(path)=>{try{const r=await fetcher(BASE+path,{headers:settings(apiKey),signal:AbortSignal.timeout(3500)});return {status:r.status,body:r.ok?await r.json().catch(()=>null):null};}catch{return {status:0,body:null};}};
 const [senders,domain]=await Promise.all([check('/senders'),check('/senders/domains/'+DOMAIN)]);
 const matching=senders.body?.senders?.find(s=>String(s.email).toLowerCase()===SENDER);
 const dns=domain.body?.dns_records||{};
 console.warn('Library Brevo configuration',JSON.stringify({
  senderLookupStatus:senders.status,senderActive:senders.status===200?matching?.active===true:null,
  sameDomainActiveSenderCount:senders.status===200?(senders.body?.senders||[]).filter(x=>x.active&&String(x.email).toLowerCase().endsWith('@'+DOMAIN)).length:null,
  domainLookupStatus:domain.status,domainVerified:domain.body?.verified??null,domainAuthenticated:domain.body?.authenticated??null,
  dkim:typeof dns.dkim_record?.status==='boolean'?dns.dkim_record.status:null,
  spf:typeof dns.spf_record?.status==='boolean'?dns.spf_record.status:null
 }));
}
let lastDiagnostic=0;
export async function sendLibraryLink({apiKey,email,link,fetcher=fetch,diagnose=true}){
 if(!apiKey){console.warn('Library Brevo send missing configuration');return {accepted:false,definiteFailure:true};}
 try{
  const response=await fetcher(BASE+'/smtp/email',{method:'POST',signal:AbortSignal.timeout(8500),headers:settings(apiKey),body:JSON.stringify({
   sender:{name:'Gravity',email:SENDER},to:[{email}],subject:'Your Gravity library sign-in link',
   textContent:'Use this one-time link within 15 minutes to return to the Gravity Customer Portal.\n\n'+link+'\n\nIf you need access later, request a fresh link at https://gravityleadershipsystem.com/register. If you did not request this link, ignore this message. Never forward sign-in links.'
  })});
  if(response.ok){console.info('Library Brevo send accepted',response.status);return {accepted:true,definiteFailure:false};}
  const data=await response.json().catch(()=>null);
  console.warn('Library Brevo send rejected',JSON.stringify({status:response.status,category:providerCategory(response.status,data)}));
  // Read only authenticated sender/domain status, not raw provider values.
  if(diagnose&&Date.now()-lastDiagnostic>60000){lastDiagnostic=Date.now();await diagnostic(apiKey,fetcher);}
  return {accepted:false,definiteFailure:response.status>=400&&response.status<500};
 }catch(e){console.warn('Library Brevo network failure',e?.name||'Error');return {accepted:false,definiteFailure:false};}
}
