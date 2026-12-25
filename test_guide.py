"""Offline contract tests for the optional inference path."""
import io
import json
import unittest
from datetime import datetime, timezone
from unittest.mock import patch, MagicMock

import guide

def stream(*events):
    return io.BytesIO(b"".join(b"data: "+json.dumps(event).encode()+b"\n\n" for event in events))

class GuideTest(unittest.TestCase):
    def test_complete_and_length_limit(self):
        for finish in ("stop", "length"):
            result=guide.parse(stream(
                {"event":"text","text":"Try "},
                {"event":"text","text":"a hint."},
                {"event":"done","tier":"1.7b","finish":finish}))
            self.assertEqual(result,dict(reply="Try a hint.",truncated=finish=="length"))

    def test_incomplete_error_or_wrong_model(self):
        for events in (
            [{"event":"text","text":"Half"}],
            [{"event":"error"}],
            [{"event":"text","text":"Half"},{"event":"done","tier":"4b"}],
            [{"event":"text","text":123}],
            [{"event":"done","tier":"1.7b"}],
        ):
            with self.subTest(events=events), self.assertRaises(guide.Unavailable):
                guide.parse(stream(*events))

    def test_large_line(self):
        with self.assertRaises(guide.Unavailable):
            guide.parse(io.BytesIO(b"data: "+b"x"*20000+b"\n"))

    def test_consent_and_payload_validation(self):
        valid=dict(source="local",message="Explain AVL.",confirm=True)
        for invalid in ({**valid,"confirm":False}, {**valid,"source":"https://elsewhere.example"},
                        {**valid,"message":" "*30}, {**valid,"message":"x"*701},
                        {**valid,"profile":{"secret":"private"}}, None):
            with self.subTest(invalid=invalid), patch("guide.urllib.request.build_opener") as opener:
                with self.assertRaises(ValueError):
                    guide.ask(invalid)
                opener.assert_not_called()

    def test_demo_expiry_blocks_transport(self):
        with patch.object(guide,"EXPIRY",datetime(2000,1,1,tzinfo=timezone.utc)), patch("guide.urllib.request.build_opener") as opener:
            with self.assertRaises(guide.Unavailable):
                guide.ask(dict(source="demo",message="A question",confirm=True))
            opener.assert_not_called()

    def test_local_request_body_and_reference(self):
        response=MagicMock()
        response.headers.get_content_type.return_value="text/event-stream"
        response.readline.side_effect=stream({"event":"text","text":"Check matching rows."},
                                  {"event":"done","tier":"1.7b","finish":"stop"}).readline
        with patch("guide.urllib.request.build_opener") as build:
            opened=build.return_value.open
            opened.return_value.__enter__.return_value=response
            result=guide.ask(dict(source="local",message="Explain LEFT JOIN.",confirm=True))
            req=opened.call_args.args[0]
            payload=json.loads(req.data)
            self.assertEqual(req.full_url,guide.LOCAL+"/api/chat")
            self.assertEqual(set(payload),{"tier","max_tokens","prompt"})
            self.assertEqual(payload["max_tokens"],192)
            self.assertIn(result["reference"],payload["prompt"])
            self.assertIn("appears twice",result["reference"])
            self.assertEqual(result["reply"],"Check matching rows.")

    def test_configured_cloud_origin(self):
        with patch.dict("os.environ",{"STUDYPILOT_MODEL_URL":"https://example.org","STUDYPILOT_MODEL_TOKEN":"secret"}), patch("guide.urllib.request.build_opener") as build:
            response=MagicMock()
            response.headers.get_content_type.return_value="text/event-stream"
            response.readline.side_effect=stream({"event":"text","text":"Try recall."},{"event":"done","tier":"1.7b"}).readline
            opened=build.return_value.open
            opened.return_value.__enter__.return_value=response
            self.assertEqual(guide.config()["cloud"],True)
            guide.ask(dict(source="cloud",message="Study",confirm=True))
            request=opened.call_args.args[0]
            self.assertEqual(request.full_url,"https://example.org/api/chat")
            self.assertEqual(request.get_header("Authorization"),"Bearer secret")
        with patch.dict("os.environ",{"STUDYPILOT_MODEL_URL":"http://example.org"}):
            self.assertFalse(guide.config()["cloud"])
    def test_no_reference_for_unrelated_or_ambiguous_topic(self):
        self.assertEqual(guide.reference("Explain calculus"),"")
        self.assertEqual(guide.reference("AVL and CNOT"),"")

    def test_concurrent_request_does_not_start_transport(self):
        with guide.lock, patch("guide.urllib.request.build_opener") as opener:
            with self.assertRaises(guide.Unavailable):
                guide.ask(dict(source="local",message="A question",confirm=True))
            opener.assert_not_called()

if __name__=="__main__":
    unittest.main()
