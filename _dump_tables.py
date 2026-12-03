from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph
from docx.document import Document as DocumentClass

path = r"C:\Users\Thiago\OneDrive\Desktop\TCC_final_2.0.docx"
doc = Document(path)


def iter_block_items(parent):
    parent_elm = parent.element.body
    for child in parent_elm.iterchildren():
        if child.tag == qn("w:p"):
            yield Paragraph(child, parent)
        elif child.tag == qn("w:tbl"):
            yield Table(child, parent)


print("=== EXISTING TABLES ===")
for ti, table in enumerate(doc.tables):
    print(f"\n----- TABLE {ti} rows={len(table.rows)} cols={len(table.columns)} -----")
    for ri, row in enumerate(table.rows):
        cells = []
        for ci, cell in enumerate(row.cells):
            txt = cell.text.strip().replace("\n", " | ")[:80]
            xml = cell._tc.xml
            has_img = "w:drawing" in xml or "w:pict" in xml
            cells.append(f"{txt}{' [IMG]' if has_img else ''}")
        print(f"  r{ri}: {cells}")

print("\n=== BLOCK SEQUENCE AROUND SECTION 3 ===")
idx = 0
in_zone = False
for block in iter_block_items(doc):
    if isinstance(block, Paragraph):
        t = block.text.strip()
        if t.startswith("2.3") or t.startswith("3. ATIVIDADES"):
            in_zone = True
        if t.startswith("4. PROJEÇÃO"):
            print(f"P {t[:80]}")
            break
        if in_zone:
            has_img = "w:drawing" in block._p.xml or "w:pict" in block._p.xml
            print(f"P [{idx}] {(t[:90] or '(empty)')}{' [IMG]' if has_img else ''}")
    elif isinstance(block, Table) and in_zone:
        print(f"T [{idx}] {len(block.rows)}x{len(block.columns)} first={block.cell(0,0).text.strip()[:50]!r}")
    idx += 1

print("\n=== HOW YEAR 1/2 ACTIVITIES LOOK ===")
in_zone = False
idx = 0
for block in iter_block_items(doc):
    if isinstance(block, Paragraph):
        t = block.text.strip()
        if "Atividades inesquecíveis da 1ª" in t or t.startswith("2.1"):
            in_zone = True
        if t.startswith("3. ATIVIDADES"):
            break
        if in_zone:
            has_img = "w:drawing" in block._p.xml or "w:pict" in block._p.xml
            print(f"P {t[:90] or '(empty)'}{' [IMG]' if has_img else ''}")
    elif isinstance(block, Table) and in_zone:
        print(f"T {len(block.rows)}x{len(block.columns)} {block.cell(0,0).text.strip()[:40]!r}")
