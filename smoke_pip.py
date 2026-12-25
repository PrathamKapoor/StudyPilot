"""Check guide behavior. Only PIP_LIVE=1 uses one shared demonstration request."""
import os, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from server import create_server
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    server,keys=create_server(Path(folder)/'pip.db')
    threading.Thread(target=server.serve_forever,daemon=True).start()
    key=next(k for k,(_,role) in keys.items() if role=='owner')
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    try:
        for w in [390,1440]:
            p=browser.new_page(viewport={'width':w,'height':850})
            calls=[];errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('request',lambda req:calls.append(req.post_data_json) if req.url.endswith('/api/guide') else None)
            p.goto(f'http://127.0.0.1:{server.server_port}/#{key}')
            p.click('#example');p.click('#pip-toggle');p.check('#pip-watch')
            p.click('#pip-context')
            assert 'AVL' in p.input_value('#pip-message')
            assert not calls
            if os.getenv('SHOTS'):p.screenshot(path=f"{os.environ['SHOTS']}/pip-{w}.png")
            p.click('#pip-close');p.locator('.session input').first.check()
            expect(p.locator('#pip-note')).to_be_visible()
            p.click('#pip-toggle');p.click('#pip-actions button:text-is("Practice")')
            p.check('#private-practice');p.click('#start-practice');p.click('#pip-toggle')
            expect(p.locator('#pip-form')).to_be_hidden()
            p.click('#pip-actions button:text-is("Show hint")')
            expect(p.locator('#hint-text')).to_be_visible()
            assert not calls
            p.uncheck('#private-practice');p.click('#pip-toggle')
            p.fill('#pip-message','Why might a LEFT JOIN give more rows than the left table?')
            p.select_option('#pip-source','demo')
            if w==1440 and os.getenv('PIP_LIVE')=='1':
                p.click('#pip-submit')
                expect(p.locator('#pip-answer')).to_contain_text('PocketAI · 1.7B',timeout=100000)
                print(p.inner_text('#pip-answer'))
                assert set(calls[0])=={'message','source','confirm'} and len(calls)==1
            else:
                # Simulate a local model response and a service failure without consuming quota.
                p.select_option('#pip-source','local')
                p.route('**/api/guide',lambda route:route.fulfill(status=200,json={
                    'reply':'Count each matching row.', 'reference':'A left row appears twice if it has two matches.', 'truncated':False}))
                p.click('#pip-submit')
                expect(p.locator('#pip-answer')).to_contain_text('Count each matching row.')
                expect(p.locator('#pip-answer')).to_contain_text('Course note')
                assert calls[-1]=={'message':'Why might a LEFT JOIN give more rows than the left table?', 'source':'local','confirm':True}
                p.unroute('**/api/guide')
                p.route('**/api/guide',lambda route:route.fulfill(status=503,json={'error':'Model service unavailable.'}))
                p.click('#pip-submit')
                expect(p.locator('#pip-answer')).to_contain_text('Model service unavailable.')
                expect(p.locator('#pip-actions button:text-is("My plan")')).to_be_visible()
            assert not errors,errors
            print('PASS Pip',w,flush=True)
            p.close()
    finally:
        browser.close();server.shutdown();server.server_close()
