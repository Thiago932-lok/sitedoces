from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph

path = r"C:\Users\Thiago\OneDrive\Desktop\TCC_final_2.0.docx"
doc = Document(path)


def iter_block_items(parent):
    parent_elm = parent.element.body
    for child in parent_elm.iterchildren():
        if child.tag == qn("w:p"):
            yield Paragraph(child, parent)
        elif child.tag == qn("w:tbl"):
            yield Table(child, parent)


print("=== BLOCKS FROM BODY 2.1 TO 4 ===")
in_zone = False
for block in iter_block_items(doc):
    if isinstance(block, Paragraph):
        t = block.text.strip()
        if t.startswith("2.1 1ª Série") or t.startswith("2.1 1ª Série do"):
            in_zone = True
        if t.startswith("4. PROJEÇÃO"):
            print("P", t[:80])
            break
        if in_zone:
            has_img = "w:drawing" in block._p.xml or "w:pict" in block._p.xml
            print(f"P {(t[:100] or '(empty)')}{' [IMG]' if has_img else ''}")
    elif isinstance(block, Table) and in_zone:
        print(f"T {len(block.rows)}x{len(block.columns)} header={block.cell(0,0).text.strip()[:40]!r}/{block.cell(0,1).text.strip()[:40]!r}")

print("\n=== CELL STRUCTURE TABLE 0, cell 1,0 ===")
cell = doc.tables[0].cell(1, 0)
print("paragraphs in cell:", len(cell.paragraphs))
for i, p in enumerate(cell.paragraphs):
    has_img = "w:drawing" in p._p.xml or "w:pict" in p._p.xml
    print(f"  {i}: {p.text.strip()[:120]!r}{' [IMG]' if has_img else ''} align={p.alignment} style={p.style.name}")

print("\n=== TABLE STYLE / WIDTH ===")
tbl = doc.tables[0]
print(tbl.style)
print(tbl._tbl.xml[:2500])

print("\n=== SENAI captions ===")
for i, p in enumerate(doc.paragraphs):
    if i >= 160 and i <= 171:
        print(i, repr(p.text[:150]), "IMG" if "w:drawing" in p._p.xml else "")
