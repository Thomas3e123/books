// Run only in the private release directory. Never write submission data to the site or logs.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const url='https://api.netlify.com/api/v1/forms/6adad98d4354e7363da8545e/submissions?per_page=100';
const res=await fetch(url,{headers:{Authorization:'Bearer '+process.env.NETLIFY_AUTH_TOKEN}});
if(!res.ok)throw Error('Cannot verify previous Gravity registrations '+res.status);
const emails=(await res.json()).map(r=>r.data?.email||r.email).filter(Boolean);
const hashes=[...new Set(emails.map(x=>createHash('sha256').update(x.trim().toLowerCase()).digest('hex')))];
const file=process.argv[2];
fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('/*REGISTERED_HASHES*/',JSON.stringify(hashes).slice(1,-1)));
console.log('Previous Gravity registrations recognized',hashes.length);
