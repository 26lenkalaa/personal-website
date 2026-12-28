"""Make the public copy of my resume (public/resume.pdf) from the LaTeX PDF.

The source PDF has my phone number, so it never goes in this repo. This swaps
the number for "Boston, MA", in the PDF's own font, and checks that the number
is gone from the file itself, not just covered.

Usage:  python3 scripts/public_resume.py SOURCE.pdf public/resume.pdf
Needs PyMuPDF (pip install pymupdf).
"""
import re, sys, pymupdf
src, out = sys.argv[1:3]
d = pymupdf.open(src); p = d[0]
xref = next(f[0] for f in p.get_fonts(full=True) if f[4] == "F3")
# glyph ids for each character, from the font's own text map
tu = int(d.xref_get_key(xref, "ToUnicode")[1].split()[0])
cmap = d.xref_stream(tu).decode("latin1"); gid = {}
for block in re.findall(r"beginbfchar(.*?)endbfchar", cmap, re.S):
    for g, u in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
        if len(u) == 4: gid.setdefault(chr(int(u, 16)), g.lower())
for block in re.findall(r"beginbfrange(.*?)endbfrange", cmap, re.S):
    for a, b, u in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
        for i in range(int(b, 16) - int(a, 16) + 1): gid.setdefault(chr(int(u, 16) + i), f"{int(a,16)+i:04x}")
spans = [s for b in p.get_text("dict")["blocks"] for l in b.get("lines", []) for s in l["spans"]]
phone = next(s for s in spans if re.fullmatch(r"\d{3}-\d{3}-\d{4}", s["text"]))
size = phone["size"]
hexof = lambda t: "".join(gid[c] for c in t)
old = f"<{hexof(phone['text'])}>"
cx = p.get_contents(); assert len(cx) == 1
c = d.xref_stream(cx[0]).decode("latin1")
assert c.count(old) == 1, c.count(old)
# widths of the new words, measured from the same words elsewhere in this font
big = [s for s in spans if s["font"] == phone["font"] and s["text"] in ("Boston,", "MA") and s["size"] > size]
w = {s["text"]: (s["bbox"][2] - s["bbox"][0]) * size / s["size"] for s in big}
space = size * 0.333
new_w = w["Boston,"] + space + w["MA"]; old_w = phone["bbox"][2] - phone["bbox"][0]
shift = old_w - new_w  # so it ends where the phone number ended
m = re.search(r"/F3 [\d.]+ Tf (-?[\d.]+) (-?[\d.]+) Td\[" + re.escape(old) + r"\]TJ (/F4 [\d.]+ Tf) (-?[\d.]+) 0 Td", c)
assert m
x, y, f4, dx = float(m[1]), m[2], m[3], float(m[4])
new = f"/F3 9.9626 Tf {x+shift:.3f} {y} Td[<{hexof('Boston,')}>-333<{hexof('MA')}>]TJ {f4} {dx-shift:.3f} 0 Td"
d.update_stream(cx[0], (c[:m.start()] + new + c[m.end():]).encode("latin1"))
d.save(out, garbage=4, deflate=True)
t = pymupdf.open(out)[0].get_text()
raw = b"".join(pymupdf.open(out).xref_stream(i) or b"" for i in range(1, pymupdf.open(out).xref_length()) if pymupdf.open(out).xref_is_stream(i)) + open(out, "rb").read()
assert not re.search(r"\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}", t), "phone still in text"
assert phone["text"][-4:].encode() not in raw and hexof(phone["text"][:7]).encode() not in raw, "phone still in the file"
print("ok; first lines:", t.splitlines()[:4])
