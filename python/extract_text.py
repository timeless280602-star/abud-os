"""Reads the first part of PDF, Word, PowerPoint and Excel files for the local file index.

Input (stdin JSON): {"paths": [...], "chars": 4000}
Output (stdout JSON): {"texts": {path: text}, "failed": n}
Read-only: files are opened for reading and nothing is written. Office files are read as zip XML with the
standard library; PDFs use pdfminer (installed with markitdown) and are skipped when it is missing.
"""
import json
import re
import sys
import zipfile
from xml.etree import ElementTree

MAX_ZIP_MEMBER = 20 * 1024 * 1024


def xml_text(data):
    try:
        root = ElementTree.fromstring(data)
    except ElementTree.ParseError:
        return ""
    return " ".join(t.strip() for t in root.itertext() if t and t.strip())


def zip_members(path, pattern, limit):
    out = []
    with zipfile.ZipFile(path) as z:
        names = sorted((n for n in z.namelist() if re.match(pattern, n)), key=lambda n: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", n)])
        for name in names[:limit]:
            if z.getinfo(name).file_size > MAX_ZIP_MEMBER:
                continue
            out.append(xml_text(z.read(name)))
    return " ".join(out)


def pdf_text(path, chars):
    try:
        from pdfminer.high_level import extract_text
    except Exception:
        return ""
    return extract_text(path, maxpages=5)[: chars * 2]


def xlsx_text(path, chars):
    # Shared strings hold most of the words in a workbook; that is enough for search.
    return zip_members(path, r"xl/sharedStrings\.xml$", 1) or zip_members(path, r"xl/worksheets/sheet\d+\.xml$", 3)


def extract(path, chars):
    low = path.lower()
    if low.endswith(".pdf"):
        return pdf_text(path, chars)
    if low.endswith(".docx"):
        return zip_members(path, r"word/document\.xml$", 1)
    if low.endswith(".pptx"):
        return zip_members(path, r"ppt/slides/slide\d+\.xml$", 40)
    if low.endswith(".xlsx"):
        return xlsx_text(path, chars)
    return ""


def main():
    req = json.loads(sys.stdin.read() or "{}")
    chars = max(200, min(int(req.get("chars", 4000)), 20000))
    texts, failed = {}, 0
    for path in req.get("paths", [])[:500]:
        try:
            text = re.sub(r"\s+", " ", extract(str(path), chars)).strip()[:chars]
            if text:
                texts[path] = text
        except Exception:
            failed += 1
    sys.stdout.write(json.dumps({"texts": texts, "failed": failed}, ensure_ascii=False))


if __name__ == "__main__":
    main()
