'use strict';
const {trustedOrigin,authorizeOfficial}=require('./voice-auth.cjs');
const {createHash}=require('node:crypto');
const allowedVoices=new Set(['gravity','cedar','marin']);
const officialVoiceId='9f51f54b2ce04aebb86ce1c10a8fc21e';
const officialModel='heygen-voice-1';
// Reuse approved Reader/small fixed-prompt audio within warm functions. The
// browser already caches by voice, speed and text. Do not share Guide answers.
const readerCache=new Map();let cachedBytes=0;
function remember(key,buf){
 if(!key||buf.length>2*1024*1024)return;
 if(readerCache.has(key))return;
 while(readerCache.size>=24||cachedBytes+buf.length>8*1024*1024){
  const first=readerCache.keys().next().value;if(!first)break;
  cachedBytes-=readerCache.get(first).length;readerCache.delete(first);
 }
 readerCache.set(key,buf);cachedBytes+=buf.length;
}
function mp3Result(buf,voice){return {statusCode:200,isBase64Encoded:true,headers:{'Content-Type':'audio/mpeg','Cache-Control':'private, max-age=86400','X-Gravity-Voice':voice},body:buf.toString('base64')};}

// Stream only authorized Reader requests. Keep the existing buffered route
// unchanged for Guide, exports and browsers without progressive MP3 support.
const MAX_AUDIO_BYTES=4*1024*1024;
function validMp3Prefix(buf){return buf.length>=3&&(buf.subarray(0,3).equals(Buffer.from('ID3'))||(buf[0]===0xff&&(buf[1]&0xe0)===0xe0));}
async function streamMp3(response,voice,cacheKey){
 if(!response.body)return json(502,{error:'Narration service returned no audio stream.'});
 const reader=response.body.getReader(),chunks=[];
 let total=0;
 function accept(value){
   total+=value.byteLength;
   if(total>MAX_AUDIO_BYTES)throw new Error('Narration stream exceeded its size limit');
   const buf=Buffer.from(value);chunks.push(buf);return buf;
 }
 // Verify the stream format before returning a successful response.
 try{
   while(total<3){
     const {done,value}=await reader.read();
     if(done||!value)break;
     accept(value);
   }
   if(!validMp3Prefix(Buffer.concat(chunks,total))){
     await reader.cancel().catch(()=>{});
     return json(502,{error:'Narration service returned invalid MP3 audio.'});
   }
 }catch(error){
   await reader.cancel().catch(()=>{});
   throw error;
 }
 let initial=0;
 const bodyStream=new ReadableStream({
   async pull(controller){
     try{
       if(initial<chunks.length){controller.enqueue(chunks[initial++]);return;}
       const {done,value}=await reader.read();
       if(done){if(cacheKey)remember(cacheKey,Buffer.concat(chunks,total));controller.close();return;}
       const buf=accept(value);initial++;controller.enqueue(buf);
     }catch(error){await reader.cancel().catch(()=>{});controller.error(error);}
   },
   cancel(reason){return reader.cancel(reason).catch(()=>{});}
 });
 return {statusCode:200,headers:{'Content-Type':'audio/mpeg','Cache-Control':'private, no-store','X-Gravity-Voice':voice,'X-Gravity-Stream':'mp3'},bodyStream};
}

function json(status,obj){return {statusCode:status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(obj)}}
async function handle(event){
  if((event.httpMethod||'GET')==='GET') return json(200,{ok:true,function:'gravity-tts',configured:Boolean(process.env.OPENAI_API_KEY||process.env.HEYGEN_API_KEY),officialConfigured:Boolean(process.env.HEYGEN_API_KEY),defaultVoice:'gravity',voices:['gravity','cedar','marin']});
  if(event.httpMethod!=='POST') return json(405,{error:'POST required'});
  const origin=(event.headers&&((event.headers.origin)||(event.headers.Origin)))||'';if(origin&&!trustedOrigin(origin))return json(403,{error:'Origin not allowed'});
  if(Buffer.byteLength(event.body||'','utf8')>16000)return json(413,{error:'Request too large'});
  let body;try{body=JSON.parse(event.body||'{}')}catch{return json(400,{error:'Invalid request'})}
  const text=String(body.text||'').trim();if(!text)return json(400,{error:'Text required'});if(text.length>3800)return json(413,{error:'Text exceeds the 3800-character limit'});
  if(body.voice!==undefined&&!allowedVoices.has(body.voice))return json(400,{error:'Unknown Gravity voice'});
  const streamRequested=body.streamAudio===true&&typeof body.readerSource==='string'&&!body.speechToken;
  const voice=body.voice||'gravity';const speed=Math.min(1.2,Math.max(.85,Number(body.speed)||.98));
  if(voice==='gravity'){
    const key=process.env.HEYGEN_API_KEY;if(!key)return json(503,{error:'Official Gravity voice is not configured. Cedar and Marin remain available.'});
    if(!origin||!trustedOrigin(origin))return json(403,{error:'The official voice is only available from Gravity.'});
    if(!await authorizeOfficial(body,text,key,event))return json(403,{error:'The official voice is reserved for verified Gravity Reader content and Guide answers.'});
    if(![.90,.98,1.08].includes(speed))return json(400,{error:'Choose Relaxed, Natural, or Faster narration.'});
    // Preserve the approved performance: Natural maps to the approved 0.95.
    const cloneSpeed=Number((speed-.03).toFixed(2));
    const cacheKey=body.speechToken?null:createHash('sha256').update(officialModel+'|'+cloneSpeed+'|0.8|'+text).digest('hex');
    if(cacheKey&&readerCache.has(cacheKey))return mp3Result(readerCache.get(cacheKey),voice);
    const r=await fetch('https://api.heygen.com/v3/models/audio/tts/stream',{method:'POST',headers:{'X-Api-Key':key,'Content-Type':'application/json'},body:JSON.stringify({voice_id:officialVoiceId,model:officialModel,text,language:'en',speed:cloneSpeed,expressiveness_boost:.8,output_format:{encoding:'mp3',sample_rate_hertz:24000,bitrate_bps:64000}}),signal:AbortSignal.timeout(45000)});
    if(!r.ok){console.error('Official Gravity voice HTTP',r.status);return json(r.status===402?402:r.status===429?429:502,{error:r.status===402?'Gravity voice credits are depleted. Choose Cedar or Marin to keep listening.':'Official Gravity voice is temporarily unavailable. You may choose Cedar or Marin.'});}
    if(!/^(?:audio\/(?:mpeg|mp3)|application\/octet-stream)(?:;|$)/i.test(r.headers.get('content-type')||''))return json(502,{error:'Official voice returned an unexpected audio format.'});
    if(streamRequested)return await streamMp3(r,voice,cacheKey);
    const buf=Buffer.from(await r.arrayBuffer());if(buf.length<3||buf.length>4*1024*1024||!(buf.subarray(0,3).equals(Buffer.from('ID3'))||(buf[0]===0xff&&(buf[1]&0xe0)===0xe0)))return json(502,{error:'Official voice returned invalid MP3 audio.'});
    remember(cacheKey,buf);return mp3Result(buf,voice);
  }
  const key=process.env.OPENAI_API_KEY;if(!key)return json(503,{error:'Gravity neural voice is not configured.'});
  const r=await fetch('https://api.openai.com/v1/audio/speech',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model:'gpt-4o-mini-tts',voice,input:text,response_format:'mp3',speed,instructions:'Speak as the Gravity Guide: a warm, steady, natural adult male-presenting voice. Conversational, calm, clear, practical, unhurried, with natural pauses. Never sound like an announcer or synthetic navigation voice.'}),signal:AbortSignal.timeout(25000)});
  if(!r.ok){console.error('OpenAI TTS status',r.status);return json(r.status,{error:'Neural voice is temporarily unavailable.'});}
  if(streamRequested){
    if(!/^(?:audio\/(?:mpeg|mp3)|application\/octet-stream)(?:;|$)/i.test(r.headers.get('content-type')||''))return json(502,{error:'Neural voice returned an unexpected audio format.'});
    return await streamMp3(r,voice,null);
  }
  const buf=Buffer.from(await r.arrayBuffer());
  return {statusCode:200,isBase64Encoded:true,headers:{'Content-Type':'audio/mpeg','Cache-Control':'private, max-age=86400','X-Gravity-Voice':voice},body:buf.toString('base64')};
};

exports.handler=async event=>{try{return await handle(event)}catch(error){console.error("Gravity TTS request failed",error.name);return json(502,{error:"Neural voice is temporarily unavailable."})}};
