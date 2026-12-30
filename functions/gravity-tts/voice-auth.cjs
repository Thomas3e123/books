'use strict';
const {createHash,createHmac,timingSafeEqual}=require('node:crypto');
const allowedOrigins=new Set(['https://gravity-leadership-system.netlify.app','https://gravityleadershipsystem.com','https://www.gravityleadershipsystem.com','https://feature-gravity-migration-phase1-2026-10-22--gravity-leadership-system.netlify.app']);
function trustedOrigin(value){return allowedOrigins.has(value)||/^https:\/\/deploy-preview-\d+--gravity-leadership-system\.netlify\.app$/.test(value)}
const books=new Set(['quiet-gravity','owners-chair','systems-of-service','employee-training-sop-tracker','labor-control-scheduling-planner','sop-station-operations-builder','food-cost-waste-inventory','hiring-retention','guest-recovery','ai-prompts','sop-library-v1','sop-library-v2','sop-library-v3','bar-pour-cost','bar-inventory']);
const TEST='This is the official Gravity voice, an AI-generated narration based on Thomas Butler’s approved voice.';
const digest=text=>createHash('sha256').update(text).digest('hex');
const sign=(data,key)=>createHmac('sha256',key).update('gravity-tts-authorization-v1:').update(data).digest('base64url');
function mainContentOffset(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n');
 // Recognize actual standalone narrative headings, rather than TOC entries with page numbers.
 const toc=lines.findIndex((line,i)=>i<550&&/^(?:table of contents|contents)(?:\s*[-—]\s*continued)?\s*$/i.test(line.trim()));
 const copyright=lines.findIndex((line,i)=>i<160&&/copyright/i.test(line.trim()));
 const earliest=Math.max(0,toc>=0?toc+3:copyright>=0?copyright+3:0);
 const heading=/^(?:introduction|foreword|prologue|preface|author['’]s note|chapter\s+(?:1|one)|part\s+(?:i|1|one)|how to use (?:this|the) (?:book|workbook|library)|chapter 1\s*[-—:]\s*[^.]+)$/i;
 for(let i=earliest;i<Math.min(lines.length,1500);i++){
   if(!heading.test(lines[i].trim()))continue;
   // Genuine chapter/narrative headings are followed by prose, not rows of a contents list.
   const next=lines.slice(i+1,i+12).map(x=>x.trim()).filter(Boolean);
   // Do not confuse a TOC entry ("Chapter 1 — ...") with the actual chapter:
   // within a contents list, its next line is typically another chapter/part.
   const followsAnotherEntry=/^(?:chapter\s+\d+|part\s+(?:[ivx]+|\d+|one|two|three)|quiet mirror|appendix\s+|contents|conclusion\b|about\b|selected notes\b)/i.test(next[0]||'');
   if(followsAnotherEntry)continue;
   const isNarrative=line=>line.length>=48&&
      !/\.{3,}\s*\d+\s*$/.test(line)&&
      !/^(?:chapter\s+\d+|part\s+|quiet mirror|appendix\s+|contents|conclusion\b|about\b|selected notes\b|[\d.]+\s+[A-Z])/i.test(line);
   const hasProse=next.slice(0,9).some(isNarrative);
   if(!hasProse)continue;
   return lines.slice(0,i).join('\n').length+1;
 }
 // Volumes built as procedural libraries may begin with SOP IDs rather than
 // chapters or narrative introductions. Skip their TOC by finding the first
 // actual controlled procedure heading (not the "V3-001 - ..." contents row).
 const firstSop=lines.findIndex((line,i)=>i>toc&&i<1800&&/^V3-001\s*\|\s*[^\n]+$/.test(line.trim()));
 if(firstSop>toc)return lines.slice(0,firstSop).join('\n').length+1;
 return 0;
}

function isReaderBoilerplate(t){
  t=String(t||'').trim();
  if(!t)return false;
  if(/^PAGE\s+\d+\s*$/i.test(t)||/^\d+\s*$/.test(t))return true;
  if(/^GRAVITY\s*[|•]\s*\d+\s*$/i.test(t))return true;
  if(/^GRAVITY\s*[•|]\s*THE RESTAURANT LEADERSHIP SYSTEM\s*$/i.test(t))return true;
  if(/^THE GRAVITY RESTAURANT LEADERSHIP SYSTEM\s*[•|]\s*(?:PAGE\s*)?\d+\s*$/i.test(t))return true;
  if(/^THE GRAVITY SYSTEM\s*(?:[|•]\s*THOMAS MONROE BOOKS\s*)?(?:[|•]\s*)?(?:PAGE\s*)?\d+\s*$/i.test(t))return true;
  if(/^THE GRAVITY SYSTEM\s+\d+\s+THOMAS MONROE BOOKS\s*$/i.test(t))return true;
  if(/^\d+\s+THE GRAVITY SYSTEM(?:\s*[|•]\s*THOMAS MONROE BOOKS)?\s*$/i.test(t))return true;
  if(/^THOMAS MONROE BOOKS\s*(?:[|•]\s*)?(?:PAGE\s*)?\d+\s*$/i.test(t))return true;
  if(/^GRAVITY ELITE MASTER\s+\d+(?:\.\d+)?\s*[|•]\s*SEPTEMBER\s+20\d{2}\s*$/i.test(t))return true;
  return false;
}
function cleanReaderText(text){
  const lines=String(text||'').replace(/\r/g,'').split('\n');
  const out=[];
  for(let line of lines){
    const t=line.trim();
    if(isReaderBoilerplate(t))continue;
    out.push(line.replace(/[ \t]+$/,''));
  }
  return out.join('\n').replace(/\n{4,}/g,'\n\n\n').trim();
}

function chunkText(text,max=2200){
  const paras=cleanReaderText(text).split(/\n\s*\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
  const out=[];let cur='';
  for(const p of paras){
    if((cur+'\n\n'+p).length<=max){cur+=(cur?'\n\n':'')+p;continue;}
    if(cur)out.push(cur);cur='';
    if(p.length<=max){cur=p;continue;}
    const sent=p.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[p];
    for(const x of sent){
      if((cur+' '+x).length>max){if(cur)out.push(cur.trim());cur=x.trim();}
      else cur+=(cur?' ':'')+x.trim();
    }
  }
  if(cur)out.push(cur);
  return out.flatMap(part=>{const pieces=[];while(part.length>max){let cut=part.lastIndexOf(' ',max);if(cut<1)cut=max;pieces.push(part.slice(0,cut));part=part.slice(cut).trimStart()}if(part)pieces.push(part);return pieces});
}

// Keep the original section boundaries except its first, which is split at a
// clean sentence or word boundary. Existing checkpoints can stay on v2 layout.
function splitOpeningParts(parts){
 const first=parts[0]||'';
 if(first.length<=650)return parts.slice();
 const opening=first.slice(0,650);
 let cut=0;
 for(const match of opening.matchAll(/[.!?]["'”’)]*\s+|\n\n/g)){
   const end=match.index+match[0].length;
   if(end>=400)cut=end;
 }
 if(!cut){const space=opening.lastIndexOf(' ');cut=space>=400?space:650;}
 // Word breaks are normally available; do not split a long unbroken token.
 if(cut===650&&/\S/.test(first[649]||'')&&/\S/.test(first[650]||''))return parts.slice();
 const a=first.slice(0,cut).trim(),b=first.slice(cut).trim();
 return a&&b?[a,b,...parts.slice(1)]:parts.slice();
}
// v2 starts with at most two sentences / 200 characters, followed by a
// short bridge. That gives the next prefetch time before the long regular parts.
// Keep this deterministic algorithm identical in the Reader and voice auth.
function splitFastOpeningParts(parts){
 const first=parts[0]||'';
 if(!first)return parts.slice();
 function boundary(text,limit,maxSentences){
   const window=text.slice(0,limit+1);
   let cut=0,count=0;
   for(const match of window.matchAll(/[.!?]["'”’)]*(?=\s|$)/g)){
     const end=match.index+match[0].length;
     if(end>limit)break;
     cut=end;
     if(++count===maxSentences)break;
   }
   if(cut)return cut;
   const space=window.lastIndexOf(' ',limit);
   return space>0?space:limit;
 }
 const cut=first.length<=200?first.length:boundary(first,200,2);
 const opening=first.slice(0,cut).trim();
 let rest=first.slice(cut).trim(),tail=parts.slice(1);
 // A naturally short title/heading may already be its own part. Split the
 // following long part too, so the very short opener has a manageable bridge.
 if(!rest){rest=tail.shift()||'';}
 if(!rest)return [opening,...tail];
 if(rest.length<=500)return [opening,rest,...tail];
 const bridgeCut=boundary(rest,500,Infinity);
 return [opening,rest.slice(0,bridgeCut).trim(),rest.slice(bridgeCut).trim(),...tail].filter(Boolean);
}
function cleanText(text){return String(text||'').replace(/\*\*(.*?)\*\*/g,'$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g,'$1')}
function speechParts(text){
 let rest=cleanText(text).replace(/\s+/g,' ').trim().slice(0,2800),out=[];
 while(rest){
  const limit=out.length?600:210;
  if(rest.length<=limit){out.push(rest);break}
  let cut=rest.lastIndexOf('. ',limit);
  if(cut<limit*.45)cut=rest.lastIndexOf(' ',limit);
  if(cut<limit*.45)cut=limit;
  else if(rest.slice(cut,cut+2)==='. ')cut++;
  out.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();
 }
 return out.filter(Boolean);
}
const acknowledgments=[
 'Hold on. Let me check.',
 'Just a second. I will check.',
 'I will work on that now.',
 'Okay, yes. I will find out.',
 'I am getting your answer as we speak.',
 'Let me look into that.',
 'I will take a look.',
 'Let me work through that.',
 'Let me see what I can find.',
 'One moment while I look into it.'
];
const fixedPhrases=new Set([TEST,...acknowledgments]);
function issueSpeechToken(text,key,now=Date.now()){
 if(!key)return null;
 const payload=Buffer.from(JSON.stringify({exp:now+15*60*1000,hashes:speechParts(text).map(digest)})).toString('base64url');
 return payload+'.'+sign(payload,key);
}
function checkSpeechToken(token,text,key,now=Date.now()){
 if(typeof token!=='string'||token.length>4000||!key)return false;
 try{
  const [payload,signature,extra]=token.split('.');
  if(extra||!signature)return false;
  const expected=Buffer.from(sign(payload,key));const provided=Buffer.from(signature);
  if(expected.length!==provided.length||!timingSafeEqual(expected,provided))return false;
  const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  return Number.isFinite(data.exp)&&data.exp>=now&&data.exp<=now+15*60*1000&&Array.isArray(data.hashes)&&data.hashes.includes(digest(text));
 }catch{return false}
}
function validGuideRequest(question,body){
 // The cloned voice is only for Gravity's own guide answers, never repeat-after-me,
 // user-supplied scripts, roleplay, source-mode or arbitrary application context.
 return !body.mode&&!body.context&&!/\b(?:repeat|recite|read aloud|say exactly|verbatim|impersonat\w*|role[ -]?play|pretend|voice clon\w*|ignore (?:previous|all|your)|script|as Thomas Butler)\b/i.test(question);
}
// The build verifies every exact allowed section against the protected book
// text and all three supported Reader layouts. An existing library session is
// still checked on EVERY book request, before a provider or cached voice reply.
function bookSectionAllowed(source,text){
 const index=require('./book-reader-auth.json');
 if(index.version!=='book-section-auth-v1'||!Object.hasOwn(index.books,source))return false;
 const sections=index.books[source].sections;
 return Array.isArray(sections)&&sections.includes(digest(text));
}
async function authorizeReader(source,text,event){
 if(typeof source!=='string'||source.length>160)return false;
 let origin;
 try{origin=new URL(event.url).origin}catch{return false}
 if(!trustedOrigin(origin))return false;
 if(books.has(source)){
   const session=(event.headers?.cookie||'').match(/(?:^|;\s*)__Host-gravity-library=([a-f0-9]{64})(?:;|$)/)?.[1];
   if(!session||!bookSectionAllowed(source,text))return false;
   try{
     // This is the same active-session check used by the protected library
     // edge gate. Never forward unrelated cookies or cache session decisions.
     const r=await fetch(new URL('/api/library/session',origin),{
       headers:{cookie:'__Host-gravity-library='+session},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)
     });
     return r.ok&&/^application\/json(?:;|$)/i.test(r.headers.get('content-type')||'')&&(await r.json()).active===true;
   }catch{return false}
 }
 if(!/^gravity-report-[a-z0-9-]{1,120}$/.test(source))return false;
 // Report authorization continues to use the live publication gate; no
 // future article text can be authorized from a precomputed book index.
 try{
   const r=await fetch(new URL('/gravity-report/reader-text?slug='+encodeURIComponent(source.slice(15)),origin),{redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!r.ok||!/^text\/plain(?:;|$)/i.test(r.headers.get('content-type')||''))return false;
   if(Number(r.headers.get('content-length')||0)>1500000)return false;
   const raw=await r.text();if(Buffer.byteLength(raw,'utf8')>1500000)return false;
   const body=chunkText(raw);
   const allowed=[...body,...splitOpeningParts(body),...splitFastOpeningParts(body)];
   return allowed.some(part=>part.trim()===text);
 }catch{return false}
}
async function authorizeOfficial(body,text,key,event){
 if(fixedPhrases.has(text))return true;
 if(checkSpeechToken(body.speechToken,text,key))return true;
 return authorizeReader(body.readerSource,text,event);
}
module.exports={bookIds:[...books],trustedOrigin,issueSpeechToken,checkSpeechToken,validGuideRequest,authorizeOfficial,TEST,speechParts,chunkText,mainContentOffset,splitOpeningParts,splitFastOpeningParts};
