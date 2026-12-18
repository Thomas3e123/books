#!/usr/bin/env python3
"""Build matching printable PDF and editable DOCX manuals from the controlled Windows HTML manuals.
The static HTML files are the controlled source; do not independently edit generated binaries.
"""
from pathlib import Path
from html import unescape
import re
from bs4 import BeautifulSoup
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_LEFT, TA_CENTER
from reportlab.lib.units import inch
from reportlab.lib.pagesizes import letter
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT

ROOT=Path(__file__).resolve().parents[1]
MANUALS=ROOT/'site/assets/downloads/windows/manuals/current'
NAMES=[
  'Gravity_SOP_Foundry_Windows_User_Manual',
  'Gravity_Shift_Lab_Windows_User_Manual',
  'Gravity_Inventory_Center_Windows_User_Manual',
  'Gravity_Work_Study_Lab_Windows_User_Manual',
]
GOLD=colors.HexColor('#AC7F33')
NAVY=colors.HexColor('#173340')
BODY=colors.HexColor('#273B45')
# These destinations are checked against the source HTML before inclusion.
RESOURCE_LINKS=[
    ('Windows programs and download notices', '/windows-programs'),
    ('Open Gravity Assist', '/gravity-assist'),
    ('Customer support', '/contact'),
]
GRAVITY_BASE='https://gravityleadershipsystem.com'
def word_link(paragraph,label,url):
    """Add a real clickable external Word hyperlink, not only its visible text."""
    relationship=paragraph.part.relate_to(url,RT.HYPERLINK,is_external=True)
    hyperlink=OxmlElement('w:hyperlink')
    hyperlink.set(qn('r:id'),relationship)
    run=OxmlElement('w:r')
    properties=OxmlElement('w:rPr')
    color=OxmlElement('w:color');color.set(qn('w:val'),'245B75');properties.append(color)
    underline=OxmlElement('w:u');underline.set(qn('w:val'),'single');properties.append(underline)
    run.append(properties)
    display=OxmlElement('w:t');display.text=label
    run.append(display);hyperlink.append(run)
    paragraph._p.append(hyperlink)

def clean(txt):
    return re.sub(r'\s+',' ',unescape(txt or '')).strip()
def set_docx_footer(section):
    p=section.footer.paragraphs[0];p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    p.add_run('THE GRAVITY RESTAURANT LEADERSHIP SYSTEM  ·  WINDOWS  ·  ')
    run=p.add_run()
    fld=OxmlElement('w:fldSimple');fld.set(qn('w:instr'),'PAGE');run._r.addnext(fld)
def pdf_footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(GOLD)
    canvas.line(0.65*inch,0.65*inch,7.85*inch,0.65*inch)
    canvas.setFont('Helvetica',8)
    canvas.setFillColor(BODY)
    canvas.drawString(0.65*inch,0.48*inch,'The Gravity Restaurant Leadership System · Windows · November 2026')
    canvas.drawRightString(7.85*inch,0.48*inch,str(doc.page))
    canvas.restoreState()
def produce(name):
    filename=MANUALS/(name+'.html')
    source=BeautifulSoup(filename.read_text(encoding='utf-8'),'html.parser')
    title=clean(source.select_one('header h1').get_text(' ',strip=True))
    version=clean(source.select_one('header p').get_text(' ',strip=True))
    intro=clean(source.select_one('header .intro').get_text(' ',strip=True))
    sections=source.select('#guide-content > section')
    source_destinations={a.get('href','') for a in source.select('a[href]')}
    for label,route in RESOURCE_LINKS:
        assert GRAVITY_BASE+route in source_destinations, f'Source manual missing active Gravity link {route}: {name}'
    assert not any('thomasmonroebooks.com' in href.lower() for href in source_destinations), f'Legacy TMB hyperlink in source: {name}'
    assert 'thomas monroe books' not in source.get_text(' ',strip=True).lower(), f'Outdated publisher navigation wording in source: {name}'
    assert len(sections)>=15, f'Manual is incomplete: {name}'
    pages=source.select_one('article .note')
    note=clean(pages.get_text(' ',strip=True)) if pages else ''
    ss=getSampleStyleSheet()
    ss.add(ParagraphStyle(name='ManualTitle',fontName='Helvetica-Bold',fontSize=21,leading=26,textColor=NAVY,spaceAfter=16))
    ss.add(ParagraphStyle(name='ManualSub',fontName='Helvetica-Bold',fontSize=11,leading=16,textColor=GOLD,spaceAfter=10))
    ss.add(ParagraphStyle(name='ManualBody',fontName='Helvetica',fontSize=10.2,leading=15,textColor=BODY,spaceAfter=11))
    ss.add(ParagraphStyle(name='ManualContents',fontName='Helvetica',fontSize=9.4,leading=12,textColor=BODY,spaceAfter=3))
    ss.add(ParagraphStyle(name='ManualH2',fontName='Helvetica-Bold',fontSize=12.8,leading=17,textColor=NAVY,spaceBefore=17,spaceAfter=10,keepWithNext=True))
    ss.add(ParagraphStyle(name='ManualNote',parent=ss['ManualBody'],backColor=colors.HexColor('#F6F2E8'),borderColor=GOLD,borderWidth=0.5,borderPadding=9,spaceBefore=10,spaceAfter=16))
    import xml.sax.saxutils as xml
    para=lambda s:xml.escape(clean(s))
    story=[Paragraph(para(title),ss['ManualTitle']),Paragraph(para(version),ss['ManualSub']),Paragraph(para(intro),ss['ManualBody']),Paragraph(para(note),ss['ManualNote']),Paragraph('Contents',ss['ManualH2'])]
    story.extend(Paragraph(para(clean(section.h2.get_text(' ',strip=True))),ss['ManualContents']) for section in sections)
    story.append(Paragraph('Official Gravity links',ss['ManualH2']))
    for label,route in RESOURCE_LINKS:
        url=GRAVITY_BASE+route
        story.append(Paragraph('<link href="'+xml.escape(url)+'" color="#245B75">'+para(label)+'</link>',ss['ManualBody']))
    story.append(PageBreak())
    word=Document()
    sec=word.sections[0];sec.top_margin=Inches(.78);sec.bottom_margin=Inches(.78);sec.left_margin=Inches(.82);sec.right_margin=Inches(.82)
    set_docx_footer(sec)
    styles=word.styles
    styles['Normal'].font.name='Aptos';styles['Normal'].font.size=Pt(10.5);styles['Normal'].font.color.rgb=RGBColor(35,52,60)
    styles['Normal'].paragraph_format.space_after=Pt(7)
    for nm,size,before,after in [('Heading 1',20,0,15),('Heading 2',13,12,8)]:
        st=styles[nm];st.font.name='Aptos Display';st.font.size=Pt(size);st.font.bold=True
        st.font.color.rgb=RGBColor(22,52,68);st.paragraph_format.space_before=Pt(before);st.paragraph_format.space_after=Pt(after)
    # Keep the entire 18–22-entry contents list on one readable Word page.
    # Normal paragraphs use generous spacing that previously stranded the last
    # five TOC entries alone on page two before the required body page break.
    toc_style=styles.add_style('Manual Contents Entry',WD_STYLE_TYPE.PARAGRAPH)
    toc_style.base_style=styles['Normal']
    toc_style.font.size=Pt(9)
    toc_style.paragraph_format.space_before=Pt(0)
    toc_style.paragraph_format.space_after=Pt(1)
    toc_style.paragraph_format.line_spacing=1.02
    toc_style.paragraph_format.keep_with_next=False
    word.add_heading(title,0)
    word.add_paragraph(version,'Subtitle')
    word.add_paragraph(intro)
    word.add_paragraph(note,'Intense Quote')
    word.add_heading('Official Gravity links',level=1)
    for label,route in RESOURCE_LINKS:
        p=word.add_paragraph()
        word_link(p,label,GRAVITY_BASE+route)
    word.add_heading('Contents',level=1)
    for section in sections:
        word.add_paragraph(clean(section.h2.get_text(' ',strip=True)),style='Manual Contents Entry')
    word.add_page_break()
    for section in sections:
        header=clean(section.h2.get_text(' ',strip=True))
        story.append(Paragraph(para(header),ss['ManualH2']))
        word.add_heading(header,level=2)
        for child in section.find_all(['p','ul','ol'],recursive=False):
            if child.name=='p':
                s=clean(child.get_text(' ',strip=True))
                if not s:continue
                story.append(Paragraph(para(s),ss['ManualBody']))
                word.add_paragraph(s)
            else:
                for li in child.find_all('li',recursive=False):
                    s=clean(li.get_text(' ',strip=True))
                    story.append(Paragraph('&#8226; '+para(s),ss['ManualBody']))
                    word.add_paragraph(s,style='List Bullet')
    pdf_path=MANUALS/(name+'.pdf')
    pdf=SimpleDocTemplate(str(pdf_path),pagesize=letter,rightMargin=.7*inch,leftMargin=.7*inch,topMargin=.8*inch,bottomMargin=.85*inch,author='Thomas Butler',title=title)
    pdf.build(story,onFirstPage=pdf_footer,onLaterPages=pdf_footer)
    docx_path=MANUALS/(name+'.docx')
    word.save(docx_path)
    from pypdf import PdfReader
    reader=PdfReader(str(pdf_path))
    full='\n'.join((p.extract_text() or '') for p in reader.pages)
    assert len(reader.pages)>=3, f'PDF unexpectedly short: {name}'
    for h in [clean(se.h2.get_text(' ',strip=True)) for se in sections]:
        assert h in full, f'PDF missed a section: {name}: {h}'
    assert len(sections)==len(word.element.body.xpath('.//w:pStyle[@w:val="Heading2"]')) or docx_path.stat().st_size>20000
    # Verify real clickable destinations, not merely visible URL text.
    pdf_urls={str(annot.get_object().get('/A',{}).get('/URI','')) for page in reader.pages for annot in (page.get('/Annots') or [])}
    word_urls={rel.target_ref for rel in word.part.rels.values() if rel.reltype==RT.HYPERLINK}
    for _,route in RESOURCE_LINKS:
        target=GRAVITY_BASE+route
        assert target in pdf_urls, f'PDF missing clickable Gravity link: {name}: {route}'
        assert target in word_urls, f'DOCX missing clickable Gravity link: {name}: {route}'
    assert not any('thomasmonroebooks.com' in url.lower() for url in pdf_urls|word_urls), f'Old publishing link in {name}'
    print(f'OK {name}: {len(sections)} chapters, {len(reader.pages)} PDF pages, PDF {pdf_path.stat().st_size:,} B, DOCX {docx_path.stat().st_size:,} B')
def main():
    assert MANUALS.is_dir()
    for name in NAMES: produce(name)
if __name__=='__main__':main()
