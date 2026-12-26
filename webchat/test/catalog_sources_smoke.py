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
    p.goto(url+'/course.html')
    p.locator('#save-progress').evaluate('e=>e.click()')
    p.set_input_files('#chat-upload',dict(name='registry.txt',mimeType='text/plain',buffer=b'XZ873 exam 8 May 2032.'))
    expect(p.locator('#import-results')).to_contain_text('1 of 1')
    def evidence():
     p.locator('#chat-question').evaluate("e=>e.value='XZ873 exam?'")
     p.locator('#study-evidence').evaluate('e=>e.click()')
     return p.locator('#evidence-box')
    evidence().get_by_text('Confirm',exact=True).evaluate('e=>e.click()')
    p.reload()
    expect(p.locator('#chat-files')).to_contain_text('registry.txt',timeout=5000)
    assert 'confirmed' in evidence().text_content()
    p.get_by_text('Unconfirm',exact=True).evaluate('e=>e.click()')
    p.reload()
    assert 'confirmed' not in evidence().text_content()
    print('PASS built-in course source, confirmation and reversal survived restart')

    assert not errors,errors
    browser.close()
    server.shutdown()
