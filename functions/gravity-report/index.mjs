import sheets from './field-sheets.json' with {type:'json'};
import manifest from '../../source-manifest.json' with {type:'json'};
import data from './articles.json' with {type:'json'};
import volume11 from './issues-11-15.json' with {type:'json'};
import volume16 from './issues-16-20.json' with {type:'json'};
import volume21 from './issues-21-25.json' with {type:'json'};
import volume26 from './issues-26-30.json' with {type:'json'};
import bonus31 from './issues-31-36.json' with {type:'json'};
import guestVoices from './guest-voices.json' with {type:'json'};
import upcoming38 from './issues-38-49.json' with {type:'json'};
// This function is copied from the original TMB publication; keep publisher credit,
// but point article canonicals, RSS GUIDs and article sitemap at Gravity's permanent domain.
const SITE='https://gravityleadershipsystem.com';
// Use the same content digest as the static Gravity pages for year-cached assets.
const assetUrls = new Map(manifest.files
 .filter(file => /^site\/assets\/(js|css)\//.test(file.path))
 .map(file => {
  const path = file.path.slice(4);
  return [path, path + '?v=' + file.sha256.slice(0, 16)];
 }));
function assetUrl(path) {
 const url = assetUrls.get(path);
 if (!url) throw Error('Missing Gravity Report asset in source manifest: ' + path);
 return url;
}
// Field Sheets are separate downloadable PDF companions.
const FIELD_SHEET_BY_SLUG=Object.freeze({
'why-do-my-restaurant-managers-keep-making-excuses':'/assets/downloads/gravity-field-sheet-01-manager-excuses.pdf',
'why-is-my-restaurant-food-cost-so-high':'/assets/downloads/gravity-field-sheet-02-food-cost.pdf',
'how-do-i-get-restaurant-managers-to-follow-through':'/assets/downloads/gravity-field-sheet-03-manager-follow-through.pdf',
'how-do-i-stop-restaurant-food-waste':'/assets/downloads/gravity-field-sheet-04-food-waste.pdf',
'why-cant-i-keep-good-restaurant-employees':'/assets/downloads/gravity-field-sheet-05-employee-retention.pdf'
});
function fieldSheetUrl(a) {
 return FIELD_SHEET_BY_SLUG[a.slug] || '/gravity-report/' + a.slug + '?download=field-sheet';
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slugify=t=>t.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function extraReleaseDate(issue){
 const i=issue-11;
 const d=new Date(Date.UTC(2026,10,13+Math.floor(i/2)*7+(i%2)*4));
 return d.toISOString().slice(0,10);
}
function fromEditorialDraft(d){
 if(!Number.isInteger(d.issue)||d.issue<11||d.sections?.length!==5)throw Error('Invalid issue in Gravity Report editorial collection');
 const article_html='<p>'+esc(d.lead)+'</p>'+d.sections.map(([title,paragraphs])=>'<h2>'+esc(title)+'</h2>'+paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')).join('');
 return {issue:d.issue,title:d.title,slug:slugify(d.title),category:d.category,release_date:extraReleaseDate(d.issue),release_time:'09:00',summary:d.lead,article_html};
}
function fromBonusDraft(d){
 if(!Number.isInteger(d.issue)||d.issue<31||d.sections?.length!==5||!/^\d{4}-\d{2}-\d{2}$/.test(d.release_date)||!/^\d{2}:\d{2}$/.test(d.release_time))throw Error('Invalid bonus issue in Gravity Report editorial collection');
 const article_html='<p>'+esc(d.lead)+'</p>'+d.sections.map(([title,paragraphs])=>'<h2>'+esc(title)+'</h2>'+paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')).join('');
 return {issue:d.issue,title:d.title,slug:slugify(d.title),category:d.category,release_date:d.release_date,release_time:d.release_time,summary:d.lead,article_html,illustrative_scenario:d.illustrative_scenario===true};
}
const ALL_ARTICLES=[...data.articles,...[...volume11,...volume16,...volume21,...volume26].map(fromEditorialDraft),...bonus31.map(fromBonusDraft),...guestVoices,...upcoming38.map(fromBonusDraft)];
if(ALL_ARTICLES.length<30 || new Set(ALL_ARTICLES.map(a=>a.slug)).size!==ALL_ARTICLES.length ||
 ALL_ARTICLES.some((a,i)=>a.issue!==i+1))throw Error('Gravity Report publication inventory invalid');
function articleSearchText(a){
 const body=String(a.article_html||'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ')
  .replace(/<\/(?:p|h[1-6]|li|blockquote|div|section|br)>/gi,' ')
  .replace(/<[^>]+>/g,' ')
  .replace(/&(#x[\da-f]+|#\d+|amp|quot|lt|gt|nbsp|apos);/gi,(_,entity)=>{
   const named={amp:'&',quot:'"',lt:'<',gt:'>',nbsp:' ',apos:"'"};
   if(entity[0]!=='#')return named[entity.toLowerCase()]||' ';
   const n=entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10);
   try{return Number.isInteger(n)&&n>=0&&n<=0x10ffff?String.fromCodePoint(n):' '}catch(_){return ' '}
  }).replace(/\s+/g,' ').trim();
 return [a.title,a.category,a.author,a.subtitle,a.summary,body].filter(Boolean).join(' ');
}

// Standalone transition announcement. This is not a numbered issue and
// must never shift the current Tuesday/Friday release plan.
const SPECIAL_MOVE={
  special:true,issue:null,slug:'gravity-has-a-new-home',
  title:'Gravity Has a New Home',
  category:'GRAVITY NEWS',
  release_date:'2026-10-27',release_time:'00:00',
  summary:'The Gravity Restaurant Leadership System now has its own website while Thomas Monroe Books remains its publishing home.',
  article_html:[
    '<p>The Gravity Restaurant Leadership System has moved to its own dedicated website: <a href="https://gravityleadershipsystem.com/">gravityleadershipsystem.com</a>.</p>',
    '<p>Previously available through Thomas Monroe Books, Gravity now has a home specifically for restaurant leadership resources, operating systems, downloadable workbooks, training programs, and management tools.</p>',
    '<h2>What changes—and what stays the same</h2>',
    '<p>The address is new, but the purpose is not. Gravity helps owners and managers understand what is happening in their restaurants, select practical controls, address real problems, and measure whether improvements hold. You can begin with one problem instead of installing every system at once.</p>',
    '<p>Thomas Monroe Books continues as the publishing home for the books and workbooks behind Gravity. It has not been renamed. Existing book and publisher credits remain.</p>',
    '<h2>Free access to The Gravity Report</h2>',
    '<p>The Gravity Report and its weekly digest will always be free. Registration is required for most separate resource downloads.</p>',
    '<p><strong>Visit the new home:</strong> <a href="https://gravityleadershipsystem.com/">The Gravity Restaurant Leadership System</a>. For practical operating questions, continue reading <a href="/gravity-report">The Gravity Report</a>; its twice-weekly educational series continues on the existing schedule.</p>'
  ].join('')
};
function stamp(){
 const z=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
 const g=k=>z.find(x=>x.type===k).value;
 return g('year')+'-'+g('month')+'-'+g('day')+'T'+g('hour')+':'+g('minute');
}
function released(a,t){return t>=a.release_date+'T'+a.release_time;}
// Keep recommendations editorially chosen. A recommendation only renders after
// both stories have been released, so adding a future issue here cannot expose it.
const RELATED_ISSUES_BY_ISSUE=Object.freeze({
 1:[3,9],2:[4,11],3:[1,9],4:[2,12],5:[8,10],6:[8,12],7:[10,11],8:[6,10],
 9:[3,8],10:[7,11],11:[7,10],12:[2,4],13:[5,9],14:[3,7],15:[1,3],
 16:[4,30],17:[1,5],18:[7,10],19:[1,3],20:[2,4],21:[10,11],22:[6,8],
 23:[3,9],24:[3,9],25:[3,9],26:[6,8],27:[7,10],28:[7,10],29:[3,20],30:[2,4],
 31:[32,34],32:[35,36],33:[31,35],34:[31,33],35:[32,33],36:[33,34]
});
function relatedStories(a,published){
 const issue=Number(a.issue);if(!Number.isInteger(issue))return '';
 const byIssue=new Map(published.map(x=>[Number(x.issue),x]));
 const matches=(RELATED_ISSUES_BY_ISSUE[issue]||[]).map(n=>byIssue.get(n)).filter(Boolean);
 if(!matches.length)return '';
 return `<section class="report-related" aria-labelledby="report-related-title"><h2 id="report-related-title">Keep reading related stories</h2><p>These published articles explore connected restaurant questions.</p><div class="report-related-grid">${matches.map(x=>`<article class="report-related-card"><span>Issue ${String(x.issue).padStart(2,'0')} · ${esc(x.category)}</span><h3><a href="/gravity-report/${esc(x.slug)}">${esc(x.title)}</a></h3><p>${esc(x.summary)}</p></article>`).join('')}</div></section>`;
}
function shareControls(a,position){
 const link=SITE+'/gravity-report/'+a.slug;
 if(a.guest)return `<section class="report-share" data-report-title="${esc(a.title)}" data-report-url="${esc(link)}" aria-label="Share this article"><h2>Share this article</h2><div class="report-share-buttons"><button type="button" data-report-share="link">Copy link</button></div><p class="report-share-status" role="status" aria-live="polite"></p></section>`;
 const encodedLink=encodeURIComponent(link),encodedTitle=encodeURIComponent(a.title);
 const shortText=encodeURIComponent(a.title+' — The Gravity Report by Thomas Butler');
 const message=encodeURIComponent(a.title+'\n\nRead the article on Gravity:\n'+link);
 const emailSubject=encodeURIComponent(a.title+' | The Gravity Report');
 const emailBody=encodeURIComponent('I thought you might find this article useful:\n\n'+a.title+'\n\n'+link+'\n\nThe Gravity Report · By Thomas Butler');
 return `<section class="report-share" data-report-title="${esc(a.title)}" data-report-summary="${esc(a.summary)}" data-report-url="${esc(link)}" aria-label="Share this article">
 <h2>Share this article</h2>
 <p>Copy a ready-to-paste post for Facebook, Instagram, Threads, LinkedIn or anywhere you write, or share the article link directly. Every copy includes the original Gravity article address.</p>
 <div class="report-share-buttons">
 <button type="button" data-report-share="post">Copy social post</button>
 <button type="button" data-report-share="full">Copy article text</button>
 <button type="button" data-report-share="link">Copy link</button>
 <a href="https://www.facebook.com/sharer/sharer.php?u=${encodedLink}" target="_blank" rel="noopener noreferrer" aria-label="Share article link on Facebook (opens a new tab)">Facebook ↗</a>
 <a href="https://x.com/intent/tweet?text=${shortText}&amp;url=${encodedLink}" target="_blank" rel="noopener noreferrer" aria-label="Share article link on X (opens a new tab)">X ↗</a>
 <a href="https://www.linkedin.com/sharing/share-offsite/?url=${encodedLink}" target="_blank" rel="noopener noreferrer" aria-label="Share article link on LinkedIn (opens a new tab)">LinkedIn ↗</a>
 <details class="report-share-more"><summary>More ways to share</summary><div class="report-share-more-links">
 <a href="https://api.whatsapp.com/send?text=${message}" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>
 <a href="mailto:?subject=${emailSubject}&amp;body=${emailBody}">Email ↗</a>
 <a href="https://www.reddit.com/submit?url=${encodedLink}&amp;title=${encodedTitle}" target="_blank" rel="noopener noreferrer">Reddit ↗</a>
 <a href="https://bsky.app/intent/compose?text=${message}" target="_blank" rel="noopener noreferrer">Bluesky ↗</a>
 <button type="button" data-report-share="native" hidden>Share with an app…</button>
 </div></details>
 </div><p class="report-share-status" role="status" aria-live="polite"></p>
 </section>`;
}
// Narration output reuses the exact released article source and never exposes a scheduled issue early.
function narrationText(a){
 const html=(a.guest?a.article_html+'<hr>'+a.author_bio_html+a.disclosure_html:a.article_html)
  .replace(/<br\s*\/?\s*>/gi,'\n')
  .replace(/<\/(?:h[1-6]|p|li|blockquote)>/gi,'\n\n')
  .replace(/<[^>]*>/g,'')
  .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
  .replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))
  .replace(/&(?:amp|quot|lt|gt|nbsp);/g,k=>({'&amp;':'&','&quot;':'"','&lt;':'<','&gt;':'>','&nbsp;':' '}[k]))
  .replace(/\n{3,}/g,'\n\n')
  .trim();
 if(a.guest)return a.title+'\n\n'+a.subtitle+'\n\n'+a.byline+'. The Gravity Report. Published and edited by Thomas Monroe Books.\n\n'+html+'\n\nFor the original article and other issues, visit gravityleadershipsystem.com/gravity-report.';
 return a.title+'\n\n'+(a.illustrative_scenario?'Fictional, illustrative restaurant-business scenario. ':'')+'By Thomas Butler. The Gravity Report. Published and edited by Thomas Monroe Books.\n\n'+html+
  '\n\nFor the original article and other issues, visit gravityleadershipsystem.com/gravity-report.';
}
function articlePage(a){
 const url=SITE+'/gravity-report/'+a.slug,description=a.summary.slice(0,155);
 const publicationTime=stamp();
 const published=ALL_ARTICLES.filter(x=>released(x,publicationTime)).sort((a,b)=>a.release_date.localeCompare(b.release_date)||a.release_time.localeCompare(b.release_time)||a.issue-b.issue);
 const current=published.findIndex(x=>x.slug===a.slug);
 const previous=current>0?published[current-1]:null;
 const next=current>=0&&current<published.length-1?published[current+1]:null;
 const adjacent=[previous?'<a rel="prev" href="/gravity-report/'+esc(previous.slug)+'">← Previous issue</a>':'',next?'<a rel="next" href="/gravity-report/'+esc(next.slug)+'">Next issue →</a>':''].filter(Boolean).join('');
 const fieldSheetHref=fieldSheetUrl(a);
 const sheet=sheets[a.slug];
 const sheetText=sheet ? `<details><summary>Read the Field Sheet on this page</summary><h3>${esc(sheet.title)}</h3><ol>${sheet.steps.map(step=>'<li>'+esc(step)+'</li>').join('')}</ol><p><strong>What to watch for</strong> ${esc(sheet.watch)}</p><p><strong>How to tell if it helped</strong> ${esc(sheet.proof)}</p></details>` : '';
 const fieldSheetBox=fieldSheetHref?`<aside class="report-field-companion" aria-label="Companion Field Sheet"><strong>We took the notes. You put them to work.</strong><p>This article has a separate, one-page Gravity Field Sheet.</p><a href="${fieldSheetHref}" data-no-registration-gate download>Download the matching Field Sheet · PDF</a>${sheetText}</aside>`:'';
 const related=relatedStories(a,published);
 const schema=JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:a.title,description,datePublished:a.release_date,author:{'@type':'Person',name:a.author||'Thomas Butler'},publisher:{'@type':'Organization',name:'Thomas Monroe Books'},mainEntityOfPage:url}).replace(/</g,'\\u003c');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(a.title)} | The Gravity Report</title><meta name="description" content="${esc(description)}"><meta property="og:type" content="article"><meta property="og:title" content="${esc(a.title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:site_name" content="The Gravity Report"><meta property="og:image" content="${SITE}/assets/images/report-social-preview.jpg"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(a.title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${SITE}/assets/images/report-social-preview.jpg"><link rel="canonical" href="${url}"><link rel="icon" href="/assets/images/report-favicon-96.png" type="image/png"><link rel="stylesheet" href="${assetUrl('/assets/css/styles.css')}"><script type="application/ld+json">${schema}</script><style>
.report-wrap{max-width:835px;margin:auto;padding:42px 20px 90px}.report-wrap h1{font-size:clamp(2rem,4vw,3rem);line-height:1.16;color:#173340}.report-subtitle{font-size:1.18rem;line-height:1.5;color:#53616a}.report-guest-endnotes{margin-top:1.5rem}.report-body li{line-height:1.7;margin:.45em 0}.report-byline{color:#53616a}.report-content{background:#fffdf8;padding:clamp(20px,5vw,54px);border:1px solid #dacfbd;border-radius:14px}.report-content h2{margin:2em 0 .6em;color:#173340}.report-content p{font-size:1.08rem;line-height:1.8;margin:0 0 1.15em}.report-nav{display:flex;flex-wrap:wrap;gap:18px;padding-top:25px;border-top:1px solid #ddd}.report-eyebrow{color:#896424;text-transform:uppercase;font-weight:700;letter-spacing:.1em}.report-scenario-note{margin:8px 0 18px;padding:10px 13px;border-left:4px solid #896424;background:#f6f0e4;color:#39434a;font-size:.95rem}


.report-field-companion{margin:18px 0;padding:17px 20px;border:1px solid #c6dacb;border-left:5px solid #1e513f;border-radius:10px;background:#f0f7f1;color:#173340}.report-field-companion p{margin:6px 0 14px}.report-field-companion a{display:inline-block;padding:10px 14px;border-radius:7px;background:#1e513f;color:#fff;text-decoration:none;font-weight:700}.report-field-companion a:focus-visible{outline:3px solid #c68c27;outline-offset:3px}
</style><link rel="stylesheet" href="${assetUrl('/assets/css/gravity-report-reading.css')}"><link rel="stylesheet" href="${assetUrl('/assets/css/report-editorial.css')}"></head><body class="gravity-report-page"><a class="skip" href="#main">Skip to article</a><div class="report-reading-progress" aria-hidden="true"></div><header class="report-site-header" role="banner"><div class="report-topline"><div class="report-topline-left"><img src="/assets/images/report-compact-gr-icon.webp" alt="" width="42" height="42"><span>A Thomas Monroe Books publication</span></div><div class="report-topline-right"><a href="/gravity-report#report-search">Find a story</a><a href="/gravity-report#report-field-sheets">Field Sheets</a>${a.guest?'':'<a href="/">The Gravity System ↗</a>'}</div></div><div class="report-masthead"><a href="/gravity-report" aria-label="The Gravity Report home"><img src="/assets/images/report-approved-masthead.webp" alt="The Gravity Report — Interesting enough to read. Useful enough to share." width="1600" height="407"></a></div><nav class="report-section-nav" aria-label="The Gravity Report sections"><a href="/gravity-report#report-feature">Restaurant Stories</a><a href="/gravity-report#report-working-side">People</a><a href="/gravity-report#report-series">Operations</a><a href="/gravity-report#report-issues">Systems</a><a href="/gravity-report#report-field-sheets">Solutions</a><a href="/gravity-report#report-glossary">Glossary</a><a href="/start-here">Start Here</a></nav><p style="text-align:center">The Gravity Report will always be free. <a href="/gravity-report#subscribe">Get the free weekly digest</a></p></header><main id="main" class="report-wrap"><article class="report-article"><a class="report-return" href="/gravity-report">← All Gravity Report articles</a><p class="report-eyebrow">The Gravity Report · ${a.special?'Special announcement · October 27, 2026':a.guest?'Guest Voices':(a.illustrative_scenario?'Illustrative scenario · ':'')+'Issue '+String(a.issue).padStart(2,'0')+' · '+esc(a.category)}</p><h1>${esc(a.title)}</h1>${a.subtitle?'<p class="report-subtitle"><em>'+esc(a.subtitle)+'</em></p>':''}<p class="report-byline">${a.byline?esc(a.byline):'By Thomas Butler'} · <time datetime="${a.release_date}">${a.release_date}</time></p>${a.illustrative_scenario?'<p class="report-scenario-note">Fictional, illustrative scenario written to explore a practical restaurant-business lesson.</p>':''}${fieldSheetBox}${shareControls(a,'top')}<div class="report-reader-controls" role="group" aria-label="Reading options"><a class="report-listen" href="/book-reader?article=${encodeURIComponent(a.slug)}">Listen in Gravity Reader</a><label class="report-theme-label" for="report-reading-theme">Reading colors <select id="report-reading-theme"><option value="paper">Warm paper</option><option value="sepia">Sepia</option><option value="contrast">High contrast</option></select></label><label class="report-font-label" for="report-reading-font">Font <select id="report-reading-font"><option value="serif">Book serif</option><option value="sans">Clear sans-serif</option></select></label><span class="report-size-status" aria-live="polite">Text size</span><button type="button" data-report-font="decrease" aria-label="Make article text smaller">A−</button><button type="button" data-report-font="increase" aria-label="Make article text larger">A+</button><button type="button" data-report-font="reset" aria-label="Reset article text size">Reset</button><button type="button" class="report-print">Print</button></div><div class="report-content"><details class="report-toc"><summary>In this article · Jump to a section</summary><ol></ol></details><div class="report-body">${a.article_html}</div>${a.guest?'<div class="report-guest-endnotes"><hr>'+a.author_bio_html+a.disclosure_html+'</div>':''}${related}${shareControls(a,'bottom')}<nav class="report-nav" aria-label="Article navigation"><a href="/gravity-report">← All articles</a><a href="/gravity-report#subscribe">Email updates</a><a href="/gravity-report#report-glossary">Reader glossary</a>${a.guest?'':'<a href="/knowledge-center">Knowledge Center</a>'}${adjacent}</nav><p class="report-reader-footer">${a.guest?'Guest Voices · Published and edited by Thomas Monroe Books.':'The Gravity Report is written by Thomas Butler and published and edited by Thomas Monroe Books.'}</p></div></article></main><footer class="report-footer" role="contentinfo"><div class="report-footer-inner"><div><img class="report-footer-emblem" src="/assets/images/report-full-gold-emblem.webp" alt="The Gravity Report gold emblem" width="90" height="90" loading="lazy"><h2>The Gravity Report</h2><p>Interesting enough to read. Useful enough to share.</p><p>Restaurant stories, employee perspectives, operating knowledge and practical resources.</p><p>Published and edited by Thomas Monroe Books, within The Gravity System.</p></div><nav aria-label="Publication information"><a href="/gravity-report">Report Home</a><a href="/gravity-report#report-issues">All Articles</a><a href="/gravity-report#report-field-sheets">Field Sheets</a><a href="/gravity-report#report-glossary">Glossary</a><a href="/privacy">Privacy</a><a href="/gravity-code">The Gravity Code</a><a href="/gravity-report-editorial-code">Report Editorial Code</a><a href="/contact">Contact</a>${a.guest?'':'<a href="/">The Gravity System</a>'}</nav></div></footer><link rel="stylesheet" href="${assetUrl('/assets/css/gravity-cookie-choice.css')}"><script defer src="${assetUrl('/assets/js/gravity-cookie-choice.js')}"></script><script defer src="${assetUrl('/assets/js/site.js')}"></script><script defer src="${assetUrl('/assets/js/gravity-report-reading.js')}"></script></body></html>`;
}
function publicationUtc(a){
 const noon=new Date(a.release_date+'T12:00:00Z');
 const offsetName=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',timeZoneName:'shortOffset'}).formatToParts(noon).find(x=>x.type==='timeZoneName').value;
 const hours=Number(offsetName.replace('GMT',''));
 if(!Number.isFinite(hours))throw Error('Unable to resolve Central Time UTC offset');
 const [year,month,day]=a.release_date.split('-').map(Number);
 const [hour,minute]=a.release_time.split(':').map(Number);
 return new Date(Date.UTC(year,month-1,day,hour-hours,minute));
}
function rss(items){
 const byNewest=items.slice().sort((a,b)=>b.release_date.localeCompare(a.release_date)||b.release_time.localeCompare(a.release_time));
 return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>The Gravity Report</title><link>'+SITE+'/gravity-report</link><description>Restaurant leadership by Thomas Butler</description>'+byNewest.map(a=>'<item><title>'+esc(a.title)+'</title><link>'+SITE+'/gravity-report/'+a.slug+'</link><guid>'+SITE+'/gravity-report/'+a.slug+'</guid><description>'+esc(a.summary)+'</description><pubDate>'+publicationUtc(a).toUTCString()+'</pubDate></item>').join('')+'</channel></rss>';}
function sitemap(items){return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+SITE+'/gravity-report</loc></url>'+items.map(a=>'<url><loc>'+SITE+'/gravity-report/'+a.slug+'</loc><lastmod>'+a.release_date+'</lastmod></url>').join('')+'</urlset>';}
// The public catalog is the shared source for the Report and Ask Gravity.
// Scheduled article bodies, summaries and download URLs never enter this result.
function publicCatalogRow(a,t){
 const isReleased=released(a,t);
 return {issue:a.issue,title:a.title,slug:a.slug,release_date:a.release_date,category:a.category,guest:a.guest===true,author:a.author||'Thomas Butler',released:isReleased,field_sheet_url:isReleased?fieldSheetUrl(a):null,summary:isReleased?a.summary:null,search_text:isReleased?articleSearchText(a):null};
}
export function getReportCatalog(t=stamp()){
 return {as_of_central:t,articles:ALL_ARTICLES.map(a=>publicCatalogRow(a,t))};
}
export function getReportAnnouncement(t=stamp()){
 return released(SPECIAL_MOVE,t)?publicCatalogRow(SPECIAL_MOVE,t):null;
}
export default async function handler(req){
 if(!['GET','HEAD'].includes(req.method))return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
 const p=new URL(req.url).pathname.replace(/\/$/,'');const t=stamp(),ready=ALL_ARTICLES.filter(a=>released(a,t));
 const hostname=new URL(req.url).hostname;
 const common={'Cache-Control':'public, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff'};
 // Edge _headers rules do not apply to function responses. Suppress indexing
 // on staging, release review and the duplicate Netlify host explicitly.
 if(hostname.endsWith('.netlify.app'))common['X-Robots-Tag']='noindex, nofollow';
 if(p==='/gravity-report/reader-text'){
  const slug=new URL(req.url).searchParams.get('slug')||'';
  const a=[SPECIAL_MOVE,...ALL_ARTICLES].find(x=>x.slug===slug);
  if(!a||!released(a,t))return new Response('Article not yet published',{status:404,headers:{...common,'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex'}});
  return new Response(req.method==='HEAD'?null:narrationText(a),{headers:{...common,'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex, noarchive'}});
 }
 if(p==='/gravity-report/articles.json' && new URL(req.url).searchParams.get('view')==='links'){
  const published=ready.slice();
  if(released(SPECIAL_MOVE,t)) published.push(SPECIAL_MOVE);
  published.sort((a,b)=>a.title.localeCompare(b.title,'en',{sensitivity:'base'}));
  const links=published.map(a=>'<li><a href="/gravity-report/'+encodeURIComponent(a.slug)+'">'+esc(a.title)+'</a></li>');
  return new Response(req.method==='HEAD'?null:'<ol data-report-article-index>'+links.join('')+'</ol>',{headers:{...common,'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 }
 if(p==='/gravity-report/articles.json'){return new Response(JSON.stringify(getReportCatalog(t)),{headers:{...common,'Content-Type':'application/json; charset=utf-8'}});}
 if(p==='/gravity-report/feed.xml')return new Response(rss(released(SPECIAL_MOVE,t)?[SPECIAL_MOVE,...ready]:ready),{headers:{...common,'Content-Type':'application/rss+xml; charset=utf-8'}});
 if(p==='/gravity-report/sitemap.xml')return new Response(sitemap(released(SPECIAL_MOVE,t)?[SPECIAL_MOVE,...ready]:ready),{headers:{...common,'Content-Type':'application/xml; charset=utf-8'}});
 const a=p==='/gravity-report/'+SPECIAL_MOVE.slug?SPECIAL_MOVE:ALL_ARTICLES.find(x=>x.slug===p.split('/').at(-1));
 if(!a||!released(a,t))return new Response('<!doctype html><html><head><meta name="robots" content="noindex"></head><body><h1>Article not available yet</h1><a href="/gravity-report">The Gravity Report</a></body></html>',{status:404,headers:{...common,'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex'}});
 if(new URL(req.url).searchParams.get('download')==='field-sheet'){
  if(FIELD_SHEET_BY_SLUG[a.slug]) return Response.redirect(new URL(FIELD_SHEET_BY_SLUG[a.slug],req.url),302);
  const {renderFieldSheet}=await import('./field-sheet.mjs');
  const headers={...common,'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="gravity-field-sheet-'+a.slug+'.pdf"','X-Robots-Tag':'noindex'};
  return new Response(req.method==='HEAD'?null:renderFieldSheet(a,sheets[a.slug],SITE),{headers});
 }
 return new Response(req.method==='HEAD'?null:articlePage(a),{headers:{...common,'Content-Type':'text/html; charset=utf-8'}});
}
export const config={path:['/gravity-report/articles.json','/gravity-report/reader-text','/gravity-report/feed.xml','/gravity-report/sitemap.xml','/gravity-report/:slug']};
