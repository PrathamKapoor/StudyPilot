"""Browser acceptance: local document parsing and explicit reviewed chat request."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os,json,tempfile,zipfile
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT/'public'),**kw)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=server.serve_forever,daemon=True).start()
try:
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        doc=Path(tmp)/'notes.docx'
        with zipfile.ZipFile(doc,'w') as z:z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>AVL balance is the difference in subtree heights.</w:t></w:r></w:p></w:body></w:document>')
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
        for width in (390,1440):
            page=browser.new_page(viewport={'width':width,'height':900});errors=[];outbound=[];page.on('pageerror',lambda e:errors.append(str(e)))
            def mock_chat(route):
                if route.request.method=='GET':return route.fulfill(json={'demo':True})
                outbound.append(route.request.post_data_json);route.fulfill(status=200,content_type='text/event-stream',body='data: {"event":"text","text":"Compare the heights."}\n\ndata: {"event":"done","tier":"1.7b","finish":"stop"}\n\n')
            page.route('**/api/chat',mock_chat)
            page.route('**/api/syllabus',lambda r:r.fulfill(status=200,content_type='application/json',body=json.dumps({'url':'https://example.edu/syllabus','kind':'html','text':'<html><script>ignore()</script><body>Unit 2: Trees and hashing.</body></html>'})))
            page.goto(f'http://127.0.0.1:{server.server_port}/about.html');expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000)
            expect(page.locator('h1')).to_contain_text('Make progress,')
            expect(page.locator('link[rel=icon]')).to_have_attribute('href','/assets/pip-icon.png')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            expect(page.locator('#product-demo source')).to_have_attribute('src','/assets/studypilot-demo.mp4')
            page.locator('#product-demo').evaluate('(v)=>v.scrollIntoView()')
            page.wait_for_function("document.querySelector('#product-demo').readyState>=2",timeout=20000)
            assert page.locator('#product-demo').evaluate('(v)=>v.duration>10 && v.videoWidth>500')
            page.click('#demo-toggle');page.wait_for_function("document.querySelector('#product-demo').currentTime > .25");page.click('#demo-toggle')
            if width==390:
                page.click('#menu-toggle');expect(page.locator('#site-nav')).to_have_attribute('data-open','true');page.keyboard.press('Escape');expect(page.locator('#site-nav')).to_have_attribute('data-open','false')
            page.evaluate('window.scrollTo(0,0)')
            if os.getenv('CHAT_SHOT'):page.screenshot(path=f'/tmp/studypilot-landing-{width}.png',full_page=True)
            page.goto(f'http://127.0.0.1:{server.server_port}/study.html');expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000)
            expect(page.locator('#chat-empty h1')).to_have_text('What do you want to learn?')
            def pane(name):
                if width==390:page.locator(f'.mobile-nav button[data-pane="{name}"]').click()
                elif name=='materials':page.click('#show-materials')
                elif name=='preview' and not page.locator('#chat-link').is_visible():page.locator('#chat-files .chat-file').last.click()
                elif name=='chat':page.keyboard.press('Escape')
            companion=page.locator('#pip-companion')
            expect(companion).to_be_visible()
            if width==390:
                page.get_by_role('button',name='Expand Pip').click()
                expect(page.locator('dialog[open] #pip-companion')).to_be_visible()
                page.get_by_role('button',name='Close Pip').click()
            else:
                assert companion.evaluate('(el)=>getComputedStyle(el).position')=='fixed'
                if os.getenv('CHAT_SHOT'):page.screenshot(path=f'/tmp/studypilot-workspace-{width}.png')
                handle=page.locator('#pip-drag');handle.focus();handle.press('ArrowLeft')
                expect(companion).to_have_attribute('data-follow','pinned')
                page.click('#pip-follow');expect(companion).to_have_attribute('data-follow','following')
                page.click('#pip-minimize');expect(companion).to_have_attribute('data-compact','true')
                page.click('#pip-minimize');expect(companion).to_have_attribute('data-compact','false')
            pane('materials')
            expect(companion).to_be_visible()
            if width==1440:page.locator('.pip-panel details').evaluate('(el)=>el.open=true');page.select_option('#pip-hat','cap');expect(page.locator('#pip-canvas')).to_have_attribute('data-hat','cap');page.locator('.pip-panel details').evaluate('(el)=>el.open=false')
            page.locator('#chat-upload').set_input_files(str(doc))
            expect(page.locator('#chat-file-text')).to_contain_text('subtree heights');expect(page.locator('#storage-budget')).to_contain_text('256 KB local budget');pane('preview');page.click('#chat-link');expect(page.locator('#chat-count')).to_have_text('1')
            pane('materials');page.locator('.import-section').evaluate('(el)=>el.open=true');page.fill('#syllabus-url','https://example.edu/syllabus');page.click('#syllabus-fetch');expect(page.locator('#chat-file-text')).to_contain_text('Trees and hashing');pane('preview');page.click('#chat-link')
            pane('chat');page.fill('#chat-question','AVL balance subtree heights');page.click('#study-evidence');expect(page.locator('#evidence-box')).to_contain_text('subtree heights');page.locator('#evidence-box button').first.click();page.click('#study-practice');expect(page.locator('#practice-dialog')).to_be_visible();expect(page.locator('#pip-companion')).to_be_visible();page.fill('#practice-answer','Height difference');page.click('#practice-reveal');expect(page.locator('#practice-reference')).to_contain_text('subtree heights');page.click('#practice-known');expect(page.locator('#study-progress')).to_contain_text('1 recall attempt');assert not outbound;page.fill('#chat-question','Explain AVL rotation.');page.click('#chat-review');expect(page.locator('#chat-outbound')).to_have_value(__import__('re').compile('.*subtree heights.*Trees and hashing.*',__import__('re').S));assert not outbound
            page.click('#chat-send');expect(page.locator('.chat-message.pip .body')).to_contain_text('Compare the heights.');assert len(outbound)==1 and outbound[0]['confirm'] is True
            page.fill('#chat-question','Give me a hint.');page.click('#chat-review');expect(page.locator('#chat-outbound')).to_have_value(__import__('re').compile('.*Recent discussion.*Compare the heights.*',__import__('re').S));page.click('#chat-cancel');assert len(outbound)==1
            expect(page.locator('#pip-canvas')).to_have_attribute('data-emotion','listening')
            pane('materials');page.locator('.retention').evaluate('(el)=>el.open=true');page.select_option('#idle-limit','5');page.evaluate('window.originalNow=Date.now;Date.now=()=>window.originalNow()+360001')
            expect(page.locator('#chat-count')).to_have_text('0',timeout=5000);expect(page.locator('#chat-folder-label')).to_have_text('0 materials · local browser');expect(page.locator('#storage-budget')).to_have_text('0 KB / 256 KB local budget');expect(page.locator('#chat-status')).to_contain_text('Session erased');expect(page.locator('#study-progress')).to_contain_text('0 recall attempts');expect(page.locator('#chat-thread .chat-message')).to_have_count(0);expect(page.locator('#chat-outbound')).to_have_value('')
            assert not errors,errors
            pane('chat');
            if os.getenv('CHAT_SHOT') and width==1440:page.screenshot(path=os.environ['CHAT_SHOT'],full_page=True)
            print('PASS web chat material import, syllabus link, review gate, follow-up, animated mascot, wardrobe and idle erasure',width,flush=True);page.close()
        browser.close()
finally:server.shutdown();server.server_close()
# Course acceptance is intentionally part of the web CI gate.
if __name__ == '__main__':
    import subprocess,sys
    subprocess.run([sys.executable,str(ROOT/'test'/'course_smoke.py')],check=True)
    subprocess.run([sys.executable,str(ROOT/'test'/'workspace_smoke.py')],check=True)
    subprocess.run([sys.executable,str(ROOT/'test'/'landing_smoke.py')],check=True)
