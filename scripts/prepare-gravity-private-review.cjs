'use strict';
const fs=require('fs'),path='build/gravity-release-review/_headers';
fs.rmSync('build/gravity-release-review',{recursive:true,force:true});
fs.cpSync('build/gravity-production-candidate','build/gravity-release-review',{recursive:true});
fs.writeFileSync('build/gravity-release-review/robots.txt','User-agent: *'+String.fromCharCode(10)+'Disallow: /'+String.fromCharCode(10));
let headers=fs.readFileSync(path,'utf8');
const lines=headers.split(String.fromCharCode(10));
const i=lines.findIndex(line=>line.trim()==='/*');
if(i<0)throw Error('Missing wildcard headers stanza');
lines.splice(i+1,0,'  X-Robots-Tag: noindex, nofollow');
fs.writeFileSync(path,lines.join(String.fromCharCode(10)));
// Review alias must keep navigation on this isolated, non-indexed deployment.
const dir='build/gravity-release-review',target='https://gravity-release-review--gravity-leadership-system.netlify.app';
function rewrite(folder){for(const item of fs.readdirSync(folder,{withFileTypes:true})){
  const p=require('path').join(folder,item.name);
  if(item.isDirectory()){rewrite(p);continue;}
  if(!/\.(html|xml)$/.test(p))continue;
  const before=fs.readFileSync(p,'utf8');
  fs.writeFileSync(p,before.replaceAll('https://gravityleadershipsystem.com',target));
}}
rewrite(dir);
