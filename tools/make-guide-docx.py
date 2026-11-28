# توليد دليل-مشهد.docx من guide.json وصور الأيقونات (يستدعيه tools/make-guide.mjs).
# الاتجاه من اليمين إلى اليسار في الفقرات والجداول، والخط Arial لأنه موجود في ويندوز بالحروف العربية.
import json
import os
import sys

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

tmp, out = sys.argv[1], sys.argv[2]
G = json.load(open(os.path.join(tmp, 'guide.json'), encoding='utf-8'))
ACC = RGBColor(0xB4, 0x58, 0x1A)
FONT = 'Arial'


def rtl_par(p):
    pPr = p._p.get_or_add_pPr()
    b = OxmlElement('w:bidi')
    pPr.append(b)
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT


def run(p, text, bold=False, size=11, color=None):
    r = p.add_run(text)
    r.bold = bold
    r.font.size = Pt(size)
    r.font.name = FONT
    rPr = r._r.get_or_add_rPr()
    fonts = rPr.find(qn('w:rFonts'))
    if fonts is None:
        fonts = OxmlElement('w:rFonts')
        rPr.append(fonts)
    for k in ('w:ascii', 'w:hAnsi', 'w:cs'):
        fonts.set(qn(k), FONT)
    rtl = OxmlElement('w:rtl')
    rPr.append(rtl)
    if bold:
        bcs = OxmlElement('w:bCs')
        rPr.append(bcs)
    szcs = OxmlElement('w:szCs')
    szcs.set(qn('w:val'), str(int(size * 2)))
    rPr.append(szcs)
    if color is not None:
        r.font.color.rgb = color
    return r


def para(doc_or_cell, text='', bold=False, size=11, color=None, after=4):
    p = doc_or_cell.add_paragraph()
    rtl_par(p)
    p.paragraph_format.space_after = Pt(after)
    if text:
        run(p, text, bold, size, color)
    return p


def rtl_table(t):
    tblPr = t._tbl.tblPr
    b = OxmlElement('w:bidiVisual')
    tblPr.append(b)
    t.alignment = WD_TABLE_ALIGNMENT.RIGHT


def cell_text(cell, text, bold=False, size=10, color=None, ltr=False):
    p = cell.paragraphs[0]
    if ltr:
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        r = p.add_run(text)
        r.font.size = Pt(size)
        r.font.name = FONT
    else:
        rtl_par(p)
        run(p, text, bold, size, color)


def set_widths(t, widths):
    # LibreOffice وWord يقرآن عرض الأعمدة من tblGrid، فنضبطه مع عرض كل خلية
    t.autofit = False
    grid = t._tbl.tblGrid
    for gc, w in zip(grid.findall(qn('w:gridCol')), widths):
        gc.set(qn('w:w'), str(int(w.twips)))
    for row in t.rows:
        for c, w in zip(row.cells, widths):
            c.width = w


def kv_table(doc, rows, widths=(Cm(3.2), Cm(13.8))):
    t = doc.add_table(rows=0, cols=2)
    t.style = 'Table Grid'
    rtl_table(t)
    for k, d in rows:
        c = t.add_row().cells
        cell_text(c[0], k, bold=True)
        cell_text(c[1], d)
    set_widths(t, widths)
    return t


doc = Document()
sec = doc.sections[0]
sec.page_height, sec.page_width = Cm(29.7), Cm(21)
sec.left_margin = sec.right_margin = Cm(1.8)
sec.top_margin = sec.bottom_margin = Cm(1.6)
st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(11)

para(doc, 'دليل مشهد', bold=True, size=24, color=ACC, after=0)
para(doc, 'دليل الأدوات: كل تبويب وأدواته، بصورة الأيقونة ووظيفتها في سطر واحد واختصارها على اللابتوب.', size=10, color=RGBColor(0x66, 0x66, 0x66))
para(doc, G['intro'])

para(doc, 'الأساسيات', bold=True, size=15, color=ACC, after=2)
kv_table(doc, G['basics'])

for t in G['data']:
    h = para(doc, '', after=2)
    h.paragraph_format.space_before = Pt(12)
    h.paragraph_format.keep_with_next = True
    ic = os.path.join(tmp, 'icons', t['icon'] + '.png')
    if os.path.exists(ic):
        h.add_run().add_picture(ic, width=Cm(0.6))
        run(h, ' ', size=15)
    run(h, t['label'], bold=True, size=15, color=ACC)
    para(doc, t['desc'], size=10, color=RGBColor(0x55, 0x55, 0x55))
    tb = doc.add_table(rows=0, cols=4)
    tb.style = 'Table Grid'
    rtl_table(tb)
    for x in t['tools']:
        c = tb.add_row().cells
        ic = os.path.join(tmp, 'icons', x['icon'] + '.png')
        if os.path.exists(ic):
            p = c[0].paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.add_run().add_picture(ic, width=Cm(0.7))
        cell_text(c[1], x['label'], bold=True)
        cell_text(c[2], x['desc'])
        cell_text(c[3], x['key'] or '', ltr=True)
    set_widths(tb, (Cm(1.2), Cm(3.0), Cm(10.6), Cm(2.6)))

h = para(doc, 'الواجهات الثلاث', bold=True, size=15, color=ACC, after=2)
h.paragraph_format.space_before = Pt(12)
kv_table(doc, G['uis'])

h = para(doc, 'اختصارات لوحة المفاتيح (اللابتوب)', bold=True, size=15, color=ACC, after=2)
h.paragraph_format.space_before = Pt(12)
para(doc, 'تُغيَّر من: مساعدة ← اختصارات لوحة المفاتيح.', size=10)
t = doc.add_table(rows=0, cols=2)
t.style = 'Table Grid'
rtl_table(t)
for k, d in G['keys']:
    c = t.add_row().cells
    cell_text(c[0], k, ltr=True)
    cell_text(c[1], d)
set_widths(t, (Cm(4), Cm(13)))

doc.save(out)
