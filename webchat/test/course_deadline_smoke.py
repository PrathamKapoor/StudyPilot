"""Exercise dated course previews with real browser controls and no online calls."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT / 'public')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for width in (390, 1440):
        context = browser.new_context(viewport={'width': width, 'height': 900}, timezone_id='Asia/Kolkata')
        context.clock.set_fixed_time(datetime.fromisoformat('2031-04-06T10:00:00+05:30'))
        context.route('**/api/**', lambda route: route.abort())
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/course.html?subject=python')
        expect(page.locator('#course-title')).to_have_text('Python programming')
        page.click('#tab-plan')
        page.select_option('#daily-budget', '20')
        page.locator('#schedule input[type=date]').fill('2031-04-07')
        page.get_by_role('button', name='Apply target date').click()
        expect(page.locator('#schedule')).to_contain_text('40 min available')
        expect(page.locator('#schedule')).to_contain_text('Estimated from your daily study limit')
        assert page.locator('#schedule header').count() == 2
        assert all(day in ('2031-04-06', '2031-04-07') for day in page.locator('#schedule header').all_text_contents() for day in [day[:10]])
        fields = page.locator('#calendar-fields textarea')
        fields.nth(0).fill('2031-04-06 18:00 18:20\n2031-04-07 18:00 18:20')
        fields.nth(1).fill('2031-04-06 18:10 18:20')
        page.get_by_role('button', name='Commit timetable').click()
        expect(page.locator('#schedule')).to_contain_text('30 min available')
        expect(page.locator('#schedule')).to_contain_text('18:00–18:10')
        expect(page.locator('#schedule')).to_contain_text('unscheduled')
        expect(page.locator('#schedule')).not_to_contain_text('Estimated from your daily study limit')
        page.locator('#schedule input[type=date]').fill('2031-04-05')
        page.get_by_role('button', name='Apply target date').click()
        expect(page.locator('#schedule')).to_contain_text('has passed')
        expect(page.locator('#schedule')).to_contain_text('0 min planned')
        assert page.locator('#schedule header').count() == 0
        assert not errors, errors
        print(f'PASS deadline-aware course preview, fixed commitments and expired target at {width}px', flush=True)
        context.close()
    browser.close()
    server.shutdown()
