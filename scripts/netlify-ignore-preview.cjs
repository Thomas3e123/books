'use strict';
// Netlify: exit 0 means skip the build; exit 1 means perform the build.
// Normal PR previews and audit branch builds remain opt-in. PR 233 is the
// contained Facilities house pilot, allowed only so its draft workflow can be
// reviewed interactively before anyone considers a production release.
const context=process.env.CONTEXT||'';
const branch=process.env.BRANCH||'';
const isPreview=context==='deploy-preview'||(context==='branch-deploy'&&/^audit\//.test(branch));
const optedIn=process.env.GRAVITY_ENABLE_PREVIEW_BUILD==='1';
const facilitiesPilotReview=process.env.REVIEW_ID==='233';
// Allow only this review build while the four Pilot Room previews are verified.
const systemsPilotReview=context==='deploy-preview'&&process.env.REVIEW_ID==='255'&&process.env.SITE_ID==='fa5d39a0-bef9-4ff1-9c28-57d585d741d7';
const officialVoiceReview=context==='deploy-preview'&&process.env.REVIEW_ID==='298'&&process.env.SITE_ID==='fa5d39a0-bef9-4ff1-9c28-57d585d741d7';
// Temporary isolated audio delivery preview; remove before any production merge.
const progressiveAudioReview=context==='deploy-preview'&&branch==='test/gravity-reader-progressive-audio-20261226'&&process.env.SITE_ID==='fa5d39a0-bef9-4ff1-9c28-57d585d741d7';
if(isPreview&&!optedIn&&!facilitiesPilotReview&&!systemsPilotReview&&!officialVoiceReview&&!progressiveAudioReview){
  console.log('Gravity: skipping automatic Netlify preview build; GitHub CI remains active.');
  process.exit(0);
}
// Netlify re-builds cost money even for internal-only docs edits. On a
// production *Git* build, skip only when we can prove the commits differ solely
// in documentation. Missing refs, shallow clones and any code/config changes
// fail open (build runs). This is not an authorization to skip manual deploys.
if(context==='production'){
  const before=process.env.CACHED_COMMIT_REF||'';
  const after=process.env.COMMIT_REF||'';
  if(/^[0-9a-f]{7,40}$/i.test(before)&&/^[0-9a-f]{7,40}$/i.test(after)&&before!==after){
    const git=require('node:child_process').spawnSync('git',['diff','--name-only','--no-renames',before,after],{encoding:'utf8',timeout:6000});
    if(git.status===0){
      const changed=git.stdout.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      if(changed.length>0&&changed.every(file=>file.startsWith('docs/')||file==='README.md'||file==='CHANGELOG.md')){
        console.log('Gravity: skipping production build for documented-only changes ('+changed.length+' paths).');
        process.exit(0);
      }
    }
  }
}
console.log('Gravity: continuing Netlify build for '+(context||'unspecified')+' context.');
process.exit(1);
