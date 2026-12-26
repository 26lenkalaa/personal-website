"""Make the public copy of my resume (public/resume.pdf) from the LaTeX PDF.

The LaTeX source lives outside this repo because it has my phone number.
This script rewrites two lines of the typeset PDF:

- the contact line under my name: everything on it is removed for real
  (phone number included, not just covered), then a phone-free line with
  clickable links is written back, centred;
- the degree line, so it reads the same as the site;
- a few words at the end of a line where the site is more precise (ADDITIONS).

Both lines are set in an embedded Times New Roman, the resume's own typeface,
and the contact line is one run of text. An earlier version placed each piece
separately in a font the PDF didn't carry, so viewers that swapped in a wider
font pushed the pieces into each other.

Usage:  python3 scripts/resume_header.py SOURCE.pdf [OUT.pdf]
OUT defaults to public/resume.pdf. Running it on public/resume.pdf itself is
fine. Needs PyMuPDF (pip install pymupdf) and Times New Roman (built into
macOS; set FONT_DIR to use a copy somewhere else).
"""

import os
import re
import sys

import pymupdf

FONT_DIR = os.environ.get("FONT_DIR", "/System/Library/Fonts/Supplemental")
REGULAR = os.path.join(FONT_DIR, "Times New Roman.ttf")
ITALIC = os.path.join(FONT_DIR, "Times New Roman Italic.ttf")

# Text and link for each piece of the contact line, in order.
CONTACT = [
    ("Boston, MA", None),
    ("lenkala.a@northeastern.edu", "mailto:lenkala.a@northeastern.edu"),
    ("linkedin.com/in/abhinav-lenkala", "https://www.linkedin.com/in/abhinav-lenkala"),
    ("github.com/26lenkalaa", "https://github.com/26lenkalaa"),
]
SEPARATOR = " | "
DEGREE = "Bachelor of Science in Artificial Intelligence and Mathematics"
# Words added to the end of a line, so the resume says what the site says:
# (how the line ends now, what to add).
ADDITIONS = [
    # TaBet's 0.008 comes from a historical backtest, not the live forecasts
    ("log loss of closing odds", " in a backtest"),
]
RIGHT_EDGE = 572  # where the resume's right-aligned dates end
PHONE = re.compile(r"\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}")


def lines(page):
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            if line["spans"]:
                yield line


def text_of(line):
    return "".join(s["text"] for s in line["spans"]).strip()


def fix_text_map(doc, page, refname, text, font):
    """Point each glyph of an inserted font back at the character it was written as.

    PyMuPDF builds the font's text map from the whole font, and Times New Roman
    shares one glyph between space and no-break space, and between hyphen and
    soft hyphen. It picks the second of each, so copied text gets no-break
    spaces and invisible soft hyphens ("abhinav-lenkala" pastes as
    "abhinavlenkala"). Only `text` is set in this font, so map just its glyphs.
    """
    xref = next(f[0] for f in page.get_fonts(full=True) if f[4] == refname)
    glyphs = sorted({font.has_glyph(ord(c)): c for c in text}.items())
    entries = "\n".join(f"<{gid:04x}> <{ord(c):04x}>" for gid, c in glyphs)
    cmap = (
        "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n"
        "/CIDSystemInfo <</Registry(Adobe)/Ordering(UCS)/Supplement 0>> def\n"
        "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n"
        "1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n"
        f"{len(glyphs)} beginbfchar\n{entries}\nendbfchar\n"
        "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n"
    )
    kind, value = doc.xref_get_key(xref, "ToUnicode")
    if kind != "xref":
        sys.exit(f"font {refname} has no text map to fix")
    doc.update_stream(int(value.split()[0]), cmap.encode())


def main(source, out):
    doc = pymupdf.open(source)
    if doc.page_count != 1:
        sys.exit(f"expected a one-page resume, got {doc.page_count} pages")
    page = doc[0]
    width = page.rect.width
    all_lines = list(lines(page))

    # My name is the biggest text on the page; the contact line sits just under it.
    name = max(all_lines, key=lambda l: max(s["size"] for s in l["spans"]))
    name_bottom = name["bbox"][3]
    contact = [l for l in all_lines if l is not name and name_bottom - 4 < l["bbox"][1] < name_bottom + 16]
    degree = [l for l in all_lines if text_of(l).startswith("Bachelor of Science")]
    if not contact or len(degree) != 1:
        sys.exit("couldn't find the contact line under the name, or the degree line")

    contact_size = contact[0]["spans"][0]["size"]
    contact_baseline = contact[0]["spans"][0]["origin"][1]
    degree_span = degree[0]["spans"][0]
    degree_origin, degree_size = degree_span["origin"], degree_span["size"]

    # Remove the old lines for real: their text, links, and any underlines or
    # cover-up boxes drawn over them. Nothing else on the page is touched.
    contact_band = pymupdf.Rect(0, name_bottom + 0.5, width, max(l["bbox"][3] for l in contact) + 1)
    degree_band = pymupdf.Rect(degree[0]["bbox"]) + (-1, -0.5, 1, 0.5)
    for band in (contact_band, degree_band):
        page.add_redact_annot(band)
    page.apply_redactions(
        images=pymupdf.PDF_REDACT_IMAGE_NONE,
        graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED,
    )
    for link in page.get_links():
        if link["from"].intersects(contact_band) or link["from"].intersects(degree_band):
            page.delete_link(link)

    # Write the contact line back as one run, centred, then lay the links and
    # underlines over its pieces using the same font's measurements.
    # Fresh resource names: words added on an earlier run keep that run's font.
    taken = {f[4] for f in page.get_fonts(full=True)}
    fresh = lambda base: next(f"{base}{i}" for i in range(1, 100) if f"{base}{i}" not in taken)
    reg_name, ital_name = fresh("TNR"), fresh("TNRI")
    page.insert_font(fontname=reg_name, fontfile=REGULAR)
    page.insert_font(fontname=ital_name, fontfile=ITALIC)
    regular = pymupdf.Font(fontfile=REGULAR)
    line = SEPARATOR.join(text for text, _ in CONTACT)
    x = (width - regular.text_length(line, contact_size)) / 2
    page.insert_text((x, contact_baseline), line, fontname=reg_name, fontsize=contact_size)
    ascent, descent = regular.ascender * contact_size, regular.descender * contact_size
    for i, (text, uri) in enumerate(CONTACT):
        if i:
            x += regular.text_length(SEPARATOR, contact_size)
        end = x + regular.text_length(text, contact_size)
        if uri:
            page.insert_link({"kind": pymupdf.LINK_URI, "from": pymupdf.Rect(x, contact_baseline - ascent, end, contact_baseline - descent), "uri": uri})
            page.draw_line((x, contact_baseline + 1.3), (end, contact_baseline + 1.3), color=(0, 0, 0), width=0.5)
        x = end

    page.insert_text(degree_origin, DEGREE, fontname=ital_name, fontsize=degree_size)

    added = ""
    for anchor, extra in ADDITIONS:
        target = next((l for l in lines(page) if text_of(l).endswith(anchor)), None)
        if target is None:
            continue  # the wording changed, or the words are already there
        last = target["spans"][-1]
        x, y, size = last["bbox"][2], last["origin"][1], last["size"]
        # already added on an earlier run? (it can read as a line of its own)
        if any(abs(l["bbox"][0] - x) < 1.5 and abs(l["spans"][0]["origin"][1] - y) < 1 for l in lines(page)):
            continue
        if x + regular.text_length(extra, size) > RIGHT_EDGE:
            sys.exit(f"{extra!r} doesn't fit after {anchor!r}")
        page.insert_text((x, y), extra, fontname=reg_name, fontsize=size)
        added += extra

    doc.subset_fonts()
    fix_text_map(doc, page, reg_name, line + added, regular)
    fix_text_map(doc, page, ital_name, DEGREE, pymupdf.Font(fontfile=ITALIC))

    # Check what a copy-paste or an applicant tracking system would read.
    text = page.get_text()
    if PHONE.search(text):
        sys.exit("a phone number is still on the page; not saving")
    if line not in text.splitlines() or DEGREE not in text.splitlines():
        sys.exit("the new lines don't read back as plain text; not saving")
    doc.save(out + ".tmp", garbage=4, deflate=True)
    doc.close()
    os.replace(out + ".tmp", out)
    print(f"wrote {out}")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) == 3 else "public/resume.pdf")
