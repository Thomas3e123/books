'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const target=path.resolve(__dirname,'../scripts/netlify-ignore-preview.cjs');
function run(context,branch,override){
 const env={...process.env,CONTEXT:context,BRANCH:branch,GRAVITY_ENABLE_PREVIEW_BUILD:override||''};
 const result=spawnSync(process.execPath,[target],{env,encoding:'utf8'});
 assert.equal(result.signal,null,result.stderr);
 return result;
}
test('Normal PR preview is skipped before invoking expensive build',()=>{
 const r=run('deploy-preview','audit/repair-branch');
 assert.equal(r.status,0);assert.match(r.stdout,/skipping automatic/);
});
test('Non-audit PR preview is also skipped by default',()=>{
 assert.equal(run('deploy-preview','feature/new-tool').status,0);
});
test('Audit branch deploy is skipped',()=>{
 assert.equal(run('branch-deploy','audit/repair-branch').status,0);
});
test('Explicit preview opt in is available for acceptance testing',()=>{
 const r=run('deploy-preview','audit/repair-branch','1');assert.equal(r.status,1);assert.match(r.stdout,/continuing/);
});
test('Production build always continues on the existing Gravity branch',()=>{
 assert.equal(run('production','feature/gravity-migration-phase1-2026-10-22').status,1);
});
test('Missing context and normal non-audit branch deploy do not prevent builds',()=>{
 assert.equal(run('','').status,1);
 assert.equal(run('branch-deploy','release/review').status,1);
});

test('documentation-only production diff is skipped, but site and unknown diffs always build',t=>{
 const fs=require('node:fs'),os=require('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gravity-ignore-docs-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 function git(args){
   const out=spawnSync('git',args,{cwd:dir,encoding:'utf8'});
   assert.equal(out.status,0,out.stderr||out.stdout);
   return out.stdout.trim();
 }
 function commit(file,data){
   const dest=path.join(dir,file);
   fs.mkdirSync(path.dirname(dest),{recursive:true});
   fs.writeFileSync(dest,data);
   git(['add',file]);
   git(['-c','user.name=Gravity QA','-c','user.email=qa@example.invalid','commit','-qm','Test fixture update']);
   return git(['rev-parse','HEAD']);
 }
 git(['init','-q']);
 const base=commit('site/index.html','site v1');
 commit('docs/report.md','documentation v1');
 const previous=git(['rev-parse','HEAD']);
 const docHead=commit('docs/report.md','documentation v2');
 function ignore(before,after){
   return spawnSync(process.execPath,[target],{
     cwd:dir,encoding:'utf8',
     env:{...process.env,CONTEXT:'production',BRANCH:'feature/gravity-migration-phase1-2026-10-22',CACHED_COMMIT_REF:before,COMMIT_REF:after}
   });
 }
 const docOnly=ignore(previous,docHead);
 assert.equal(docOnly.status,0,docOnly.stderr);
 assert.match(docOnly.stdout,/skipping production build/);
 const siteHead=commit('site/index.html','site v2');
 assert.equal(ignore(previous,siteHead).status,1,'A real site change must always build');
 assert.equal(ignore('unavailable',docHead).status,1,'Invalid cache ref must fail open');
 assert.equal(ignore(docHead,docHead).status,1,'No cached baseline must fail open');
});
