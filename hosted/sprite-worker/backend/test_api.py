import asyncio, json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
import api
from runtime import AnswerFilter
class Endpoints(unittest.TestCase):
    def setUp(self):
        self.directory=tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.prev=api.HOME
        api.HOME=Path(self.directory.name)
        self.addCleanup(setattr,api,"HOME",self.prev)
        (api.HOME/'access.token').write_text('synthetic-test-key')
        self.c=TestClient(api.app,headers={'Authorization':'Bearer synthetic-test-key'})
        self.valid={"tier":"1.7b","prompt":"2+2"}
    def test_auth(self):
        self.assertEqual(TestClient(api.app).post('/api/chat',json=self.valid).status_code,401)
        self.assertEqual(self.c.post('/api/chat',json=self.valid,headers={'Authorization':'Bearer wrong'}).status_code,401)
    def test_filter(self):
        f=AnswerFilter()
        parts=['<th','ink>hidden<','/think>answer 5 < 6','<th','ink>ignore']
        self.assertEqual(''.join(f.feed(p) for p in parts)+f.feed('',True),'answer 5 < 6')
    def test_no_untrusted_payload(self):
        for change in [{'tier':'../bin'},{'max_tokens':193},{'max_tokens':False},{'prompt':' '},{'prompt':'a'*3001},{'model':'test'},{'system':'test'}]:
            self.assertEqual(self.c.post('/api/chat',json={**self.valid,**change}).status_code,422)
        self.assertEqual(self.c.post('/api/chat',content='bad').status_code,415)
        self.assertEqual(self.c.post('/api/chat',json={'prompt':'a'*11000}).status_code,413)
        self.assertEqual(self.c.post('/api/chat',headers={'Origin':'https://example.com'},json=self.valid).status_code,403)
        self.assertEqual(self.c.get('/v1/chat/completions').status_code,404)
    def test_stream(self):
        async def chunks(*args):
            yield {'event':'text','text':'Hello ☺'}
            yield {'event':'done'}
        with patch.object(api.engine,'generate',chunks):
            r=self.c.post('/api/chat',json=self.valid,headers={'Origin':api.ORIGIN})
            self.assertEqual(r.headers['access-control-allow-origin'],api.ORIGIN)
            self.assertEqual([json.loads(l[6:])['event'] for l in r.text.splitlines() if l.startswith('data: ')],['accepted','loading','text','done'])
            self.assertEqual(api.pending,0)
    def test_exception(self):
        async def chunks(*args):
            raise RuntimeError('private details')
            yield
        with patch.object(api.engine,'generate',chunks):
            r=self.c.post('/api/chat',json=self.valid)
            self.assertNotIn('private details',r.text)
            self.assertIn('error',r.text)
            self.assertEqual(api.pending,0)
    def test_cooldown(self):
        for i in range(6):
            api.admit(1000+i)
        with self.assertRaises(api.HTTPException):
            api.admit(1006)
        for i in range(30):
            api.admit(1100+70*i)
        with self.assertRaises(api.HTTPException):
            api.admit(4000)
        api.admit(90000)
    def test_busy(self):
        with patch.object(api,'pending',2):
            self.assertEqual(self.c.post('/api/chat',json=self.valid).status_code,429)
if __name__=='__main__':
    unittest.main()
