#!/usr/bin/env python3
"""Update only the customer-facing references to the regenerated 400-prompt
book. Historical prompt indexes and downloads stay archived.
This runs in the same CI commit as the new PDF, Word, JSON and reader text.
"""
from pathlib import Path
import json
import re

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'site'
NEW='RESTAURANT_AI_PROMPTS_AND_SYSTEMS_WORKBOOK_400_PROMPTS_2026-12-03'
OLD='RESTAURANT_AI_PROMPTS_AND_SYSTEMS_WORKBOOK_350_PROMPTS_2026-11-03'
INDEX='restaurant-ai-prompts-400.json'
INDEX_OLD='restaurant-ai-prompts-350.json'
BOOKS=('books.html','toolkit.html','free-resources.html')
PAGES=('restaurant-ai-prompt-search.html','book-reader.html','start-here.html',
       'knowledge-center.html','intelligence-ai.html')+BOOKS
rows=json.loads((SITE/'assets/data'/INDEX).read_text(encoding='utf-8'))
assert len(rows)==400
reader=(SITE/'assets/reader/ai-prompts.txt').read_text(encoding='utf-8')
assert 'GRV-AI-400' in reader and 'PLAIN-LANGUAGE WORD DEFINITIONS' in reader
for suffix in ('pdf','docx'):
    f=SITE/'assets/free-resources/ai'/f'{NEW}.{suffix}'
    assert f.exists() and f.stat().st_size>45000, f'Missing/empty current book: {f}'

edited=[]
def write(path,before,after):
    if before==after:
        return
    path.write_text(after,encoding='utf-8')
    edited.append(str(path.relative_to(ROOT)))

for name in PAGES:
    f=SITE/name
    old=f.read_text(encoding='utf-8')
    s=old.replace(OLD,NEW).replace('RESTAURANT_AI_PROMPTS_AND_SYSTEMS_WORKBOOK_325_PROMPTS_2026-10-20',NEW)
    s=s.replace('Search 250 Prompts','Search 400 Prompts')
    s=s.replace('Search 350 Prompts','Search 400 Prompts')
    s=s.replace('250 practical prompts','400 practical prompts')
    s=s.replace('350 practical prompts','400 practical prompts')
    s=s.replace('215 practical prompts','400 practical prompts')
    s=s.replace('The current Restaurant AI Prompts &amp; Systems Workbook contains 350 prompts',
                'The current Restaurant AI Prompts &amp; Systems Workbook contains 400 prompts')
    s=s.replace('The Restaurant AI Prompts &amp; Systems Workbook currently contains 350 prompts',
                'The Restaurant AI Prompts &amp; Systems Workbook currently contains 400 prompts')
    s=s.replace('350 prompts connect the systems','400 prompts connect the systems')
    s=s.replace('Open the 350-prompt AI workbook','Open the 400-prompt AI workbook')
    s=s.replace('350-prompt','400-prompt').replace('350-Prompt','400-Prompt')
    s=s.replace('325 Prompts','400 Prompts').replace('350 Prompts','400 Prompts')
    s=s.replace('Search 325 Prompts','Search 400 Prompts')
    s=s.replace('250 Prompts (digital text)','400 Prompts (complete edition)')
    s=s.replace('325 Prompts (complete edition)','400 Prompts (complete edition)')
    s=s.replace('350 Prompts (complete edition)','400 Prompts (complete edition)')
    if name=='restaurant-ai-prompt-search.html':
        # Only this page can use broad count replacements; elsewhere statements
        # about the preserved 250-prompt baseline are historical and must stay.
        s=s.replace('250-prompt','400-prompt').replace('350-prompt','400-prompt')
        s=s.replace('350-Prompt','400-Prompt').replace('250-Prompt','400-Prompt')
        s=s.replace('250 Restaurant AI Prompts','400 Restaurant AI Prompts')
        s=s.replace('350 Restaurant AI Prompts','400 Restaurant AI Prompts')
        s=s.replace('250 Gravity restaurant AI prompts','400 Gravity restaurant AI prompts')
        s=s.replace('Search all 250','Search all 400').replace('Search all 350','Search all 400')
        s=s.replace('<strong>250</strong><span>controlled prompts','<strong>400</strong><span>controlled prompts')
        s=s.replace('<strong>350</strong><span>controlled prompts','<strong>400</strong><span>controlled prompts')
        s=s.replace('Loading the 250-prompt index','Loading the 400-prompt index')
        s=s.replace('Loading the 350-prompt index','Loading the 400-prompt index')
        s=s.replace('GRV-AI-250</strong>','GRV-AI-400</strong>').replace('GRV-AI-350</strong>','GRV-AI-400</strong>')
        s=re.sub(r'(ai-prompt-search\.js)(?:\?v=[^"\']*)?',r'\1?v=20261203-400',s)
    if name=='free-resources.html':
        s=s.replace('215 practical copy-and-paste prompts', '400 practical copy-and-paste prompts')
    if name=='knowledge-center.html':
        s=s.replace('The current Restaurant AI Prompts &amp; Systems Workbook contains 400 prompts covering restaurant management, cross-workspace workflows, and specialty/advanced operations.',
        'The current Restaurant AI Prompts &amp; Systems Workbook contains 400 prompts covering restaurant management, guided Gravity workflows, website discovery, Gravity Report media, pilot testing, and release verification.')
    if name=='intelligence-ai.html':
        s=s.replace('The updated digital edition provides 400 practical prompts for restaurant managers in editable Word and fixed PDF formats, including connected Gravity workflows and specialty operations.',
        'The updated digital edition provides 400 practical prompts for restaurant managers in editable Word and fixed PDF formats, including guided Gravity workflows, website discovery, Gravity Report media, pilot testing, and release verification.')
    # Book search page should explain the new topics rather than imply old content.
    if name in BOOKS:
        s=re.sub(r'The complete \d+-prompt digital edition preserves the first 250 and adds \d+ practical prompts for [^.]+\.',
        'The complete 400-prompt digital edition preserves the first 250 and adds 150 practical prompts for Work Study Lab, SOP Foundry, scheduling, inventory, customer testing, Windows releases, owner–GM governance, website discovery, Gravity Report media, and guided system workflows.',s)
        s=s.replace('The updated digital Gravity workbook includes 350 practical prompts organized for restaurant management, operations, problem solving, and connected Gravity workflows.',
        'The complete 400-prompt digital edition preserves the first 250 and adds 150 practical prompts for Work Study Lab, SOP Foundry, scheduling, inventory, customer testing, Windows releases, owner–GM governance, website discovery, Gravity Report media, and guided system workflows.')
    write(f,old,s)

# The shared Ask Gravity Guide is embedded in many pages, with a smaller
# standalone copy for pages that load it directly. Keep its live product count
# and search action current everywhere without touching archived workbooks.
guide_copy='The Restaurant AI Prompts & Systems Workbook currently contains 350 prompts.'
guide_paths=list(SITE.rglob('*.html'))+[SITE/'gravity-guide.js']
for f in guide_paths:
    old=f.read_text(encoding='utf-8')
    s=old.replace(guide_copy,'The Restaurant AI Prompts & Systems Workbook currently contains 400 prompts.')
    s=s.replace("'Search 350 Prompts'", "'Search 400 Prompts'")
    write(f,old,s)

# Add a dated release note without rewriting earlier release history.
f=SITE/'releases.html'
old=f.read_text(encoding='utf-8')
release_id='release-ai-prompts-2026-12-03'
if release_id not in old:
    marker='<main id="main">'
    release='''<section class="section" id="release-ai-prompts-2026-12-03"><div class="container"><div class="eyebrow">December 3, 2026 · AI workbook update</div><h2>Restaurant AI Prompts &amp; Systems Workbook expanded to 400 prompts</h2><p>The new edition preserves the original 250 prompts and adds 50 more based on Gravity work completed since the November 3 update. New prompts cover problem-led website discovery, Google Search performance, guided system workflows, Gravity Report article narration and video publishing, and pilot-room readiness.</p><p>A plain-language glossary defines the new website, search, release, and media terms. Matching Word, PDF, searchable index, and Gravity Reader text are updated together.</p><div class="hero-actions"><a class="btn btn-primary" download="" href="/assets/free-resources/ai/RESTAURANT_AI_PROMPTS_AND_SYSTEMS_WORKBOOK_400_PROMPTS_2026-12-03.docx">Download the Word workbook</a><a class="btn btn-outline" download="" href="/assets/free-resources/ai/RESTAURANT_AI_PROMPTS_AND_SYSTEMS_WORKBOOK_400_PROMPTS_2026-12-03.pdf">Download the PDF workbook</a><a class="btn btn-outline" href="/restaurant-ai-prompt-search">Search all 400 prompts</a></div></div></section>'''
    assert marker in old, 'Release page main marker missing'
    s=old.replace(marker,marker+release,1)
    write(f,old,s)

f=SITE/'assets/js/ai-prompt-search.js'
old=f.read_text(encoding='utf-8')
s=old.replace(INDEX_OLD,INDEX).replace('restaurant-ai-prompts-325.json',INDEX)
write(f,old,s)

f=SITE/'assets/reader/catalog.json'
old=f.read_text(encoding='utf-8')
book=json.loads(old)
for record in book['books']:
    if record.get('id')=='ai-prompts':
        record['title']='Restaurant AI Prompts & Systems Workbook — 400 Prompts'
        record['pdf']='/assets/free-resources/ai/'+NEW+'.pdf'
        record['characters']=len(reader)
        break
else:
    raise RuntimeError('AI Prompt entry not in book reader catalog')
s=json.dumps(book,ensure_ascii=False,indent=2)+'\n'
write(f,old,s)

f=SITE/'assets/js/book-reader.js'
old=f.read_text(encoding='utf-8')
s=old.replace('Restaurant AI Prompts & Systems Workbook — 250 Prompts (digital text)',
              'Restaurant AI Prompts & Systems Workbook — 400 Prompts')
s=s.replace('Restaurant AI Prompts & Systems Workbook — 350 Prompts',
              'Restaurant AI Prompts & Systems Workbook — 400 Prompts')
s=s.replace(OLD+'.pdf',NEW+'.pdf').replace('RESTAURANT_AI_PROMPTS_AND_SYSTEMS_WORKBOOK_325_PROMPTS_2026-10-20.pdf',NEW+'.pdf')
# Keep the Book Reader's embedded fallback catalog synchronized with the
# source catalog even when the new text length changes in future editions.
pattern = r'("id":\s*"ai-prompts"[^{}]*?"characters":\s*)\d+'
s, updated = re.subn(pattern, lambda match: match.group(1) + str(len(reader)), s, count=1)
assert updated == 1, 'AI prompt entry missing from embedded Book Reader catalog'
write(f,old,s)

# Fail the build rather than publish references pointing at 215-prompt downloads.
for f in (SITE/n for n in PAGES):
    assert OLD not in f.read_text(encoding='utf-8'), f'Old PDF or Word link remains in {f}'
assert INDEX in (SITE/'assets/js/ai-prompt-search.js').read_text(encoding='utf-8')
print('AI_BOOK_SITE_PAGES_UPDATED='+str(len(edited)))
for n in edited: print('UPDATED '+n)
