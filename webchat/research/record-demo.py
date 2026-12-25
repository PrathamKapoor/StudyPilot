"""Record a silent, real StudyPilot workflow in a fresh local browser.
Run npm run build before recording; requires Playwright and FFmpeg.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os,tempfile,subprocess
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT/'public'),**kw)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=server.serve_forever,daemon=True).start()
try:
    with tempfile.TemporaryDirectory() as temp,sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
        ctx=b.new_context(viewport={'width':1280,'height':800},record_video_dir=temp,record_video_size={'width':1280,'height':800})
        p=ctx.new_page();p.goto(f'http://127.0.0.1:{server.server_port}/study.html')
        expect(p.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000)
        # A clearly visible pointer for the product recording only.
        p.evaluate("""()=>{const c=document.createElement('div');c.style.cssText='position:fixed;z-index:99999;width:22px;height:22px;border:3px solid #ff6b00;background:#fff8;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);box-shadow:0 1px 7px #0004;left:50%;top:50%;';document.body.append(c);document.addEventListener('mousemove',e=>{c.style.left=e.clientX+'px';c.style.top=e.clientY+'px'});document.addEventListener('mousedown',()=>c.style.background='#ff6b00');document.addEventListener('mouseup',()=>c.style.background='#fff8')}""")
        p.mouse.move(1060,75)
        def click(selector):
            loc=p.locator(selector);loc.scroll_into_view_if_needed();r=loc.bounding_box();p.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2,steps=9);p.wait_for_timeout(180);loc.click()
        p.wait_for_timeout(1200)
        p.locator('#chat-question').press_sequentially('I want to learn Python programming', delay=48)
        p.locator('#chat-question').press('Enter')
        expect(p.get_by_role('heading',name='How much experience do you have?')).to_be_visible()
        p.wait_for_timeout(1200)
        p.get_by_role('button',name='Advanced settings').click()
        p.get_by_label('Minutes per day').fill('30');p.wait_for_timeout(1000)
        p.get_by_role('button',name='Review course draft').click();p.wait_for_timeout(1600)
        p.get_by_role('button',name='Approve course').click()
        expect(p.locator('#course-title')).to_have_text('Python programming')
        expect(p.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000)
        p.screenshot(path=ROOT/'assets/demo-poster.jpg',type='jpeg',quality=85)
        p.wait_for_timeout(1700);click('#tab-plan');p.wait_for_timeout(2100)
        click('#tab-lesson');click('#start-quiz');p.wait_for_timeout(900)
        p.locator('#quiz-options input').nth(1).check();click('#submit-answer')
        expect(p.locator('#quiz-feedback')).to_contain_text('Correct');p.wait_for_timeout(2000)
        click('#next-lesson');p.wait_for_timeout(1300);click('#ask-lesson')
        expect(p.locator('#chat-question')).to_be_focused();p.wait_for_timeout(2100)
        ctx.close();raw=p.video.path();b.close()
        subprocess.run([os.getenv('FFMPEG','ffmpeg'),'-hide_banner','-loglevel','error','-y','-i',raw,'-an','-vf','scale=1152:-2,fps=20','-c:v','libx264','-preset','slow','-crf','24','-movflags','+faststart','-pix_fmt','yuv420p',str(ROOT/'assets/studypilot-demo.mp4')],check=True)
finally:server.shutdown();server.server_close()
