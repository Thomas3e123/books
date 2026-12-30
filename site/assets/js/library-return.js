(()=>{
 window.addEventListener("hashchange",()=>{if(/^#access=[a-f0-9]{64}$/.test(location.hash))location.reload()});
 const form=document.getElementById('return-access'),status=document.getElementById('link-status'),button=form.querySelector('button');
 const token=window.gravityReturnCode;delete window.gravityReturnCode;
 const key='gravity_founding_year_download_access_v1';
 const readerReturn=new URLSearchParams(location.search).get('return')==='reader';
 const signInPath='/register'+(readerReturn?'?return=reader':'');
 if(token){
  history.replaceState(null,'',signInPath);
  form.querySelector('label').hidden=true;form.elements.email.disabled=true;
  button.textContent='Confirm sign-in';status.textContent=readerReturn?'Continue to your Book Reader.':'Continue to your completed library.';form.scrollIntoView();
 }
 const target=new URLSearchParams(location.search).get('file');
 if(target&&/^\/assets\/(downloads|free-resources|customer-resources)\//.test(target)){
  const u=new URL(target,location.origin);
  if(u.origin===location.origin)try{localStorage.setItem('gravity_pending_download_v1',u.href)}catch{}
 }
 form.onsubmit=async e=>{
  e.preventDefault();button.disabled=true;status.textContent='Working…';
  try{
   const r=await fetch('/api/library/'+(token?'redeem':'return'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(token?{token}:{email:form.elements.email.value,...(readerReturn?{returnTo:'reader'}:{})})});
   const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Please try again.');
   if(token){
    // The server has already issued the HttpOnly session; browser storage
    // is optional and must never turn a redeemed one-use link into an error.
    let pending=false;try{localStorage.setItem(key,'registered');pending=!!localStorage.getItem('gravity_pending_download_v1')}catch(_){}
    location.replace(readerReturn?'/book-reader':pending?'/registration-thanks':'/customer-resources');return;
   }
   status.textContent='If this address is registered, check your inbox and spam folder for a one-use link. New here? Complete the registration form below.';
  }catch(err){
   status.textContent=err.message+' ';
   const a=document.createElement('a');a.href=token?signInPath+'#return-access':'/help-center';a.textContent=token?'Request another link':'Get access assistance';status.append(a);
  }finally{button.disabled=false}
 }
})();
