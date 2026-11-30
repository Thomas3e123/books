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
if(isPreview&&!optedIn&&!facilitiesPilotReview){
  console.log('Gravity: skipping automatic Netlify preview build; GitHub CI remains active.');
  process.exit(0);
}
console.log('Gravity: continuing Netlify build for '+(context||'unspecified')+' context.');
process.exit(1);
