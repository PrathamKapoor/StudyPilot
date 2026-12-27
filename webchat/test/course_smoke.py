"""Course workflow acceptance tests at mobile and desktop viewport sizes."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os,json,tempfile
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT/'public'),**kw)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=server.serve_forever,daemon=True).start()
try:
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
        for width in (390,1440):
            page=browser.new_page(viewport={'width':width,'height':900},accept_downloads=True);errors=[];sent=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_default_timeout(10000)
            page.route('**/api/chat',lambda r:(sent.append(r.request.post_data_json),r.fulfill(status=200,content_type='text/event-stream',body='data: {"event":"text","text":"Study and review daily."}\n\ndata: {"event":"done","finish":"stop"}\n\n')))
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html')
            expect(page.locator('#course-title')).to_have_text('Data structures & algorithms');expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000);expect(page.locator('link[rel=icon]')).to_have_attribute('href','/assets/pip-icon.png')
            if os.getenv('CHAT_SHOT'):page.screenshot(path=f'/tmp/studypilot-course-{width}.png')
            def nav(name):page.click(('#mobile-' if width==390 else '#nav-')+name)
            nav('catalog');expect(page.locator('.catalog-card')).to_have_count(4);page.locator('.catalog-card').filter(has_text='Python programming').get_by_role('button').click()
            expect(page.locator('#course-title')).to_have_text('Python programming');page.click('#start-quiz')
            page.locator('#quiz-options input').nth(0).check();page.click('#submit-answer');expect(page.locator('#quiz-feedback')).to_contain_text('Not quite')
            page.click('#tab-plan')
            expect(page.locator('#schedule')).to_contain_text('Review')
            page.select_option('#daily-budget','20')
            parts=page.locator('#schedule button').filter(has_text='Branching and loops')
            expect(parts).to_have_count(2)
            expect(parts.nth(0)).to_contain_text('Part 1 of 2 · 20 min')
            expect(parts.nth(1)).to_contain_text('Part 2 of 2 · 5 min')
            assert all(int(t.split()[0]) <= 20 for t in page.locator('#schedule header span').all_text_contents())
            parts.nth(1).click()
            expect(page.locator('#lesson-title')).to_have_text('Branching and loops')
            page.click('#tab-plan')
            page.select_option('#daily-budget','60')
            expect(page.locator('#schedule')).to_contain_text('Day 1')
            expect(parts).to_have_count(1)
            page.locator('#plan-view .plan-assistant').filter(has=page.locator('#plan-goal')).evaluate('(e)=>e.open=true');page.fill('#plan-goal','Midterm');page.click('#prepare-plan');expect(page.locator('#plan-prompt')).to_have_value(__import__('re').compile('.*Python programming.*Midterm.*'));assert not sent
            page.click('#ai-plan');expect(page.locator('#ai-plan-result')).to_contain_text('Study and review daily.');assert len(sent)==1 and sent[0]['confirm']
            page.route('**/api/chat',lambda r:r.fulfill(status=200,content_type='text/event-stream',body='data: {"event":"text","text":"Partial suggestion"}\n\ndata: {"event":"error","message":"private"}\n\n'))
            page.click('#ai-plan')
            expect(page.locator('#plan-status')).to_contain_text('No complete suggestion')
            expect(page.locator('#ai-plan-result')).to_be_empty()
            # Separate optional API: exact reviewed payload, no automatic schedule change.
            router_sent=[]
            def router_mock(route):
                payload=route.request.post_data_json
                router_sent.append(payload)
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'draft':{'order':[t['id'] for t in router_outline['topics']],'advice':'Practise recall daily.'},'model':'nvidia/nemotron-3.5-super-vl-120b-a12b'}))
            page.route('**/api/planner',router_mock)
            page.locator('#plan-view .plan-assistant').filter(has=page.locator('#router-access')).evaluate('(e)=>e.open=true')
            page.fill('#router-access','test-access-code')
            page.click('#router-send');expect(page.locator('#router-status')).to_contain_text('Prepare and review')
            assert not router_sent
            page.click('#router-prepare');expect(page.locator('#router-payload')).to_have_value(__import__('re').compile('.*Python programming.*',__import__('re').S))
            router_outline=json.loads(page.locator('#router-payload').input_value());page.click('#router-send');expect(page.locator('#router-result')).to_contain_text('Practise recall daily.')
            assert len(router_sent)==1 and router_sent[0]['confirm'] and set(router_sent[0])=={'confirm','courseId'}
            expect(page.locator('#router-access')).to_have_value('')
            page.click('#tab-review');expect(page.locator('#review-list')).to_contain_text('Values and variables');page.locator('#review-list button').first.click()
            page.click('#start-quiz');page.locator('#quiz-options input').nth(1).check();page.click('#submit-answer');expect(page.locator('#quiz-feedback')).to_contain_text('Correct');expect(page.locator('#progress-text')).to_have_text('25%')
            page.click('#next-lesson');expect(page.locator('#lesson-title')).to_have_text('Branching and loops')
            nav('teacher');page.fill('#teacher-title','Operating Systems');page.fill('#teacher-description','Original test course')
            lesson=page.locator('.teacher-lesson').first
            vals={'module':'Processes','title':'Scheduling','minutes':'20','objective':'Compare scheduling','body':'A scheduler selects a ready process.','example':'Round robin shares CPU time.','question':'Which method uses time slices?','choice0':'Round robin','choice1':'Strict FIFO','choice2':'Sorting','choice3':'Hashing','explanation':'Round robin uses time slices.'}
            for key,value in vals.items():lesson.locator(f'[name="{key}"]').fill(value)
            with page.expect_download() as dl:page.click('#export-course')
            path=Path(tmp)/f'course-{width}.json';dl.value.save_as(path);assert json.loads(path.read_text())['title']=='Operating Systems'
            page.locator('#teacher-course button[type=submit]').click();expect(page.locator('#course-title')).to_have_text('Operating Systems')
            nav('catalog');page.locator('#import-course').set_input_files(path);expect(page.locator('#course-title')).to_have_text('Operating Systems')
            page.click('#tab-syllabus');expect(page.locator('#syllabus-outline')).to_contain_text('Scheduling');page.locator('#syllabus-view details').evaluate('(e)=>e.open=true');page.check('#save-progress')
            page.reload();expect(page.locator('#course-title')).to_have_text('Operating Systems')
            page.click('#tab-syllabus');page.locator('#syllabus-view details').evaluate('(e)=>e.open=true');page.once('dialog',lambda dialog:dialog.accept());page.click('#erase-progress');expect(page.locator('#course-title')).to_have_text('Data structures & algorithms')
            assert page.evaluate("!localStorage.getItem('studypilot-courses-v1')")
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html?subject=quantum');expect(page.locator('#course-title')).to_have_text('Quantum computing foundations')
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html?view=teacher');expect(page.locator('#teacher-view')).to_be_visible()
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html?view=catalog');expect(page.locator('#catalog-view')).to_be_visible()
            assert not errors,errors
            print('PASS course selection, assessment, scheduling, AI draft, teacher authoring, import/export, progress retention, favicon, Pip',width,flush=True);page.close()
        browser.close()
finally:server.shutdown();server.server_close()
