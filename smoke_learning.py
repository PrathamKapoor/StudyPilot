"""Actual browser journeys for learning, review, handoffs and one-time grants."""
import os,tempfile,threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from server import create_server
from carry import Book
with tempfile.TemporaryDirectory() as folder:
    for width in [390,1440]:
        path=Path(folder)/f'demo{width}.sqlite'
        server,keys=create_server(path)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        token=next(k for k,(_,r) in keys.items() if r=='owner')
        try:
            with sync_playwright() as pw:
                b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
                p=b.new_page(viewport={'width':width,'height':950})
                errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
                p.goto(f'http://127.0.0.1:{server.server_port}/#{token}')
                p.click('[data-tab=desk]');p.get_by_text('No saved facts yet.',exact=False).wait_for()
                p.click('#sample');p.click('#review');p.wait_for_selector('.proposal')
                for _ in range(3):p.get_by_role('button',name='Approve',exact=True).first.click();expect(p.locator('.fact')).to_have_count(_+1)
                p.click('#open-grant');p.select_option('#grant-field','AVL rotations');p.select_option('#grant-role','planner')
                p.click('#create-grant');p.locator('#grant-token').wait_for()
                p.click('#try-grant');p.locator('.app').last.wait_for()
                assert 'guided example' in p.locator('.app').last.locator('pre').text_content()
                p.locator('.app').last.get_by_text('Run fresh request').click()
                p.get_by_text('Next activity: guided example',exact=True).wait_for()
                p.locator('.app').last.get_by_text('Run fresh request').click()
                p.get_by_text('No topic action available.',exact=False).wait_for()
                p.click('[data-tab=desk]');p.get_by_role('button',name='Share AVL rotations planner',exact=True).click()
                p.click('[data-tab=practice]');p.click('#start-practice')
                for i in range(3):
                    p.locator('.answer-option').nth(i).click();p.click('#check-answer')
                    p.get_by_text('Correct.',exact=True).wait_for();p.click('#save-evidence')
                    p.get_by_text(f'{i+1} / {i+1} distinct unaided questions correct',exact=False).wait_for()
                    if i<2:p.click('#next-question')
                p.get_by_text('Suggested memory: ready',exact=True).wait_for()
                assert Book(path).state('demo')['facts']['AVL rotations']['value']=='needs practice'
                p.get_by_role('button',name='Approve recommendation').click()
                p.get_by_text('Approved.',exact=False).wait_for()
                assert Book(path).state('demo')['facts']['AVL rotations']['value']=='ready'
                if os.environ.get('SHOTS'):p.screenshot(path=f"{os.environ['SHOTS']}/practice-{width}.png",full_page=True)
                p.check('#private-practice');p.click('#start-practice');p.locator('.answer-option').first.click();p.click('#check-answer')
                p.get_by_text('Nothing has been recorded.',exact=False).wait_for()
                assert p.locator('#save-evidence').is_hidden()
                assert Book(path).evidence('demo')['AVL rotations']['attempts']==3
                p.click('[data-tab=handoff]');p.locator('.app').last.wait_for()
                assert 'challenge' in p.locator('.app').last.locator('pre').text_content()
                p.select_option('#withhold','AVL rotations');p.click('#compare')
                expect(p.locator(".app pre").nth(1)).to_have_text("{}")
                assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
                assert not errors,errors
                b.close();print('PASS learning flow',width,flush=True)
        finally:server.shutdown();server.server_close()
