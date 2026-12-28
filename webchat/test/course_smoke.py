"""Course workflow acceptance tests at mobile and desktop viewport sizes."""
from student_gateway_fixture import PATH as INFERENCE, send as gateway_reply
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
            page.route(INFERENCE,lambda r:(sent.append(r.request.post_data_json),gateway_reply(r,'Study and review daily.')))
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html')
            expect(page.locator('#course-title')).to_have_text('Data structures & algorithms');expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000);expect(page.locator('link[rel=icon]')).to_have_attribute('href','/assets/pip-icon.png')
            if os.getenv('CHAT_SHOT'):page.screenshot(path=f'/tmp/studypilot-course-{width}.png')
            def nav(name):page.click(('#mobile-' if width==390 else '#nav-')+name)
            nav('catalog');expect(page.locator('.catalog-card')).to_have_count(13)
            expect(page.locator('.catalog-card').get_by_role('heading', name='Marine Ecology')).to_be_visible()
            page.locator('.catalog-card').filter(has_text='Python programming').get_by_role('button').click()
            expect(page.locator('#course-title')).to_have_text('Python programming');page.click('#start-quiz')
            page.locator('#quiz-options input[value=choice-0]').check();page.click('#submit-answer');expect(page.locator('#quiz-feedback')).to_contain_text('Not quite')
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
            page.locator('#plan-view .plan-assistant').evaluate('(e)=>e.open=true')
            page.click('#prepare-plan')
            expect(page.locator('#plan-prompt')).to_have_value(__import__('re').compile('.*Python programming.*'))
            assert not sent
            page.click('#ai-plan')
            expect(page.locator('#ai-plan-result')).to_contain_text('Study and review daily.')
            assert len(sent)==1 and set(sent[0]['input'])=={'question'}
            page.route(INFERENCE,lambda r:gateway_reply(r,'Partial suggestion',error='Incomplete reply.'))
            page.click('#ai-plan')
            expect(page.locator('#plan-status')).to_contain_text('Incomplete reply')
            expect(page.locator('#ai-plan-result')).to_be_empty()
            page.click('#tab-review');expect(page.locator('#review-list')).to_contain_text('Values and variables');page.locator('#review-list button').first.click()
            page.click('#start-quiz');page.locator('#quiz-options input[value=choice-1]').check();page.click('#submit-answer');expect(page.locator('#quiz-feedback')).to_contain_text('Correct');expect(page.locator('#progress-text')).to_have_text('25%')
            page.click('#next-lesson');expect(page.locator('#lesson-title')).to_have_text('Branching and loops')
            nav('teacher');page.fill('#teacher-title','Operating Systems');page.fill('#teacher-description','Original test course')
            lesson=page.locator('.teacher-lesson').first
            vals={'module':'Processes','title':'Scheduling','minutes':'20','objective':'Compare scheduling','body':'A scheduler selects a ready process.','example':'Round robin shares CPU time.','question':'Which method uses time slices?','choice0':'Round robin','choice1':'Strict FIFO','choice2':'Sorting','choice3':'Hashing','explanation':'Round robin uses time slices.'}
            for key,value in vals.items():lesson.locator(f'[name="{key}"]').fill(value)
            with page.expect_download() as dl:page.click('#export-course')
            path=Path(tmp)/f'course-{width}.json';dl.value.save_as(path);assert json.loads(path.read_text())['title']=='Operating Systems'
            page.locator('#teacher-course button[type=submit]').click();expect(page.locator('#course-title')).to_have_text('Operating Systems')
            nav('catalog');page.locator('#import-course').set_input_files(path);expect(page.locator('#course-title')).to_have_text('Operating Systems')
            page.click('#tab-syllabus');expect(page.locator('#syllabus-outline')).to_contain_text('Scheduling');page.get_by_text('Local data preferences',exact=True).click();page.check('#save-progress')
            page.reload();expect(page.locator('#course-title')).to_have_text('Operating Systems')
            page.click('#tab-syllabus')
            if not page.locator('#erase-progress').is_visible():
                page.get_by_text('Local data preferences',exact=True).click()
            page.once('dialog',lambda dialog:dialog.accept());page.click('#erase-progress');expect(page.locator('#course-title')).to_have_text('Data structures & algorithms')
            assert page.evaluate("!localStorage.getItem('studypilot-courses-v1')")
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html?subject=quantum');expect(page.locator('#course-title')).to_have_text('Quantum computing foundations')
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html?view=teacher');expect(page.locator('#teacher-view')).to_be_visible()
            page.goto(f'http://127.0.0.1:{server.server_port}/course.html?view=catalog');expect(page.locator('#catalog-view')).to_be_visible()
            assert not errors,errors
            print('PASS course selection, assessment, scheduling, AI draft, teacher authoring, import/export, progress retention, favicon, Pip',width,flush=True);page.close()
        browser.close()
finally:server.shutdown();server.server_close()
