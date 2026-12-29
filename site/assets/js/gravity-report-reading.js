/* Gravity Report: practical reading controls and an accessible article catalog.
   No tracking, no external libraries, and no future-article links before release. */
(function(){
'use strict';
function $(s,root){return (root||document).querySelector(s)}
function all(s,root){return Array.from((root||document).querySelectorAll(s))}
function node(tag,cls,txt){var el=document.createElement(tag);if(cls)el.className=cls;if(txt!=null)el.textContent=txt;return el}
function socialPost(title,summary,url){
 var plain=String(summary||'').replace(/\s+/g,' ').trim();
 if(plain.length>360){plain=plain.slice(0,356);plain=plain.slice(0,Math.max(240,plain.lastIndexOf(' ')))+'…'}
 var opening=/keep good restaurant employees/i.test(title)?'Good employees do not always tell you why they are leaving. Are we asking the right questions?':/food cost so high/i.test(title)?'The food cost number is a warning light—not the explanation.':/managers keep making excuses/i.test(title)?'The same excuse. The same problem. What is really happening underneath?':/managers to follow through/i.test(title)?'When the task was assigned but nothing changed, what did management miss?':/food waste/i.test(title)?'Why does the same food keep ending up in the trash?':title;
 return opening+'\n\n'+(opening===title?'':title+'\n\n')+plain+'\n\nRead the full article on Gravity:\n'+url+'\n\nThe Gravity Report · By Thomas Butler · Published by Thomas Monroe Books';
}
function fullArticleText(title,url){
 var body=$('.report-content .report-body');if(!body)return '';
 var date=$('.report-byline time');
 var parts=[title,'By Thomas Butler · Published and edited by Thomas Monroe Books'+(date?' · '+date.textContent:''),''];
 all('h2,p,li,blockquote',body).forEach(function(el){var t=el.textContent.trim();if(t)parts.push(t,'')});
 parts.push('Original article: '+url,'The Gravity Report | gravityleadershipsystem.com');
 return parts.join('\n').trim();
}
async function clipboardText(txt){
 if(navigator.clipboard&&navigator.clipboard.writeText){
  try{await navigator.clipboard.writeText(txt);return true}catch(_){}
 }
 var t=document.createElement('textarea');
 t.value=txt;t.setAttribute('readonly','');t.style.position='fixed';t.style.top='-3000px';t.style.left='-3000px';
 document.body.appendChild(t);t.focus();t.select();
 var ok=false;try{ok=document.execCommand('copy')}catch(_){}
 t.remove();return ok;
}
function shareActions(){
 if(typeof navigator.share==='function')all('[data-report-share="native"]').forEach(function(el){el.hidden=false});
 document.addEventListener('click',async function(event){
  var btn=event.target.closest('[data-report-share]');if(!btn)return;
  var root=btn.closest('[data-report-url]');if(!root)return;
  var kind=btn.getAttribute('data-report-share');
  var title=root.getAttribute('data-report-title')||'The Gravity Report';
  var summary=root.getAttribute('data-report-summary')||'';
  var url=root.getAttribute('data-report-url')||location.href;
  var status=$('.report-share-status',root);
  function say(message){if(status)status.textContent=message}
  if(kind==='native'){
   if(typeof navigator.share!=='function')return;
   try{await navigator.share({title:title,text:summary,url:url});say('Share sheet opened.')}catch(e){if(e.name!=='AbortError')say('Sharing unavailable. Use Copy link or Copy social post instead.')}
   return;
  }
  var value=kind==='post'?socialPost(title,summary,url):kind==='full'?fullArticleText(title,url):kind==='link'?url:'';
  if(!value)return;
  var original=btn.textContent;btn.disabled=true;
  try{
   if(await clipboardText(value)){
    say(kind==='post'?'Social post copied. Paste into Facebook, Instagram, Threads, LinkedIn, X or another platform and edit as you like.':kind==='full'?'Article text copied with attribution and the original Gravity link.':'Gravity article link copied.');
    btn.textContent='Copied ✓';
    setTimeout(function(){btn.textContent=original},1900);
   }else{
    window.prompt('Select and copy this text:',value);
    say('Automatic copying is unavailable. Select and copy the text in the dialog.');
   }
  }finally{btn.disabled=false}
 });
}
function article(){
 var body=$('.report-content .report-body'),content=$('.report-content');if(!body||!content)return;
 var controls=$('.report-reader-controls'),size=19,base=window.matchMedia('(max-width:600px)').matches?18:19;
 try{var saved=Number(localStorage.getItem('gravityReportTextSize'));if(Number.isFinite(saved)&&saved>=16&&saved<=26)size=saved;else size=base}catch(_){size=base}
 function apply(){content.style.setProperty('--gr-text-size',size+'px');if(controls){var label=$('.report-size-status',controls);if(label)label.textContent='Text '+size+'px'}}
 apply();
 // Reader presentation choices are local to this browser, never tracked.
 var theme=$('#report-reading-theme'),font=$('#report-reading-font');
 function preference(key,allowed,fallback){
  try{var val=localStorage.getItem(key);return allowed.includes(val)?val:fallback}catch(_){return fallback}
 }
 if(theme){
  theme.value=preference('gravityReportReadingTheme',['paper','sepia','contrast'],'paper');
  function setTheme(){
   content.setAttribute('data-reading-theme',theme.value);
   try{localStorage.setItem('gravityReportReadingTheme',theme.value)}catch(_){}
  }
  theme.addEventListener('change',setTheme);setTheme();
 }
 if(font){
  font.value=preference('gravityReportReadingFont',['serif','sans'],'serif');
  function setFont(){
   content.setAttribute('data-reading-font',font.value);
   try{localStorage.setItem('gravityReportReadingFont',font.value)}catch(_){}
  }
  font.addEventListener('change',setFont);setFont();
 }
 if(controls){
  var buttons=all('button[data-report-font]',controls);
  buttons.forEach(function(btn){btn.addEventListener('click',function(){
   var mode=btn.getAttribute('data-report-font');
   size=mode==='reset'?base:Math.max(16,Math.min(26,size+(mode==='increase'?2:-2)));
   apply();try{localStorage.setItem('gravityReportTextSize',String(size))}catch(_){}
  })});
  var print=$('.report-print',controls);if(print)print.addEventListener('click',function(){window.print()});
 }
 var headings=all('h2',body),toc=$('.report-toc'),tocList=$('ol',toc);
 if(toc&&tocList&&headings.length){
  headings.forEach(function(h,i){
   var id='report-section-'+(i+1);
   h.id=id;
   var li=node('li'),a=node('a',null,h.textContent);
   a.href='#'+id;li.appendChild(a);tocList.appendChild(li);
  });
 }else if(toc){toc.hidden=true}
 var progress=$('.report-reading-progress');
 if(progress){
  var scheduled=false;
  function update(){scheduled=false;var top=body.getBoundingClientRect().top+window.scrollY;var length=Math.max(1,body.scrollHeight-window.innerHeight*.55);var val=Math.max(0,Math.min(100,((window.scrollY-top)/length)*100));progress.style.width=val+'%';}
  function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(update)}}
  window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);queue();
 }
}
function catalog(){
 var host=$('[data-report-cards]');if(!host)return;
 var cards=all('.report-card[data-report-issue]',host),searchText=new Map();
 var cardsByIssue=new Map(cards.map(function(card){return [Number(card.getAttribute('data-report-issue')),card]}));
 var availability=$('#report-availability'),input=$('#report-search'),categoryFilter=$('#report-category-filter'),count=$('#report-search-count');
 var liveHeading=$('.report-available-heading'),future=$('.report-upcoming-group'),futureList=$('[data-report-upcoming]');
 var futureSummary=$('.report-upcoming-count'),empty=$('.report-search-empty');
 var alphaList=$('[data-report-article-index]'),alphaStatus=$('#report-alpha-index-status'),alphaSort=$('#report-alpha-index-sort'),alphaArticles=[];
 if(!future||!futureList)return;
 function addLink(card,a){
 var action=$('[data-report-action]',card);if(!action)return;action.textContent='';
 var href='/gravity-report/'+encodeURIComponent(a.slug),url='https://gravityleadershipsystem.com'+href;
 action.setAttribute('data-report-url',url);
 action.setAttribute('data-report-title',a.title);
 action.setAttribute('data-report-summary',a.summary||'');
 var link=node('a',null,'Read full article →');link.href=href;action.appendChild(link);
 // A separate PDF action beside the story, not embedded in the article.
 var sheet=a.field_sheet_url;
 if(sheet){
  var field=node('a','report-card-field-sheet','↓ Field Sheet PDF');
  field.href=sheet;
  field.setAttribute('data-no-registration-gate','');
  field.download='Gravity-Field-Sheet-'+String(a.issue).padStart(2,'0')+'.pdf';
  field.type='application/pdf';
  field.setAttribute('aria-label','Download matching Field Sheet for '+a.title+' (PDF)');
  action.appendChild(field);
 }
 var listen=node('a','report-listen-link','Listen to article');
 listen.href='/book-reader?article='+encodeURIComponent(a.slug);
 action.appendChild(listen);
 var tools=node('div','report-card-share');
 if(a.guest){
  var guestCopy=node('button',null,'Copy link');guestCopy.type='button';guestCopy.setAttribute('data-report-share','link');tools.appendChild(guestCopy);action.appendChild(tools);
  var guestStatus=node('span','report-share-status');guestStatus.setAttribute('role','status');guestStatus.setAttribute('aria-live','polite');action.appendChild(guestStatus);return;
 }
 var copy=node('button',null,'Copy social post');copy.type='button';copy.setAttribute('data-report-share','post');
 tools.appendChild(copy);
 function shareAnchor(label,target){
  var buttonLink=node('a',null,label);buttonLink.href=target;
  if(target.slice(0,7)!=='mailto:'){buttonLink.target='_blank';buttonLink.rel='noopener noreferrer'}
  buttonLink.setAttribute('aria-label','Share '+a.title+' on '+label.replace(' ↗','')+(buttonLink.target?' (opens new tab)':''));
  tools.appendChild(buttonLink);
 }
 shareAnchor('Facebook ↗','https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(url));
 shareAnchor('X ↗','https://x.com/intent/tweet?text='+encodeURIComponent(a.title+' — The Gravity Report')+'&url='+encodeURIComponent(url));
 shareAnchor('LinkedIn ↗','https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(url));
 var more=node('details','report-card-more'),sum=node('summary',null,'More');
 more.appendChild(sum);
 var links=node('div','report-card-more-links');
 function secondary(label,url){var a=node('a',null,label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label','Share on '+label+' (opens new tab)');links.appendChild(a)}
 secondary('WhatsApp','https://api.whatsapp.com/send?text='+encodeURIComponent(a.title+'\n'+url));
 secondary('Reddit','https://www.reddit.com/submit?url='+encodeURIComponent(url)+'&title='+encodeURIComponent(a.title));
 secondary('Bluesky','https://bsky.app/intent/compose?text='+encodeURIComponent(a.title+'\n'+url));
 var email=node('a',null,'Email');
 email.href='mailto:?subject='+encodeURIComponent(a.title+' | The Gravity Report')+'&body='+encodeURIComponent('Read this article from Gravity:\n'+url);
 links.appendChild(email);more.appendChild(links);tools.appendChild(more);
 action.appendChild(tools);
 var status=node('span','report-share-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');action.appendChild(status);
}
 function cardFor(a){
  var issue=Number(a.issue),card=cardsByIssue.get(issue);
  if(card)return card;
  card=node('article','report-card');card.id='report-'+issue;card.setAttribute('data-report-issue',String(issue));
  card.appendChild(node('div','report-meta'));
  card.appendChild(node('h3'));
  card.appendChild(node('p','report-upcoming')).setAttribute('data-report-state','');
  var action=node('div');action.setAttribute('data-report-action','');card.appendChild(action);
  cardsByIssue.set(issue,card);cards.push(card);host.appendChild(card);return card;
 }
 function formatDate(value){
  var date=new Date(String(value||'')+'T12:00:00Z');
  return Number.isNaN(date.valueOf())?String(value||''):new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'}).format(date);
 }
 function categoryLabel(value){
  return String(value||'').toLowerCase().replace(/\b[a-z]/g,function(c){return c.toUpperCase()}).replace(/\bSops\b/g,'SOPs');
 }
 function setCard(card,a){
  var meta=$('.report-meta',card),heading=$('h3',card),id=Number(a.issue);
  if(meta)meta.textContent=a.guest?'Guest Voices — by '+a.author:'Issue '+String(id).padStart(2,'0')+(a.category?' · '+a.category:'');
  if(heading)heading.textContent=a.title;
  card.setAttribute('data-report-category',a.category||'');
  searchText.set(card,String(a.search_text||''));
  var summary=$('.report-card-summary',card);
  if(a.released&&a.summary){if(!summary){summary=node('p','report-card-summary');var stateTarget=$('[data-report-state]',card);if(stateTarget)card.insertBefore(summary,stateTarget);else card.appendChild(summary)}summary.textContent=a.summary}
  else if(summary)summary.remove();
  var state=$('[data-report-state]',card);
  if(a.released){if(state)state.textContent='Published '+formatDate(a.release_date);addLink(card,a);host.appendChild(card)}
  else{if(state)state.textContent='Scheduled for '+formatDate(a.release_date);var action=$('[data-report-action]',card);if(action)action.textContent='';futureList.appendChild(card)}
 }
 function filter(){
  var q=(input&&input.value||'').trim().toLowerCase(),terms=q.split(/\s+/).filter(Boolean);
  var selected=categoryFilter&&categoryFilter.value||'',shown=0,hiddenFuture=0;
  cards.forEach(function(card){
   var searchable=(card.textContent+' '+(searchText.get(card)||'')).toLowerCase();
   var textMatch=terms.every(function(term){return searchable.includes(term)});
   var categoryMatch=!selected||card.getAttribute('data-report-category')===selected;
   var found=textMatch&&categoryMatch;card.hidden=!found;
   if(found){shown++;if(card.parentNode===futureList)hiddenFuture++}
  });
  var hasFilter=Boolean(q||selected);
  if(future){
   var hasUpcoming=cards.some(function(card){return card.parentNode===futureList});
   future.hidden=!hasUpcoming||(hasFilter&&hiddenFuture===0);
   if(hasFilter&&hiddenFuture>0)future.open=true;
  }
  if(empty){empty.hidden=shown!==0}
  if(count){
   var resultText=shown+' article'+(shown===1?'':'s');
   if(q)resultText+=' match your search';
   if(selected)resultText+=' in '+categoryLabel(selected);
   if(!q&&!selected)resultText+=' in the library';
   count.textContent=resultText+'.';
  }
 }
 function renderArticleIndex(schedule){
  if(!alphaList)return;
  if(schedule) {
   alphaArticles=schedule.filter(function(a){return a.released}).map(function(a){return {title:a.title,slug:a.slug,release_date:a.release_date,issue:Number(a.issue),guest:a.guest===true,author:a.author,category:a.category||''}});
   alphaArticles.push({title:'Gravity Has a New Home',slug:'gravity-has-a-new-home',release_date:'2026-10-27',issue:null,category:'Special update'});
   if(alphaSort)alphaSort.disabled=false;
  }
  var mode=alphaSort&&alphaSort.value||'title',published=alphaArticles.slice();
  function compareTitle(a,b){return a.title.localeCompare(b.title,'en',{sensitivity:'base'})}
  published.sort(function(a,b){
   if(mode==='date-newest'||mode==='date-oldest'){
    var dateOrder=a.release_date.localeCompare(b.release_date);
    if(mode==='date-newest')dateOrder=-dateOrder;
    return dateOrder||compareTitle(a,b);
   }
   if(mode==='topic')return (a.category||'Special update').localeCompare(b.category||'Special update','en',{sensitivity:'base'})||compareTitle(a,b);
   if(mode==='issue'){
    if(a.issue===null&&b.issue!==null)return 1;
    if(b.issue===null&&a.issue!==null)return -1;
    if(a.issue!==b.issue)return (a.issue||0)-(b.issue||0);
   }
   return compareTitle(a,b);
  });
  alphaList.replaceChildren();
  published.forEach(function(article){var item=node('li'),link=node('a',null,article.title);link.href='/gravity-report/'+encodeURIComponent(article.slug);item.appendChild(link);var detail='';if(mode==='date-newest'||mode==='date-oldest')detail='Published '+formatDate(article.release_date);else if(mode==='topic')detail=article.category||'Special update';else if(mode==='issue')detail=article.guest?'Guest Voices — by '+article.author:article.issue===null?'Special update':'Issue '+String(article.issue).padStart(2,'0');if(detail)item.appendChild(node('span','report-alpha-index-meta',' · '+detail));alphaList.appendChild(item)});
  var descriptions={title:'Published articles and special updates, sorted by title A–Z.', 'date-newest':'Published articles and special updates, sorted by publication date, newest first.', 'date-oldest':'Published articles and special updates, sorted by publication date, oldest first.', topic:'Published articles and special updates, sorted by topic and then title.', issue:'Published articles and special updates, sorted by issue number; the special update appears last.'};
  if(alphaStatus)alphaStatus.textContent=descriptions[mode]||descriptions.title;
 }
 if(alphaSort)alphaSort.addEventListener('change',function(){renderArticleIndex()});
 function group(schedule){
  var seen=new Set(),categories=new Set();
  schedule.slice().sort(function(a,b){
   if(a.released!==b.released)return a.released?-1:1;
   var order=String(a.release_date).localeCompare(String(b.release_date))||Number(a.issue)-Number(b.issue);
   return a.released?-order:order;
  }).forEach(function(a){
   if(!Number.isInteger(Number(a.issue))||!a.title||!a.slug||!a.release_date)throw Error('Issue catalog entry is incomplete');
   var id=Number(a.issue),card=cardFor(a);seen.add(id);if(a.category)categories.add(a.category);setCard(card,a);
  });
  cards.slice().forEach(function(card){var id=Number(card.getAttribute('data-report-issue'));if(!seen.has(id)){cardsByIssue.delete(id);searchText.delete(card);card.remove();cards=cards.filter(function(x){return x!==card})}});
  renderArticleIndex(schedule);
  if(categoryFilter){
   var current=categoryFilter.value;categoryFilter.replaceChildren(node('option',null,'All topics'));
   categoryFilter.options[0].value='';
   Array.from(categories).sort().forEach(function(category){var option=node('option',null,categoryLabel(category));option.value=category;categoryFilter.appendChild(option)});
   if(categories.has(current))categoryFilter.value=current;
  }
  var released=schedule.filter(function(a){return a.released}).length;
  var forthcoming=schedule.length-released;
  if(liveHeading)liveHeading.textContent='Read now · '+released+' published article'+(released===1?'':'s');
  if(futureSummary)futureSummary.textContent='Upcoming issues · '+forthcoming+' scheduled';
  future.hidden=forthcoming===0;
  if(availability)availability.textContent=released+' published article'+(released===1?'':'s')+' available. New issues open on their scheduled release dates.';
  filter();
 }
 // Render five prelinked articles without JS; fetch controls the actual publication gate.
 fetch('/gravity-report/articles.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw Error('Issue list unavailable');return r.json()}).then(function(d){
  if(!Array.isArray(d.articles)||!d.articles.length)throw Error('Issue list incomplete');
  group(d.articles);
 }).catch(function(){
  if(availability)availability.textContent='Current issue schedule could not be loaded. Published articles remain linked below; try again shortly.';
  if(liveHeading)liveHeading.textContent='Browse all issues';
  if(future)future.hidden=true;
  if(count)count.textContent='Search the available issue titles.';
  if(alphaStatus)alphaStatus.textContent=alphaList?.children.length?'Published articles sorted by title. Additional sorting is temporarily unavailable.':'The alphabetical list could not be loaded. Use the article cards below.';
  cards.forEach(function(c){c.hidden=false});
 });
 if(input)input.addEventListener('input',filter);
 if(categoryFilter)categoryFilter.addEventListener('change',filter);
}
function glossary(){
 var input=$('#report-glossary-search'),count=$('#report-glossary-count'),entries=all('[data-glossary-entry]');
 if(!input||!entries.length)return;
 function filter(){
  var q=(input.value||'').trim().toLowerCase(),shown=0;
  entries.forEach(function(entry){var found=entry.textContent.toLowerCase().includes(q);entry.hidden=!found;if(found)shown++});
  if(count)count.textContent=shown+' term'+(shown===1?'':'s')+(q?' match your search.':' in the reader glossary.');
 }
 input.addEventListener('input',filter);filter();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
function start(){shareActions();article();catalog();glossary()}
})();
