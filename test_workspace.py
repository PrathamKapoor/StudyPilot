import base64
import io
import json
import unittest
import zipfile
from unittest.mock import MagicMock, patch
import sources
import studyfiles

def response(payload):
    m=MagicMock()
    m.read.return_value=json.dumps(payload).encode()
    return m

class SourcesTests(unittest.TestCase):
    def test_search_only_query_and_provider(self):
        with patch("sources.urllib.request.build_opener") as build:
            opened=build.return_value.open
            opened.return_value.__enter__.return_value=response({"query":{"search":[{"title":"AVL tree","snippet":"<span>Rotation</span> &amp; search","pageid":123}]}})
            found=sources.acquire({"query":"AVL", "provider":"wiki", "confirm":True})
            self.assertEqual(found,{"provider":"Wikipedia","results":[{"title":"AVL tree","snippet":"Rotation & search","url":"https://en.wikipedia.org/?curid=123"}]})
            self.assertIn("srsearch=AVL",opened.call_args.args[0].full_url)
    def test_web_key_stays_server_side_and_bad_links_removed(self):
        with patch.dict("os.environ",{"BRAVE_SEARCH_API_KEY":"example-secret"}), patch("sources.urllib.request.build_opener") as build:
            opened=build.return_value.open
            opened.return_value.__enter__.return_value=response({"web":{"results":[{"title":"Example","description":"A note","url":"https://example.org/lesson"},{"title":"Bad","url":"javascript:alert(1)"}]}})
            result=sources.acquire({"query":"SQL", "provider":"web", "confirm":True})
            self.assertEqual(len(result["results"]),1)
            self.assertNotIn("example-secret",json.dumps(result))
            self.assertEqual(opened.call_args.args[0].get_header("X-subscription-token"),"example-secret")
    def test_unapproved_queries_rejected(self):
        with patch("sources.urllib.request.build_opener") as build:
            for d in ({"query":"x","provider":"wiki","confirm":False},{"query":"x","provider":"wiki","confirm":True,"profile":"private"},{"query":"x","provider":"https://example.com","confirm":True}):
                with self.assertRaises(ValueError):sources.acquire(d)
            build.assert_not_called()

class FileTests(unittest.TestCase):
    def make_doc(self, body):
        mem=io.BytesIO()
        with zipfile.ZipFile(mem,"w") as z:z.writestr("word/document.xml",body)
        return base64.b64encode(mem.getvalue()).decode()
    def test_extract_docx(self):
        raw=self.make_doc('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>AVL notes</w:t></w:r></w:p><w:p><w:r><w:t>Rotate left</w:t></w:r></w:p></w:body></w:document>')
        result=studyfiles.extract({"kind":"docx","content":raw,"confirm":True})
        self.assertEqual(result["sections"][0]["text"],"AVL notes\nRotate left")
    def test_file_rejects_paths_invalid_and_unapproved(self):
        for data in ({"kind":"docx","content":"bad","confirm":True},{"kind":"txt","content":"x","confirm":True},{"kind":"pdf","content":"x","confirm":False},{"kind":"pdf","path":"/etc/passwd","confirm":True}):
            with self.assertRaises(ValueError):studyfiles.extract(data)
    def test_file_rejects_doctype(self):
        raw=self.make_doc('<!DOCTYPE document [<!ENTITY ent "test">]><document/>')
        with self.assertRaises(ValueError):studyfiles.extract({"kind":"docx","content":raw,"confirm":True})
    def test_extract_timetable_spreadsheet(self):
        memory = io.BytesIO()
        with zipfile.ZipFile(memory, "w") as archive:
            archive.writestr("xl/worksheets/sheet1.xml", """<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
                <row><c r="A1" t="inlineStr"><is><t>Subject</t></is></c><c r="B1" t="inlineStr"><is><t>Start</t></is></c></row>
                <row><c r="A2" t="s"><v>0</v></c><c r="B2"><v>0.5</v></c></row></sheetData></worksheet>""")
            archive.writestr("xl/sharedStrings.xml", """<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
                <si><t>Algorithms, II</t></si></sst>""")
        payload = {"kind": "xlsx", "content": base64.b64encode(memory.getvalue()).decode(), "confirm": True}
        self.assertIn('"Algorithms, II",12:00', studyfiles.extract(payload)["sections"][0]["text"])
