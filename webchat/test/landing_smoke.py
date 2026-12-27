"""Exercise the public entry points without submitting a hosted request."""
import sys
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
SHOTS = os.getenv('STUDYPILOT_LANDING_SCREENSHOTS')
expect.set_options(timeout=15000)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC, **kwargs)

    def log_message(self, *_):
        pass


def capture(page, scene, width, full=False):
    if SHOTS:
        page.evaluate('document.fonts.ready')
        page.screenshot(path=str(Path(SHOTS) / f'web-{scene}-{width}.png'), full_page=full)


with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--enable-unsafe-swiftshader'])
    for width, height in ((390, 844), (1440, 900)):
        page = browser.new_page(viewport={'width': width, 'height': height})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(origin)
        expect(page.get_by_role('heading', name='Make progress, not just notes.')).to_be_visible()
        expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered', 'true', timeout=20000)
        assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
        capture(page, 'landing', width)
        capture(page, 'full-landing', width, True)

        page.evaluate("document.querySelector('#pip-universe').scrollIntoView({block: 'start', behavior: 'instant'})")
        page.wait_for_timeout(300)
        if width == 1440:
            stage = page.locator('#pip-stage').bounding_box()
            page.mouse.move(stage['x'] + stage['width'] * 0.2, stage['y'] + stage['height'] * 0.25)
            page.wait_for_timeout(350)
            t1 = page.evaluate("() => [...document.querySelectorAll('.artifact')].map(el => getComputedStyle(el).transform)")
            page.mouse.move(stage['x'] + stage['width'] * 0.85, stage['y'] + stage['height'] * 0.75)
            page.wait_for_timeout(350)
            t2 = page.evaluate("() => [...document.querySelectorAll('.artifact')].map(el => getComputedStyle(el).transform)")
            assert t1 != t2

        page.get_by_role('button', name='20m', exact=True).click()
        assert '1/2' in page.locator('#artifact-plan-days').inner_text()
        page.get_by_role('button', name='B Right rotation').click()
        expect(page.locator('body')).to_have_attribute('data-pip', 'happy')
        capture(page, 'pip-active', width)

        page.evaluate("window.scrollTo({top: 0, behavior: 'instant'})")
        if '--skip-video' not in sys.argv:
            page.get_by_role('link', name='Watch the demo').click()
            page.wait_for_function("document.querySelector('#product-demo').currentTime > .25")
            expect(page.locator('#demo-toggle')).to_have_text('Pause demo')
            page.locator('#demo-toggle').click()
            page.evaluate("document.querySelector('#demo').scrollIntoView({block: 'start', behavior: 'instant'})")
            capture(page, 'demo', width)
        if width == 390:
            page.locator('#menu-toggle').click()
        page.get_by_role('link', name='Sign in', exact=True).click()
        expect(page.get_by_role('heading', name='Sign in to StudyPilot')).to_be_visible()
        page.go_back()
        expect(page.get_by_role('heading', name='Make progress, not just notes.')).to_be_visible()
        page.locator('header [data-try]').click()
        expect(page.get_by_role('heading', name='Open StudyPilot')).to_be_visible()
        capture(page, 'entry', width)
        page.get_by_role('link', name='Continue to Workspace').click()
        expect(page.get_by_role('heading', name='Sign in to StudyPilot')).to_be_visible()
        expect(page.get_by_role('button', name='Continue with Google')).to_be_visible()
        capture(page, 'auth', width)
        page.go_back()
        expect(page.get_by_role('heading', name='Open StudyPilot')).to_be_visible()
        page.go_forward()
        expect(page.get_by_role('heading', name='Sign in to StudyPilot')).to_be_visible()

        page.goto(origin+'/course.html?subject=python')
        page.locator('#tab-syllabus').click()
        page.locator('#syllabus-view details').evaluate('(element)=>element.open=true')
        page.locator('#save-progress').check()
        page.goto(origin+'/about.html')
        expect(page.locator('header [data-try]')).to_have_attribute('href','/course.html')
        page.locator('header [data-try]').click()
        expect(page.locator('#course-title')).to_have_text('Python programming')
        if width == 1440:
            page.get_by_role('link', name='Ask Pip',exact=True).click()
        else:
            page.goto(origin+'/study.html')
        expect(page.get_by_role('heading', name='What do you want to learn?')).to_be_visible()
        page.goto(origin+'/course.html')
        expect(page.locator('#course-title')).to_have_text('Python programming')
        assert not errors,errors
        page.close()
        print(f'PASS public landing, Pip stage, entry, navigation and unchanged browser course state at {width}×{height}',flush=True)
    browser.close()
    server.shutdown()
