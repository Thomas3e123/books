'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const host='https://gravityleadershipsystem.com';
const req=body=>new Request(host+'/.netlify/functions/gravity-tts',{method:'POST',headers:{origin:host,'content-type':'application/json'},body:JSON.stringify(body)});
const prefix=new Uint8Array([0x49,0x44,0x33,0x03,0,0xff,0,0x80]),tail=new Uint8Array([0xff,0xe3,0x10,0x18]);
for(const voice of ['gravity','cedar','marin']){
 test(voice+' Reader can receive MP3 data before the provider has finished generating the complete part',async()=>{
  const before=global.fetch,heygen=process.env.HEYGEN_API_KEY,openai=process.env.OPENAI_API_KEY;
  process.env.HEYGEN_API_KEY='mock-key';process.env.OPENAI_API_KEY='mock-key';
  let calls=0,controller,finished=false;
  const text='Approved progressive narration for '+voice+'.';
  global.fetch=async(url)=>{
   if(String(url).startsWith(host))return new Response(text,{headers:{'content-type':'text/plain'}});
   calls++;
   return new Response(new ReadableStream({start(c){controller=c;c.enqueue(prefix);}}),{headers:{'content-type':'audio/mpeg'}});
  };
  try{
   const {default:run}=await import('../functions/gravity-tts/gravity-tts.mjs');
   if(voice==='gravity'){
    let denial=await run(req({voice,text:'Not approved text',readerSource:'gravity-report-stream-test',streamAudio:true}));
    assert.equal(denial.status,403);assert.equal(calls,0);
   }
   const res=await run(req({voice,text,readerSource:'gravity-report-stream-test',streamAudio:true}));
   assert.equal(res.status,200);assert.equal(res.headers.get('x-gravity-stream'),'mp3');
   const reader=res.body.getReader();
   const first=await reader.read();assert.deepEqual(Array.from(first.value),Array.from(prefix));
   assert.equal(finished,false);
   controller.enqueue(tail);controller.close();finished=true;
   const second=await reader.read();assert.deepEqual(Array.from(second.value),Array.from(tail));
   assert.equal((await reader.read()).done,true);assert.equal(calls,1);
  }finally{global.fetch=before;if(heygen===undefined)delete process.env.HEYGEN_API_KEY;else process.env.HEYGEN_API_KEY=heygen;if(openai===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=openai;}
 });
}
