"""Focus, file grounding and web search workflow. External requests are simulated."""
import os, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from server import create_server

with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    server,keys=create_server(Path(folder)/'work.db')
    threading.Thread(target=server.serve_forever,daemon=True).start()
    key=next(k for k,(_,role) in keys.items() if role=='owner')
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    try:
        for width in [390,1440]:
            p=browser.new_page(viewport={"width":width,"height":850})
            faults=[];calls=[]
            p.on('pageerror',lambda e:faults.append(str(e)))
            p.on('request',lambda req:calls.append(req.post_data_json) if req.url.endswith(('/api/guide','/api/search','/api/files/extract')) else None)
            p.goto(f'http://127.0.0.1:{server.server_port}/#{key}')
            expect(p.get_by_text('StudyPilot',exact=True).first).to_be_visible()
            p.click('#example');p.click('[data-tab=focus]');p.click('#focus-from-plan')
            expect(p.locator('#focus-topic')).to_have_value('AVL rotations')
            p.click('#focus-start')
            p.wait_for_timeout(1350)
            expect(p.locator('#focus-clock')).not_to_have_text('00:00')
            p.click('#focus-pause');expect(p.locator('#focus-state')).to_contain_text('Paused')
            p.select_option('#focus-rating','hard');p.click('#focus-finish')
            expect(p.locator('#focus-history')).to_contain_text('Hard')
            p.click('#pip-toggle');expect(p.locator('#pip-tip')).to_contain_text('felt hard')
            p.click('#pip-context');expect(p.locator('#pip-message')).to_have_value(__import__('re').compile('.*Difficulty: hard.*'))
            p.click('#pip-close')
            p.click('#focus-adjust')
            expect(p.locator('#adaptive-plan')).to_be_checked()
            p.click('#make')
            expect(p.locator('#agenda')).to_contain_text('difficulty-aware')
            weights=p.locator('#agenda .session').evaluate_all("(rows) => rows.reduce((acc,r)=>{let t=r.querySelector('span').childNodes[0].textContent; acc[t]=(acc[t]||0)+parseInt(r.querySelector('strong').textContent); return acc}, {})")
            assert weights["AVL rotations"]>weights["B-trees"],weights
            assert sum(weights.values())==75,weights
            p.click('[data-tab=files]')
            p.locator('#study-files').set_input_files({"name":"lecture.md","mimeType":"text/markdown","buffer":b"Database notes\nLEFT JOIN preserves unmatched left rows.\nMore notes"})
            expect(p.locator('#file-list')).to_contain_text('lecture.md')
            p.fill('#file-query','LEFT JOIN');p.locator('#file-search button').click()
            expect(p.locator('#file-results')).to_contain_text('lecture.md')
            p.locator('#file-results button').first.click()
            expect(p.locator('#pip-message')).to_have_value(__import__('re').compile('.*Source: lecture.md.*',__import__('re').S))
            assert calls==[]
            p.click('#pip-research summary');p.fill('#pip-query','SQL joins')
            p.route('**/api/search',lambda route:route.fulfill(status=200,json={"provider":"Wikipedia","results":[{"title":"Join (SQL)","url":"https://en.wikipedia.org/?curid=123","snippet":"A join combines rows."}]}))
            p.locator('#pip-search button[type=submit]').click()
            expect(p.locator('#pip-search-results')).to_contain_text('Join (SQL)')
            assert calls==[{"query":"SQL joins","provider":"wiki","confirm":True}]
            p.click('#pip-close');p.click('[data-tab=practice]');p.check('#private-practice');p.click('#pip-toggle')
            expect(p.locator('#pip-research')).to_be_hidden()
            expect(p.locator('#pip-form')).to_be_hidden()
            assert faults==[],faults
            p.close();print('PASS study workspace',width,flush=True)
    finally:
        browser.close();server.shutdown();server.server_close()
