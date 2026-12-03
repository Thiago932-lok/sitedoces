from docx import Document
from docx.oxml.ns import qn

path = r"C:\Users\Thiago\OneDrive\Desktop\TCC_final_2.0.docx"
doc = Document(path)

print("TABLES", len(doc.tables))
print("PARAS", len(doc.paragraphs))

# dump from 2.3 onward
start = None
for i, p in enumerate(doc.paragraphs):
    t = p.text.strip()
    if t.startswith("2.3") or t.startswith("3. ATIVIDADES") or t.startswith("4. PROJEÇÃO"):
        print("MARK", i, t[:100])

print("\n===== BODY FROM 2.3 =====")
for i, p in enumerate(doc.paragraphs):
    if i < 90:
        continue
    t = p.text.strip().replace("\n", " ")
    style = p.style.name if p.style else ""
    # check images/drawings
    xml = p._p.xml
    has_draw = "w:drawing" in xml or "w:pict" in xml or "v:imagedata" in xml
    extra = " [IMG]" if has_draw else ""
    print(f"{i:04d} | {style:8} | {t[:140]}{extra}")
