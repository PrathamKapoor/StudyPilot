"""Offline browser regression with a real course handoff and a fixed local clock."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
HEADERS = json.loads((ROOT / 'vercel.json').read_text())['headers'][0]['headers']


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for header in HEADERS:
            self.send_header(header['key'], header['value'])
        super().end_headers()

    def log_message(self, *_):
        pass


def source(name, text):
    return {'name': name, 'mimeType': 'text/plain', 'buffer': text.encode()}


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT / 'public')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context(timezone_id='Asia/Kolkata')
    url=f'http://127.0.0.1:{server.server_port}'
    context.route('**/api/**', lambda r:r.abort())
    p=context.new_page()
    p.set_default_timeout(8000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url+'/study.html')
    account={'user':None}
    p.context.route('**/api/web-auth?action=session',lambda r:r.fulfill(json=account))
    p.goto(url+'/auth.html')
    p.get_by_role('button',name='Continue as guest').click()
    p.wait_for_url('**/study.html')
    p.goto(url+'/course.html')
    p.locator('#save-progress').evaluate('e=>e.click()')
    assert p.evaluate("Object.keys(localStorage).some(k=>k.startsWith('studypilot-courses-v1:guest-'))")
    account['user']={'id':'synthetic-upgrade','name':'Demo'}
    prompts=[]
    def choose(d):
     prompts.append(d.message)
     d.accept()
    p.on('dialog',choose)
    p.goto(url+'/auth.html')
    p.get_by_role('button',name='Save and open workspace').click()
    p.wait_for_url('**/study.html')
    assert len(prompts)==1 and 'guest' in prompts[0]
    p.goto(url+'/course.html')
    expect(p.locator('#save-progress')).to_be_checked()
    assert not p.evaluate("Object.keys(localStorage).some(k=>k.startsWith('studypilot-courses-v1:guest-'))")
    print('PASS guest opted-in move to empty account only')

    assert not errors,errors
    browser.close()
    server.shutdown()
