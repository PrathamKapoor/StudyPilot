"""Actual Electron app, native IPC, local service, WebGL. Uses a temporary course folder."""
import os, pathlib, socket, subprocess, tempfile, time, urllib.request, sys, zipfile
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    folder=pathlib.Path(tmp)/'course';folder.mkdir()
    (folder/'lecture.md').write_text('AVL rotation: check child balance.\nRecall the rule.',encoding='utf8')
    (folder/'AGENTS.md').write_text('Use plain English.',encoding='utf8')
    (folder/'.env').write_text('private',encoding='utf8')
    with zipfile.ZipFile(folder/'sample.docx','w') as z:
        z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>StudyPilot document test</w:t></w:r></w:p></w:body></w:document>')
    with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
    env={**os.environ,'STUDYPILOT_DESKTOP_TEST':'1','STUDYPILOT_TEST_LEGACY':'1','STUDYPILOT_TEST_WORKSPACE':str(folder)}
    executable=os.environ.get('ELECTRON',str(ROOT/('node_modules/electron/dist/electron.exe' if sys.platform=='win32' else 'node_modules/electron/dist/electron')))
    args=[executable]
    if not os.getenv('PILOT_PACKAGED'):args.append(str(ROOT))
    if sys.platform!='win32':args.extend(['--ozone-platform=headless','--disable-dev-shm-usage'])
    args.extend(['--enable-unsafe-swiftshader','--use-angle=swiftshader',f'--remote-debugging-port={port}',f'--user-data-dir={tmp}/profile'])
    with open(pathlib.Path(tmp)/'electron.log','w') as log:
        proc=subprocess.Popen(args,env=env,stdout=log,stderr=log)
        try:
            for _ in range(80):
                try:urllib.request.urlopen(f'http://127.0.0.1:{port}/json/version',timeout=.3).close();break
                except Exception:time.sleep(.25)
            else:raise RuntimeError('Electron CDP not available')
            with sync_playwright() as pw:
                browser=pw.chromium.connect_over_cdp(f'http://127.0.0.1:{port}')
                ctx=browser.contexts[0];page=ctx.pages[0] if ctx.pages else ctx.wait_for_event('page',timeout=15000)
                faults=[];page.on('pageerror',lambda e:faults.append(str(e)))
                page.on('console',lambda m: print('CONSOLE',m.type,m.text[:300],flush=True) if m.type in ('error','warning') else None)
                page.wait_for_url('studypilot://app/desktop/index.html',timeout=20000)
                page.wait_for_load_state('domcontentloaded')
                page.set_viewport_size({'width':1440,'height':900})
                expect(page.locator('#backend-status')).to_contain_text('Local service ready',timeout=20000)
                expect(page.locator('#files')).to_contain_text('lecture.md')
                assert '.env' not in page.inner_text('#files')
                expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000)
                if os.getenv('PILOT_HERO_SCREENSHOT'):page.screenshot(path=os.environ['PILOT_HERO_SCREENSHOT'])
                page.locator('#wardrobe summary').click()
                page.select_option('#pip-hat','grad');page.select_option('#pip-glasses','sun')
                expect(page.locator('#pip-canvas')).to_have_attribute('data-hat','grad')
                expect(page.locator('#pip-canvas')).to_have_attribute('data-glasses','sun')
                page.select_option('#pip-language','hi');expect(page.locator('#pip-speech')).to_have_text(__import__('re').compile('[\u0900-\u097F]+.*'))
                page.select_option('#pip-language','en');page.click('#check-progress')
                expect(page.locator('#message')).to_contain_text('saved attempts')
                if os.getenv('PILOT_WARDROBE_SCREENSHOT'):page.screenshot(path=os.environ['PILOT_WARDROBE_SCREENSHOT'])
                page.locator('#wardrobe summary').click()
                page.locator('.file').filter(has_text='lecture.md').click()
                expect(page.locator('#file-text')).to_contain_text('AVL rotation')
                page.locator('.file').filter(has_text='sample.docx').click()
                expect(page.locator('#file-text')).to_contain_text('StudyPilot document test',timeout=20000)
                page.locator('.file').filter(has_text='lecture.md').click()
                expect(page.locator('#file-text')).to_contain_text('AVL rotation')
                assert page.evaluate("typeof require === 'undefined' && typeof process === 'undefined'")
                page.fill('#task','AVL rotation');expect(page.locator('#pip-canvas')).to_have_attribute('data-emotion','listening');page.click('#find-notes')
                expect(page.locator('#results')).to_contain_text('lecture.md')
                page.locator('#results button:text-is("Add passage")').first.click()
                expect(page.locator('#prompt')).to_have_value(__import__('re').compile('.*Source: lecture.md.*',__import__('re').S))
                page.click('#edit-file');expect(page.locator('#note-body')).to_have_value(__import__('re').compile('AVL rotation.*',__import__('re').S))
                result=page.evaluate("async()=>{try{await window.pilot.readFile('../outside.txt');return false}catch{return true}}")
                assert result
                assert page.evaluate("async()=>{try{await window.pilot.askModel({message:'-----BEGIN PRIVATE KEY-----',source:'demo',tier:'1.7b',mode:'answer',confirm:true});return false}catch{return true}}")
                assert page.evaluate("async()=>{try{await fetch('https://example.org');return false}catch{return true}}")
                page.click('#quick-plan')
                page.fill('#plan-topics','AVL, 3\nHashing, 1');page.fill('#plan-minutes','30');page.click('#allocate-plan')
                expect(page.locator('#plan-result')).to_contain_text('AVL · 18 min',timeout=15000)
                expect(page.locator('#plan-result')).to_contain_text('Hashing · 12 min')
                if os.getenv('PILOT_SCREENSHOT'):page.screenshot(path=os.environ['PILOT_SCREENSHOT'])
                page.click('#forget-folder')
                expect(page.locator('#folder-label')).to_have_text('No folder selected')
                assert page.evaluate("async()=>{try{await window.pilot.readFile('lecture.md');return false}catch{return true}}")
                assert not faults,faults
                print('PASS native Electron launch, IPC, local services, file search, editor, traversal denial, WebGL and plan',flush=True)
                print(page.inner_text('#plan-result'),flush=True)
        finally:
            if sys.platform=='win32':
                subprocess.run(['taskkill','/PID',str(proc.pid),'/T','/F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=False)
            else:proc.terminate()
            try:proc.wait(timeout=5)
            except subprocess.TimeoutExpired:proc.kill()
