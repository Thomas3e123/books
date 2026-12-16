'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const routes=['/','/books','/book-reader','/register','/start-here','/windows-programs','/gravity-assist','/gravity-sop-foundry','/gravity-shift-lab','/gravity-inventory-center','/gravity-work-study-lab','/testing-room','/apps/sop-foundry/employee-app','/apps/sop-foundry/staff-posters'];
const root=process.argv[2] || 'build/gravity-release-review';
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
assert.match(read('robots.txt'),/^Disallow:\s*\/\s*$/mi);
assert.match(read('_headers'),/^\/\*\s*\r?\n(?:[ \t]+[^\n]*\n)*?[ \t]+X-Robots-Tag: noindex, nofollow\s*$/mi);
for(const route of routes)assert.match(read(route==='/'?'index.html':route+'.html'),/<html\b/i,route);
console.log('Local review build verified: page files, robots.txt and wildcard noindex header.');
async function check(){
  for(const name of ['gravity-migration','gravity-release-review']){
    const origin='https://'+name+'--gravity-leadership-system.netlify.app';
    const pending=[...routes,'/foundry-hosted/health'];
    await Promise.all(Array.from({length:3},async()=>{
      while(pending.length){
        const url=origin+pending.shift();
        const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});
        assert.equal(response.status,401,'Expected protected preview at '+url);
        const html=(await response.text()).replaceAll('\\/','/');
        assert.ok(html.includes('https://app.netlify.com/edge-access?') && html.includes(new URL(origin).hostname),'Expected Netlify sign-in page at '+url);
      }
    }));
    console.log(name+': Netlify login required on all checked routes. Authenticated preview contents unverified.');
  }
  const health=await fetch('https://gravityleadershipsystem.com/foundry-hosted/health',{signal:AbortSignal.timeout(25000)});
  assert.equal(health.status,200);
  assert.equal((await health.json()).ok,true);
  console.log('Production Foundry health passed.');
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'Both Netlify previews require sign-in. Checked the preview files locally and the production Foundry health endpoint. Authenticated preview contents and backend responses remain unverified.\n');
}
check().catch(e=>{console.error(e);process.exitCode=1});
