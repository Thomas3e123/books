(() => {
  'use strict';
  const key='gravity-pilot-systems-16-17-practice-v1';
  const base={system16Records:[],system17Records:[]};
  let state=base;
  try {const saved=JSON.parse(sessionStorage.getItem(key)||'null');if(saved&&Array.isArray(saved.system16Records)&&Array.isArray(saved.system17Records))state=saved;} catch {}
  const saveState=()=>{try {sessionStorage.setItem(key,JSON.stringify(state));} catch {alert('This browser did not save the practice record. Do not use real data.');}};
  const api={escape:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),getState:()=>state,newId:prefix=>prefix+'-'+crypto.randomUUID(),recordContext:()=>({}),currentMember:()=>({displayName:'Pilot sample user'}),saveState,addHistory:saveState};
  window.GravityWorkrooms=window.GravitySystem17=api;
  document.addEventListener('DOMContentLoaded',()=>{
    if(document.querySelector('[data-system-room]'))window.renderGravityWorkroom();
    if(document.querySelector('#system17Workspace'))window.renderSystem17();
  });
})();
