'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const auth=require('../functions/gravity-tts/voice-auth.cjs');
const root=path.resolve(__dirname,'../site'),prefix='window.GRAVITY_READER_OPENINGS=';
const hash=v=>createHash('sha256').update(v).digest('hex');
(async()=>{
 const file=fs.readFileSync(path.join(root,'assets/js/book-reader-openings.js'),'utf8').trim();
 if(!file.startsWith(prefix)||!file.endsWith(';'))throw Error('Invalid Reader opening index');
 const data=JSON.parse(file.slice(prefix.length,-1));
 if(data.version!=='fast-opening-v2'||data.voice!=='gravity'||data.speed!==.98)throw Error('Unexpected Reader opening index version/voice/speed');
 const {default:report}=await import('../functions/gravity-report/index.mjs');let count=0,total=0;
 for(const [source,clips] of Object.entries(data.entries)){
  if(!/^gravity-report-[a-z0-9-]{1,120}$/.test(source)||!Array.isArray(clips)||clips.length>2)throw Error('Invalid public Reader opening source');
  const r=await report(new Request('https://gravityleadershipsystem.com/gravity-report/reader-text?slug='+source.slice(15)));if(!r.ok)throw Error('Unpublished Report audio: '+source);
  const parts=auth.splitFastOpeningParts(auth.chunkText(await r.text())).slice(0,2);
  for(const clip of clips){
   if(!parts.some(text=>hash(text)===clip.textHash&&text.length===clip.characters)||!/^[a-f0-9]{64}$/.test(clip.audioHash))throw Error('Stale opening text: '+source+'; run scripts/prepare-reader-openings.cjs for this report.');
   const file=path.join(root,'assets/audio/reader-openings',source,clip.textHash+'.'+clip.audioHash.slice(0,16)+'.mp3');
   const bytes=fs.readFileSync(file);if(bytes.length!==clip.bytes||bytes.length<1000||bytes.length>512*1024||hash(bytes)!==clip.audioHash)throw Error('Invalid opening audio: '+source);
   count++;total+=bytes.length;
  }
 }
 console.log('Verified '+count+' published Reader opening clips ('+total+' bytes), exact text and audio hashes.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
