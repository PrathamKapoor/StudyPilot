"""Extract explicitly selected small PDFs/DOCX in memory; never open user-supplied paths."""
import base64
import binascii
import io
import zipfile
import xml.etree.ElementTree as ET

MAX_BYTES = 1_048_576
MAX_TEXT = 60_000

def extract(data):
    if not isinstance(data,dict) or set(data)!={"kind","content","confirm"} or data["confirm"] is not True or data["kind"] not in ("pdf","docx") or not isinstance(data["content"],str):
        raise ValueError()
    if len(data["content"])>4*((MAX_BYTES+2)//3):raise ValueError()
    try:
        raw=base64.b64decode(data["content"],validate=True)
        if not raw or len(raw)>MAX_BYTES:raise ValueError()
        if data["kind"]=="pdf":
            if not raw.startswith(b"%PDF-"):raise ValueError()
            try:
                from pypdf import PdfReader
            except ImportError:
                return {"error":"Install pypdf to read PDFs. Text and Markdown work without it."}
            pdf=PdfReader(io.BytesIO(raw))
            if pdf.is_encrypted:return {"error":"Encrypted PDFs are not supported."}
            chunks=[]
            for i,page in enumerate(pdf.pages[:40]):
                chunks.append({"label":"Page "+str(i+1),"text":(page.extract_text() or "")[:MAX_TEXT]})
                if sum(len(c["text"]) for c in chunks)>=MAX_TEXT:break
            limited=[]
            remaining=MAX_TEXT
            for c in chunks:
                if remaining<=0:break
                limited.append({"label":c["label"],"text":c["text"][:remaining]})
                remaining-=len(c["text"])
            return {"sections":limited,"truncated":len(pdf.pages)>len(limited) or remaining<=0}
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            info=z.getinfo("word/document.xml")
            if info.file_size>2_000_000:raise ValueError()
            xml=z.read(info)
        if b"<!DOCTYPE" in xml.upper() or b"<!ENTITY" in xml.upper():raise ValueError()
        root=ET.fromstring(xml)
        ns={"w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        rows=["".join(t.text or "" for t in p.findall(".//w:t",ns)) for p in root.findall(".//w:p",ns)]
        text="\n".join(rows)
        return {"sections":[{"label":"Document","text":text[:MAX_TEXT]}],"truncated":len(text)>MAX_TEXT}
    except (ValueError,KeyError,TypeError,binascii.Error,zipfile.BadZipFile,ET.ParseError):
        raise ValueError() from None
    except Exception:
        return {"error":"This document could not be read. Export a text version and try again."}


def isolated_extract(data):
    """Run document decoding in a bounded, disposable child process."""
    import json
    import subprocess
    import sys
    from pathlib import Path
    if not isinstance(data,dict) or set(data)!={"kind","content","confirm"} or data["confirm"] is not True or data["kind"] not in ("pdf","docx") or not isinstance(data["content"],str):
        raise ValueError()
    if len(data["content"])>4*((MAX_BYTES+2)//3):
        raise ValueError()
    try:
        response=subprocess.run([sys.executable,"-B",str(Path(__file__).resolve())],
            input=json.dumps(data).encode(),stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=12,
            creationflags=subprocess.CREATE_NO_WINDOW if sys.platform=="win32" else 0)
        if response.returncode or len(response.stdout)>500_000:
            return {"error":"Document extraction failed or reached a resource limit."}
        result=json.loads(response.stdout)
        if result.get("invalid"):raise ValueError()
        return result
    except subprocess.TimeoutExpired:
        return {"error":"Document extraction timed out. Try a smaller text export."}

if __name__=="__main__":
    import json
    import sys
    try:
        import resource
        resource.setrlimit(resource.RLIMIT_AS,(512*1024*1024,512*1024*1024))
        resource.setrlimit(resource.RLIMIT_CPU,(10,10))
    except (ImportError,OSError,ValueError):
        pass
    try:
        payload=json.loads(sys.stdin.buffer.read(1_410_001))
        result=extract(payload)
    except (ValueError,TypeError):
        result={"invalid":True}
    sys.stdout.write(json.dumps(result,ensure_ascii=True))
