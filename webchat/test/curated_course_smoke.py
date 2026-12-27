"""Exercise curated curriculum resolution through the rendered planner and course player."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
cases = [
    ('Plan a course on DSA', 'Complexity and growth'),
    ('Plan a course on AVL rotations', 'AVL rotations'),
    ('Plan a course on DSA focusing on AVL rotations', 'AVL rotations'),
    ('plan a cource for me to lean DSA especially AV;L and RB treees', 'AVL rotations'),
    ('Plan a course on Python', 'Values and variables'),
    ('Plan a course on DBMS', 'Tables, keys and relationships'),
    ('Plan a course on quantum computing', 'Qubit states'),
]

with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=PUBLIC)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    origin = f'http://127.0.0.1:{server.server_port}'
    for prompt, first in cases:
        context = browser.new_context(timezone_id='Asia/Kolkata')
        context.clock.set_fixed_time(datetime.fromisoformat('2031-04-06T10:00:00+05:30'))
        page = context.new_page()
        page.goto(origin + '/study.html')
        page.locator('#chat-question').fill(prompt)
        page.locator('#chat-review').click()
        advanced = page.get_by_role('button', name='Advanced settings')
        if advanced.is_visible():
            advanced.click()
        page.get_by_text('Save this draft', exact=False).click()
        page.get_by_role('button', name='Review course draft').click()
        expect(page.get_by_role('heading', name='Review your curriculum')).to_be_visible()
        expect(page.get_by_text('Ready to study.', exact=False)).to_be_visible()
        with page.expect_popup() as popup:
            page.get_by_role('button', name='Approve course in new tab').click()
        course = popup.value
        expect(course.locator('#lesson-title')).to_have_text(first)
        expect(course.locator('#lesson-body')).not_to_contain_text('Outline only')
        expect(course.locator('#lesson-example')).not_to_be_empty()
        if prompt == 'Plan a course on AVL rotations':
            course.locator('#tab-plan').click()
            course.locator('#calendar-fields textarea').first.fill('2031-04-07 17:00 19:00\n2031-04-08 17:00 19:00')
            course.get_by_text('Commit timetable').click()
            course.locator('#tab-lesson').click()
            course.locator('#start-quiz').click()
            course.get_by_role('radio', name='Left rotation', exact=True).check()
            course.locator('#submit-answer').click()
            expect(course.locator('#quiz-feedback')).to_contain_text('Not quite')
            course.locator('#plan-change').get_by_text('Apply', exact=True).click()
            expect(course.locator('#calendar-status')).to_contain_text('Review AVL rotations')
            course.locator('#retry-quiz').click()
            course.get_by_role('radio', name='Right rotation', exact=True).check()
            course.locator('#submit-answer').click()
            expect(course.locator('#progress-text')).to_have_text('100%')
            course.reload()
            expect(course.locator('#lesson-title')).to_have_text('AVL rotations')
            expect(course.locator('#progress-text')).to_have_text('100%')
        print(f'PASS {prompt} -> {first}', flush=True)
        context.close()
    browser.close()
    server.shutdown()
