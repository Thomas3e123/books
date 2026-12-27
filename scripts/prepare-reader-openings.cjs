'use strict';
// Publisher-only tooling. Default is a no-cost coverage check. Generation is
// opt-in, uses Gravity's existing verified article TTS route, and never sends
// a request for an unreleased report or an already indexed, valid clip.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const auth=require('../functions/gravity-tts/voice-auth.cjs');
const root=path.resolve(__dirname,'..'),site=path.join(root,'site');
const indexPath=path.join(site,'assets/js/book-reader-openings.js');
const prefix="window.GRAVITY_READER_OPENINGS=";
const host='https://gravityleadershipsystem.com';
const hash=value=>createHash('sha256').update(value).digest('hex');
const existing=()=>fs.existsSync(indexPath)?JSON.parse(fs.readFileSync(indexPath,'utf8').trim().slice(prefix.length,-1)):{version:'fast-opening-v2',voice:'gravity',speed:0.98,entries:{}};
const save=index=>fs.writeFileSync(indexPath,prefix+JSON.stringify(index,null,2)+';\n');
function clipPath(source,textHash,audioHash){return path.join(site,'assets/audio/reader-openings',source,textHash+'.'+audioHash.slice(0,16)+'.mp3');}
function validMp3(bytes){return bytes.length>=1000&&bytes.length<=512*1024&&(bytes.subarray(0,3).equals(Buffer.from('ID3'))||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0));}
function validEntry(source,text,clip){
 if(!clip||clip.textHash!==hash(text)||!/^[a-f0-9]{64}$/.test(clip.audioHash))return false;
 try{const b=fs.readFileSync(clipPath(source,clip.textHash,clip.audioHash));return b.length===clip.bytes&&validMp3(b)&&hash(b)===clip.audioHash;}catch{return false;}
}
function record(index,source,text,bytes){
 if(!validMp3(bytes))throw Error('Invalid or oversized MP3 for '+source);
 const textHash=hash(text),audioHash=hash(bytes),file=clipPath(source,textHash,audioHash);
 fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);
 const clips=index.entries[source]||[];const entry={textHash,audioHash,bytes:bytes.length,characters:text.length};
 index.entries[source]=[...clips.filter(x=>x.textHash!==textHash),entry];save(index);return entry;
}
async function localArticle(slug){
 const {default:handle}=await import('../functions/gravity-report/index.mjs');
 const r=await handle(new Request(host+'/gravity-report/reader-text?slug='+encodeURIComponent(slug)));
 if(!r.ok)throw Error('Article is not published in this source revision: '+slug);
 return r.text();
}
async function liveArticle(slug){
 const r=await fetch(host+'/gravity-report/reader-text?slug='+encodeURIComponent(slug),{signal:AbortSignal.timeout(15000)});
 if(!r.ok||!/^text\/plain/i.test(r.headers.get('content-type')||''))throw Error('Article is not published live: '+slug);
 return r.text();
}
async function main(){
 const args=process.argv.slice(2);const selected=args.find(a=>a.startsWith('--report='))?.slice(9),generate=args.includes('--generate'),importAt=args.indexOf('--import-mp3');
 if(selected&&!/^[-a-z0-9]+$/.test(selected))throw Error('Invalid report slug');
 if(importAt>=0&&(!selected||generate))throw Error('Provide one --report=slug with --import-mp3 clip1 clip2');
 const index=existing();if(index.version!=='fast-opening-v2'||index.voice!=='gravity'||index.speed!==.98)throw Error('Unsupported opening catalog');
 const {default:handle}=await import('../functions/gravity-report/index.mjs');
 const schedule=await (await handle(new Request(host+'/gravity-report/articles.json'))).json();
 const slugs=selected?[selected]:schedule.articles.filter(a=>a.released).map(a=>a.slug);
 const plan=[];
 for(const slug of slugs){const raw=await localArticle(slug),source='gravity-report-'+slug;
  const parts=auth.splitFastOpeningParts(auth.chunkText(raw)).slice(0,2);if(parts.length<1)throw Error('No narration: '+slug);
  plan.push({slug,source,raw,parts,missing:parts.map((text,i)=>({text,i})).filter(({text})=>!index.entries[source]?.some(clip=>validEntry(source,text,clip)))});
 }
 const missing=plan.flatMap(x=>x.missing);const chars=missing.reduce((n,p)=>n+p.text.length,0);
 console.log(JSON.stringify({reports:plan.length,missingClips:missing.length,characters:chars,estimatedUsdAt15PerMillion:chars*15/1e6,mode:generate?'generate':importAt>=0?'import':'plan'}));
 if(!generate&&importAt<0)return;
 // The first result is not a blank check. Explicitly cap the number of new
 // generates; failed requests do not retry, and successful clips checkpoint.
 const maxArg=args.find(x=>x.startsWith('--max-clips='));const max=Number(maxArg?.slice(12)||2);
 if(generate&&(!Number.isInteger(max)||max<1||missing.length>max))throw Error('Generation limit exceeded; review plan and set an explicit --max-clips=N');
 // Check every local/live article before spending any voice credits.
 const queue=[];
 for(const item of plan){
  if(!item.missing.length)continue;
  if(await liveArticle(item.slug)!==item.raw)throw Error('Live article differs from reviewed source: '+item.slug);
  for(const part of item.missing)queue.push({item,...part});
 }
 async function produce({item,text,i}){
  let bytes;
  if(importAt>=0){const f=args[importAt+1+i];if(!f)throw Error('Missing MP3 for part '+(i+1));bytes=fs.readFileSync(f);}
  else{
   const response=await fetch(host+'/.netlify/functions/gravity-tts',{method:'POST',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify({text,voice:'gravity',speed:.98,readerSource:item.source}),signal:AbortSignal.timeout(65000)});
   if(!response.ok||!/^audio\//i.test(response.headers.get('content-type')||''))throw Error('Voice request failed for '+item.slug+' part '+(i+1)+' (HTTP '+response.status+'); no automatic retry.');
   bytes=Buffer.from(await response.arrayBuffer());
  }
  const entry=record(index,item.source,text,bytes);
  index.entries[item.source]=index.entries[item.source].filter(clip=>item.parts.some(t=>validEntry(item.source,t,clip)));save(index);
  console.log(item.slug+' part '+(i+1)+' '+entry.bytes+' bytes');
 }
 // Limit requests to 15 starts/minute and 3 simultaneous generations.
 // A failed request stops new launches; already-started results checkpoint.
 const active=new Set();let error=null,lastStart=0;
 for(const task of queue){
  if(error)break;
  if(active.size>=3)await Promise.race(active);
  if(error)break;
  const delay=generate?Math.max(0,4000-(Date.now()-lastStart)):0;
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  if(error)break;
  lastStart=Date.now();
  const job=produce(task).catch(e=>{error??=e;}).finally(()=>active.delete(job));active.add(job);
 }
 await Promise.all(active);if(error)throw error;

}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
