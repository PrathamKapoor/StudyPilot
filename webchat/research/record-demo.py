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
        p=ctx.new_page();p.goto(f'http://127.0.0.1:{server.server_port}/course.html')
        expect(p.locator('#pip-canvas')).to_have_attribute('data-rendered','true',timeout=20000)
        # A clearly visible pointer for the product recording only.
        p.evaluate("""()=>{const c=document.createElement('div');c.style.cssText='position:fixed;z-index:99999;width:22px;height:22px;border:3px solid #ff6b00;background:#fff8;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);box-shadow:0 1px 7px #0004;left:50%;top:50%;';document.body.append(c);document.addEventListener('mousemove',e=>{c.style.left=e.clientX+'px';c.style.top=e.clientY+'px'});document.addEventListener('mousedown',()=>c.style.background='#ff6b00');document.addEventListener('mouseup',()=>c.style.background='#fff8')}""")
        p.mouse.move(1060,75);p.screenshot(path=ROOT/'assets/demo-poster.jpg',type='jpeg',quality=78)
        def click(selector):
            loc=p.locator(selector);loc.scroll_into_view_if_needed();r=loc.bounding_box();p.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2,steps=9);p.wait_for_timeout(180);loc.click()
        p.wait_for_timeout(1100);click('#nav-catalog');p.wait_for_timeout(1600)
        click('.catalog-card:nth-child(2) button');p.wait_for_timeout(1300)
        click('#tab-plan');p.wait_for_timeout(1600);p.select_option('#daily-budget','60');p.wait_for_timeout(1000)
        click('#tab-lesson');click('#start-quiz');p.wait_for_timeout(850)
        p.locator('#quiz-options input').nth(0).check();click('#submit-answer');p.wait_for_timeout(1700)
        click('#retry-quiz');p.locator('#quiz-options input').nth(1).check();click('#submit-answer');p.wait_for_timeout(1600)
        click('#next-lesson');p.wait_for_timeout(1400);click('#tab-review');p.wait_for_timeout(1300)
        ctx.close();raw=p.video.path();b.close()
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',raw,'-an','-vf','scale=1024:-2,fps=15','-c:v','libx264','-preset','slow','-crf','30','-movflags','+faststart','-pix_fmt','yuv420p',str(ROOT/'assets/studypilot-demo.mp4')],check=True)
finally:server.shutdown();server.server_close()
