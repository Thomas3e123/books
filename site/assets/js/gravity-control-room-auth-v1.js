// Gravity Site Control Room — owner sign-in gate.
// Uses the site's existing Gravity Identity client (window.GravityCustomerIdentity,
// built from @netlify/identity). This gate is only a convenience for the page:
// the archive API independently verifies the Identity session and owner
// allowlist on every request, and refuses everything when the allowlist is unset.
(()=>{'use strict';
const $=id=>document.getElementById(id);
const ACCESS='/gravity-control-room/access';
const panels=['signinPanel','resetPanel','deniedPanel','lockedPanel','unlock'];
const gate={owner:false,email:'',onWipe:null,start,reset};
window.GravityControlRoomGate=gate;
let auth=null;
function show(id){const c=$('signinCheck');if(c)c.hidden=true;for(const p of panels){const el=$(p);if(el)el.hidden=p!==id}if(id!=='unlock'&&$('app'))$('app').hidden=true}
function say(id,text,isError){const el=$(id);if(!el)return;el.textContent=text||'';el.classList.toggle('error',!!isError)}
function identityMissing(error){return error&&(error.name==='MissingIdentityError'||/identity is not (?:configured|enabled)/i.test(String(error.message||'')))}
function lockedForIdentity(){
 say('lockedTitle','Owner sign-in is unavailable');
 say('lockedText','Netlify Identity did not respond on this site, so the Control Room stays locked. Nothing was loaded and nothing can be saved.');
 show('lockedPanel');
}
function waitForIdentity(){
 if(window.GravityCustomerIdentity)return Promise.resolve(window.GravityCustomerIdentity);
 return new Promise(resolve=>{
  const done=()=>resolve(window.GravityCustomerIdentity||null);
  window.addEventListener('gravity:identity-ready',done,{once:true});
  setTimeout(done,8000);
 });
}
async function checkAccess(){
 let r,data={};
 try{
  r=await fetch(ACCESS,{method:'GET',credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'});
  data=await r.json().catch(()=>({}));
 }catch{
  gate.owner=false;
  say('lockedTitle','Control Room service is unreachable');
  say('lockedText','The private archive service could not be reached. Check your connection and reload. Nothing was loaded.');
  show('lockedPanel');return;
 }
 if(r.ok&&data.owner===true){
  gate.owner=true;gate.email=data.email||'';
  say('ownerSignedIn','Signed in as '+gate.email);
  say('unlockSignedIn','Signed in as '+gate.email+'.');
  if($('app').hidden)show('unlock');
  return;
 }
 gate.owner=false;
 if(typeof gate.onWipe==='function')gate.onWipe();
 if(data.code==='owner_not_configured'){
  say('lockedTitle','Control Room is locked');
  say('lockedText','The owner allowlist has not been configured for this deploy, so the archive refuses every request. No records can be opened or saved until it is configured.');
  show('lockedPanel');return;
 }
 if(r.status===403){
  let who='';try{const u=await auth?.getUser();who=u?.email||''}catch{}
  say('deniedText',(who?who+' is':'This account is')+' signed in, but it is not the Gravity site owner account. Sign out and sign in with the owner account.');
  show('deniedPanel');return;
 }
 if(r.status===401){show('signinPanel');return}
 say('lockedTitle','Control Room is unavailable');
 say('lockedText',(data.error||'The private archive service returned an unexpected response.')+' Nothing was loaded.');
 show('lockedPanel');
}
function reset(data){
 gate.owner=false;
 if(typeof gate.onWipe==='function')gate.onWipe();
 if(data&&data.code==='owner_not_configured'){checkAccess();return}
 if(data&&data.code==='not_owner'){checkAccess();return}
 say('signinStatus','Your owner session ended. Sign in again to continue.',true);
 show('signinPanel');
}
async function signOut(){
 gate.owner=false;
 if(typeof gate.onWipe==='function')gate.onWipe();
 try{await auth?.logout()}catch{}
 say('signinStatus','Signed out. The archive is locked.');
 show('signinPanel');
}
async function start(){
 auth=await waitForIdentity();
 if(!auth){lockedForIdentity();return}
 $('signinForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector('button[type="submit"]');
  const email=$('signinEmail').value.trim(),password=$('signinPassword').value;
  if(!email||!password){say('signinStatus','Enter the owner email and password.',true);return}
  button.disabled=true;say('signinStatus','Signing in…');
  try{
   await auth.login(email,password);
   $('signinPassword').value='';say('signinStatus','');
   await checkAccess();
  }catch(error){
   if(identityMissing(error)){lockedForIdentity();return}
   const s=error&&error.status;
   say('signinStatus',s===401||s===400?'Email or password was not accepted. If this is a new account, confirm the email first.':'Sign-in failed: '+(error&&error.message||'unknown error'),true);
  }finally{button.disabled=false}
 });
 $('forgotToggle').addEventListener('click',()=>{$('recoveryForm').hidden=!$('recoveryForm').hidden});
 $('recoveryForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const button=e.currentTarget.querySelector('button');button.disabled=true;
  try{
   await auth.requestPasswordRecovery($('recoveryEmail').value.trim());
   e.currentTarget.reset();
   say('signinStatus','If that email has a Gravity account, a password recovery link is on its way. Your archive passphrase does not change.');
  }catch(error){say('signinStatus','Recovery request was not completed: '+(error&&error.message||'unknown error'),true)}
  finally{button.disabled=false}
 });
 $('resetForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const pw=$('resetPassword').value,confirm=$('resetConfirm').value;
  if(pw.length<12||pw!==confirm){say('resetStatus','Enter matching passwords of at least 12 characters.',true);return}
  const button=e.currentTarget.querySelector('button');button.disabled=true;
  try{await auth.updateUser({password:pw});e.currentTarget.reset();await checkAccess()}
  catch(error){say('resetStatus','Password was not updated: '+(error&&error.message||'unknown error'),true)}
  finally{button.disabled=false}
 });
 for(const id of ['deniedSignOut','appSignOut'])$(id)?.addEventListener('click',signOut);
 if(location.hash&&/(?:confirmation_token|recovery_token|access_token|email_change_token)=/.test(location.hash)){
  try{
   const cb=await auth.handleAuthCallback();
   // Callback tokens must not remain in navigation history.
   history.replaceState(null,'',location.pathname+location.search);
   if(cb&&cb.type==='recovery'){say('resetStatus','Recovery link accepted. Set a new account password.');show('resetPanel');return}
   if(cb&&cb.type==='confirmation')say('signinStatus','Email confirmed.');
  }catch(error){
   history.replaceState(null,'',location.pathname+location.search);
   if(identityMissing(error)){lockedForIdentity();return}
   say('signinStatus','The account link could not be used: '+(error&&error.message||'unknown error')+'. Request a new link if it expired.',true);
  }
 }
 await checkAccess();
}
})();
