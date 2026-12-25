"""Loopback-only service for fictional learning records. Standard library."""
import argparse
import guide
import sources
import studyfiles
import desktop_agent
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import hmac
import hashlib
import base64
import time
from practice import question,grade
from agents import execute
from urllib.parse import urlsplit
from carry import Book, Conflict, LANG, extract

ROOT = Path(__file__).resolve().parent
def create_server(path, port=0, identities=None):
    book=Book(path)
    signing=secrets.token_bytes(32)
    def receipt(payload):
        body=base64.urlsafe_b64encode(json.dumps(payload,separators=(",",":")).encode()).decode()
        return body+'.'+hmac.new(signing,body.encode(),hashlib.sha256).hexdigest()
    def verify(token,owner):
        if not isinstance(token,str) or len(token)>4096:raise ValueError()
        body,mac=token.split('.')
        if not hmac.compare_digest(mac,hmac.new(signing,body.encode(),hashlib.sha256).hexdigest()):raise ValueError()
        payload=json.loads(base64.urlsafe_b64decode(body))
        if payload['owner']!=owner or payload['expires']<time.time():raise ValueError()
        return payload
    keys=identities or {secrets.token_urlsafe(32):('demo',r) for r in ('owner','tutor','planner')}
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def respond(self,status,value,mime='application/json'):
            raw=json.dumps(value,ensure_ascii=False).encode() if mime=='application/json' else value
            self.send_response(status)
            self.send_header('Content-Type',mime)
            self.send_header('Content-Length',str(len(raw)))
            self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
            self.end_headers()
            self.wfile.write(raw)
        def host_ok(self):
            return self.headers.get('Host') in (f'127.0.0.1:{self.server.server_port}',f'localhost:{self.server.server_port}')
        def do_GET(self):
            if not self.host_ok():return self.respond(403,{'error':'Invalid host'})
            route=urlsplit(self.path).path
            if route in ('/','/app.js','/style.css','/Inter.woff2'):
                file={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/Inter.woff2':'Inter.woff2'}[route]
                mime={'/':'text/html; charset=utf-8','/app.js':'text/javascript','/style.css':'text/css','/Inter.woff2':'font/woff2'}[route]
                return self.respond(200,(ROOT/'web'/file).read_bytes(),mime)
            self.respond(404,{'error':'Not found'})
        def identity(self):
            supplied=self.headers.get('Authorization','')
            for key,identity in keys.items():
                if secrets.compare_digest(supplied,'Bearer '+key):return identity
            return None
        def do_POST(self):
            if not self.host_ok():return self.respond(403,{'error':'Invalid host'})
            identity=self.identity()
            if not identity:return self.respond(401,{'error':'Authentication required'})
            owner,auth=identity
            try:
                length=int(self.headers.get('Content-Length','0'))
                route=urlsplit(self.path).path
                cap=1_410_000 if route=='/api/files/extract' and auth=='owner' else 8192
                if not 0 < length <= cap or self.headers.get('Content-Type')!='application/json':raise ValueError()
                b=json.loads(self.rfile.read(length))
                if not isinstance(b,dict):raise ValueError()
                route=urlsplit(self.path).path
                if route in ('/api/context','/api/agent'):
                    if auth=='owner': return self.respond(403,{'error':'Use a recipient credential'})
                    result=book.packet(owner,auth,b['task'],b.get('budget',128),b.get('once'),grant=b.get('grant'))
                    if route=='/api/agent':result=dict(packet=result,output=execute(auth,b['task'],result))
                else:
                    if auth!='owner':return self.respond(403,{'error':'Owner required'})
                    if route=='/api/state':result=book.state(owner)
                    elif route=='/api/guide':result=guide.ask(b)
                    elif route=='/api/guide/config':result=guide.config()
                    elif route=='/api/desktop/agent':result=desktop_agent.ask(b)
                    elif route=='/api/search':result=sources.acquire(b)
                    elif route=='/api/files/extract':result=studyfiles.isolated_extract(b)
                    elif route=='/api/extract':
                        if not isinstance(b['text'],str) or len(b['text'])>4000:raise ValueError()
                        result=extract(b['text'])
                    elif route=='/api/change':
                        book.change(owner,b['op'],b['field'],b['rev'],b.get('value'),b.get('role'));result=book.state(owner)
                    elif route=='/api/export':result=book.export_memory(owner)
                    elif route=='/api/import':result=book.import_candidates(owner,b['data'])
                    elif route=='/api/grant-once':result=book.issue_once(owner,b['field'],b['role'],b['topic'],b['rev'])
                    elif route=='/api/cancel-once':result=book.cancel_once(owner,b['grant'])
                    elif route=='/api/practice/question':
                        result=question(b['topic'],b.get('index',0))
                    elif route=='/api/practice/grade':
                        result=grade(b['id'],b['selection'],b['assisted'])
                        if type(b['private']) is not bool:raise ValueError()
                        result['receipt']=None
                        if not b['private']:
                            fact=book.state(owner)['facts'].get(result['topic'])
                            if fact:
                                result['receipt']=receipt(dict(owner=owner,field=result['topic'],question=result['question'],
                                    correct=result['correct'],assisted=result['assisted'],rev=fact['rev'],
                                    expires=int(time.time())+900,nonce=secrets.token_urlsafe(16)))
                    elif route=='/api/practice/save':
                        p=verify(b['receipt'],owner)
                        result=book.record_evidence(owner,p['field'],p['question'],p['correct'],p['assisted'],p['rev'],p['nonce'])
                    elif route=='/api/practice/evidence':result=book.evidence(owner)
                    elif route=='/api/practice/approve':
                        result=book.approve_evidence(owner,b['field'],b['rev'],b['expected'])
                    elif route in ('/api/preview','/api/run','/api/agent-run'):
                        result=book.packet(owner,b['role'],b['task'],b.get('budget',128),b.get('once'),preview=route.endswith('preview'),withheld=b.get('withheld'),grant=b.get('grant'))
                        if route=='/api/agent-run':result=dict(packet=result,output=execute(b['role'],b['task'],result))
                    else:return self.respond(404,{'error':'Not found'})
                self.respond(200,result)
            except guide.Unavailable as e:self.respond(503,dict(error=str(e)))
            except Conflict:self.respond(409,{'error':'This record changed. Refresh before editing.'})
            except (KeyError,ValueError,TypeError,AttributeError):self.respond(400,{'error':'Invalid request'})
    server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    return server, keys

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--db',default='private/carryleaf.sqlite')
    ap.add_argument('--port',type=int,default=8765)
    a=ap.parse_args()
    os.umask(0o077)
    Path(a.db).parent.mkdir(parents=True,exist_ok=True)
    server,keys=create_server(a.db,a.port)
    origin=f'http://127.0.0.1:{server.server_port}'
    for token,(owner,role) in keys.items():
        if role=='owner':print(f'Open {origin}/#{token}')
        else: print(f'{role} token: {token}')
    print('Fictional data only. Ctrl+C to stop.',flush=True)
    try: server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
