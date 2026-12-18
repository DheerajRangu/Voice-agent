"""Bounded text extraction in a short-lived subprocess. No file writes."""

from io import BytesIO
import sys
import zipfile

MAX_TEXT = 60000


def extract(data, kind):
    if not 0 < len(data) <= 5000000:
        raise ValueError()
    if kind == "txt":
        return data.decode("utf-8-sig")
    if kind == "pdf" and data.startswith(b"%PDF-"):
        from pypdf import PdfReader

        reader = PdfReader(BytesIO(data), strict=True)
        if reader.is_encrypted or len(reader.pages) > 80:
            raise ValueError()
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    if kind == "docx" and data.startswith(b"PK"):
        from defusedxml import ElementTree

        with zipfile.ZipFile(BytesIO(data)) as z:
            if (
                len(z.infolist()) > 500
                or sum(f.file_size for f in z.infolist()) > 20000000
            ):
                raise ValueError()
            if "[Content_Types].xml" not in z.namelist() or any(
                n.lower().endswith("vbaproject.bin") for n in z.namelist()
            ):
                raise ValueError()
            with z.open("word/document.xml") as f:
                root = ElementTree.fromstring(f.read(5000001), forbid_dtd=True)
            tag = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
            if root.tag != tag + "document":
                raise ValueError()
            return "\n".join(
                "".join(t.text or "" for t in p.iter(tag + "t"))
                for p in root.iter(tag + "p")
            )
    raise ValueError()


if __name__ == "__main__":
    import resource

    resource.setrlimit(resource.RLIMIT_CPU, (5, 6))
    if sys.platform.startswith("linux"):
        resource.setrlimit(resource.RLIMIT_AS, (512 * 1024**2, 512 * 1024**2))
    text = extract(sys.stdin.buffer.read(5000001), sys.argv[1])
    if not text.strip() or len(text) > MAX_TEXT or "\x00" in text:
        sys.exit(2)
    sys.stdout.buffer.write(text.encode("utf-8"))
