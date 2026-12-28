"""Exercise curated curriculum resolution through the rendered planner and course player."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
cases = [
    ('Plan a course on DSA', 'Complexity and growth'),
    ('Plan a course on AVL rotations', 'AVL rotations'),
    ('Plan a course on DSA focusing on AVL rotations', 'AVL rotations'),
    ('plan a course for me to lean DSA especially AV;L and RB treees', 'Binary search trees'),
    ('Plan a course on Python', 'Values and variables'),
    ('Plan a course on DBMS', 'Tables, keys and relationships'),
    ('Plan a course on quantum computing', 'Qubit states'),
    ('Plan a course on Operating Systems', 'Tracing round-robin scheduling'),
    ('Plan a course on Research Methodology', 'Confounding and random assignment'),
    ('Plan a course on Marine Ecology', 'Interpreting estuary oxygen measurements'),
]

with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=PUBLIC)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    origin = f'http://127.0.0.1:{server.server_port}'
    for prompt, first in cases:
        context = browser.new_context(timezone_id='Asia/Kolkata')
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin + '/') else route.abort())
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
        if first in ('Tracing round-robin scheduling', 'Confounding and random assignment', 'Interpreting estuary oxygen measurements'):
            expect(course.get_by_role('heading', name='Authored lesson practice')).to_be_visible()
            expect(course.get_by_text('Independent practice', exact=True)).to_be_visible()
            course.get_by_text('Check your practice', exact=True).click()
            expect(course.locator('details[open]').filter(has_text='Check your practice')).to_be_visible()
            course.locator('#start-quiz').click()
            expect(course.get_by_role('radio').first).to_be_visible()
        if prompt == 'Plan a course on AVL rotations':
            course.locator('#ask-lesson').click()
            course.locator('#chat-question').fill('Which rotation repairs a left-left imbalance?')
            course.locator('#study-evidence').click()
            expect(course.locator('#evidence-box')).to_contain_text('Rotate right')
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
            course.get_by_role('radio', name='Left rotation', exact=True).check()
            course.locator('#submit-answer').click()
            expect(course.locator('#plan-change')).to_contain_text('2 missed')
            course.locator('#retry-quiz').click()
            expect(course.get_by_text('Review the worked example before retrying')).to_be_visible()
            course.get_by_text('Review the worked example before retrying').click()
            expect(course.locator('#retry-example')).to_contain_text('Rotate right')
            course.get_by_role('radio', name='Right rotation', exact=True).check()
            course.locator('#submit-answer').click()
            expect(course.locator('#progress-text')).to_have_text('100%')
            course.reload()
            expect(course.locator('#lesson-title')).to_have_text('AVL rotations')
            expect(course.locator('#progress-text')).to_have_text('100%')
        print(f'PASS {prompt} -> {first}', flush=True)
        context.close()
    page = browser.new_page()
    page.goto(origin + '/study.html')
    paragraph = ('A sender adjusts its sending window after receiving signals about network conditions. '
                 'A growing queue increases delay and can eventually cause loss. '
                 'Compare observations across several round trips before drawing a conclusion.')
    buffer = BytesIO()
    document = Canvas(buffer)
    document.drawString(55, 760, '1. Network congestion control')
    document.drawString(55, 735, 'Packet delay fluctuates with queue size.')
    document.showPage()
    for offset, sentence in enumerate(paragraph.split('. ')):
        document.drawString(55, 760 - 25 * offset, sentence.rstrip('.') + '.')
    document.save()
    page.set_input_files('#chat-upload', {'name':'network-notes.pdf','mimeType':'application/pdf',
        'buffer': buffer.getvalue()})
    expect(page.locator('#import-results')).to_contain_text('1 of 1')
    page.locator('#chat-question').fill('Plan a course on network congestion control.')
    page.locator('#chat-review').click()
    page.get_by_role('button', name='Advanced settings').click()
    page.get_by_role('checkbox', name='network-notes.pdf', exact=False).check()
    page.get_by_role('button', name='Review course draft').click()
    expect(page.get_by_text('Your imported readings are ready.', exact=False)).to_be_visible()
    with page.expect_popup() as popup:
        page.get_by_role('button', name='Approve course in new tab').click()
    course=popup.value
    expect(course.locator('#lesson-body')).to_contain_text('Packet delay fluctuates with queue size.')
    expect(course.locator('#lesson-body')).to_contain_text('A growing queue increases delay')
    expect(course.locator('#lesson-body')).to_contain_text('network-notes.pdf · pages 1–2')
    expect(course.locator('#progress-text')).to_have_text('0%')
    print('PASS unfamiliar network congestion chapter preserved with source and optional self-check',flush=True)
    browser.close()
    server.shutdown()
