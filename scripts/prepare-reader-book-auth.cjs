'use strict';
// Publisher tool: regenerate the PRIVATE, exact-section authorization index
// whenever a Reader book or deterministic text layout changes. No audio or
// provider calls; no book text or hashes are put in public site assets.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const auth=require('../functions/gravity-tts/voice-auth.cjs');
const root=path.resolve(__dirname,'..');
const digest=value=>createHash('sha256').update(value).digest('hex');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'site/assets/reader/catalog.json'),'utf8'));
const out=path.join(root,'functions/gravity-tts/book-reader-auth.json');
const expected=auth.bookIds.slice().sort();
const ids=catalog.books.map(a=>a.id).sort();
if(JSON.stringify(expected)!==JSON.stringify(ids))throw Error('Book Reader authorization coverage differs from the catalog');
const index={version:'book-section-auth-v1',books:{}};
let count=0,totalBytes=0;
for(const book of catalog.books){
 if(book.text!=='/assets/reader/'+book.id+'.txt')throw Error('Unexpected book source: '+book.id);
 const raw=fs.readFileSync(path.join(root,'site',book.text.slice(1)),'utf8');
 const offset=auth.mainContentOffset(raw);
 const front=offset>0?auth.chunkText(raw.slice(0,offset)):[];
 const body=auth.chunkText(offset>0?raw.slice(offset):raw);
 if(!body.length)throw Error('No book narration: '+book.id);
 const sections=[...front,...body,...auth.splitOpeningParts(front),...auth.splitOpeningParts(body),...auth.splitFastOpeningParts(front),...auth.splitFastOpeningParts(body)];
 const hashes=[...new Set(sections.map(s=>digest(s.trim())))].sort();
 index.books[book.id]={sourceHash:digest(raw),sections:hashes};
 count+=hashes.length;totalBytes+=Buffer.byteLength(raw);
}
const json=JSON.stringify(index,null,2)+'\n';
if(process.argv.includes('--write'))fs.writeFileSync(out,json);
else if(!fs.existsSync(out)||fs.readFileSync(out,'utf8')!==json)throw Error('Reader book authorization index is stale. Run node scripts/prepare-reader-book-auth.cjs --write, then regenerate the source manifest.');
console.log(JSON.stringify({verifiedBooks:ids.length,verifiedUniqueSections:count,bookTextBytes:totalBytes,indexBytes:Buffer.byteLength(json),networkRequests:0}));
