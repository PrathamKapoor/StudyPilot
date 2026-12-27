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
    def signin(id):
     account['user']={'name':'Demo '+id,'id':id}
     p.goto(url+'/auth.html')
     p.get_by_role('button',name='Save and open workspace').click()
     p.wait_for_url('**/study.html')
    def logout(route):
     account['user']=None
     route.fulfill(json={'ok':True})
    p.context.route('**/api/web-auth?action=session',lambda r:r.fulfill(json=account))
    p.context.route('**/api/web-auth?action=logout',logout)
    p.context.on('dialog',lambda d:d.accept())
    p.evaluate("localStorage.setItem('studypilot-courses-v1',JSON.stringify({custom:[],last:Date.now(),progress:{},budget:60}))")
    signin('A')
    p.goto(url+'/course.html')
    p.locator('#save-progress').evaluate('e=>e.click()')
    key=p.evaluate("Object.keys(localStorage).find(k=>k.startsWith('studypilot-courses-v1:account-'))")
    assert key and key.endswith('A')
    with p.expect_popup() as opened:p.evaluate("window.open('/course.html');undefined")
    old=opened.value
    expect(old.locator('#save-progress')).to_be_checked()
    p.locator('#erase-progress').evaluate('e=>e.click()')
    expect(old.locator('#save-progress')).not_to_be_checked()
    old.locator('#continue-study').evaluate('e=>e.click()')
    assert not old.evaluate('k=>localStorage.getItem(k)',key)
    print('PASS concurrent deletion')
    p.locator('#save-progress').evaluate('e=>e.click()')
    p.goto(url+'/auth.html?account=1')
    p.locator('#auth-logout').click()
    p.wait_for_url('**/auth.html')
    old.wait_for_url('**/auth.html?error=session',timeout=5000)
    signin('B')
    p.goto(url+'/course.html')
    expect(p.locator('#save-progress')).not_to_be_checked()
    assert p.evaluate('k=>!!localStorage.getItem(k)',key)
    p.locator('#save-progress').evaluate('e=>e.click()')
    assert p.evaluate("Object.keys(localStorage).some(k=>k.endsWith(':account-B')&&k.startsWith('studypilot-courses'))")
    print('PASS A signout, old tab sealed, B separate, legacy ignored')

    p.reload()
    expect(p.locator('#save-progress')).to_be_checked()
    session='**/api/web-auth?action=session'
    context.route(session,lambda r:r.fulfill(status=503,json={'error':'offline'}))
    p.reload()
    expect(p.locator('#save-progress')).not_to_be_visible()
    expect(p.get_by_role('button',name='Retry session check')).to_be_visible()
    context.unroute(session)
    context.route(session,lambda r:r.fulfill(json=account))
    p.get_by_role('button',name='Retry session check').click()
    expect(p.locator('#save-progress')).to_be_checked()
    assert p.url.endswith('/course.html')
    account['user']=None
    p.reload()
    p.wait_for_url('**/auth.html?error=session')
    expect(p.locator('#auth-message')).to_contain_text('session expired')
    for code, notice in [('cancelled','cancelled'),('expired','attempt expired')]:
        p.goto(url+'/auth.html?error='+code)
        expect(p.locator('#auth-message')).to_contain_text(notice)
    assert p.evaluate('k=>!!localStorage.getItem(k)',key)
    print('PASS session restore, offline lock, recovery, revocation and callback error states')

    assert not errors,errors
    browser.close()
    server.shutdown()
