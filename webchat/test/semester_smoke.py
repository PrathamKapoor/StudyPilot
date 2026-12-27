"""Offline browser regression with a real course handoff and a fixed local clock."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
HEADERS = json.loads((ROOT / 'vercel.json').read_text())['headers'][0]['headers']


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for header in HEADERS:
            self.send_header(header['key'], header['value'])
        super().end_headers()

    def log_message(self, *_):
        pass


def source(name, text):
    return {'name': name, 'mimeType': 'text/plain', 'buffer': text.encode()}


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT / 'public')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context(timezone_id='Asia/Kolkata')
    context.clock.set_fixed_time(datetime.fromisoformat('2030-01-01T12:00:00+05:30'))
    context.route('**/api/**', lambda r: r.abort())
    imports = context.new_page()
    imports.goto(f'http://127.0.0.1:{server.server_port}/study.html')
    imports.set_input_files('#chat-upload', [
        source('partial.csv', 'Subject,Day,Start,End\nArt,Wednesday,14:00,15:00\nbad-row\n' + 'X' * 61000),
        source('unsupported.exe', 'not a document'),
    ])
    receipt = imports.locator('#import-results')
    expect(receipt).to_contain_text('1 of 2 imported')
    expect(receipt).to_contain_text('60000 characters retained')
    expect(receipt).to_contain_text('truncated, paste remaining text')
    expect(receipt).to_contain_text('Check timetable row 3')
    expect(receipt).to_contain_text('unsupported.exe · Unsupported file type.')
    imports.locator('#chat-upload').set_input_files(source('empty.csv', 'Subject,Day,Start,End'))
    expect(receipt).to_contain_text('Timetable has no class rows')
    url = 'https://example.edu/course'
    def syllabus(route):
        assert route.request.post_data_json == {'url': url, 'confirm': True}
        route.fulfill(json={'url': url, 'kind': 'html', 'text':
            '<h1>Signal processing syllabus</h1><p>Discrete sampling topic.</p><p>' + 'X' * 61000 + '</p>'})
    imports.route('**/api/syllabus', syllabus)
    imports.locator('#show-materials').click()
    imports.get_by_text('Import syllabus or notes', exact=True).click()
    imports.locator('#syllabus-url').fill(url)
    imports.locator('#syllabus-fetch').click()
    expect(receipt).to_contain_text(url + ' · 60000 characters retained · truncated')
    assert imports.locator('#chat-file-text').text_content().startswith('Signal processing syllabus\nDiscrete sampling topic.\n')
    imports.close()
    page = context.new_page()
    page.goto(f'http://127.0.0.1:{server.server_port}/study.html')
    page.set_input_files('#chat-upload', [
        source('lecture.txt', '1. Gene regulation\nA repressor bound to an operator can reduce transcription.'),
        source('schedule.csv', 'Subject,Code,Day,Start,End\nArt,AR201,Wednesday,14:00,15:00'),
    ])
    expect(page.locator('#import-results')).to_contain_text('2 of 2')
    page.locator('#plan-new').click()
    page.get_by_text('Advanced settings').click()
    page.get_by_label('Learning topic').fill('Genetics lab')
    page.get_by_label('Minutes per day').fill('30')
    for box in page.locator('.web-planner input[type=checkbox]').all():
        box.check()
    page.get_by_text('Review course draft').click()
    with page.expect_popup() as opened:
        page.get_by_text('Approve course').click()
    course = opened.value
    expect(course.locator('#course-title')).to_have_text('Genetics lab')
    course.click('#tab-plan')
    fields = course.locator('#calendar-fields textarea')
    fields.nth(0).fill('2030-01-02 14:00 15:00\n2030-01-02 16:00 16:30\n2030-01-03 17:00 17:30')
    fields.nth(2).fill('Design practice,30')
    course.get_by_text('Commit timetable').click()
    timetable = course.locator('#calendar-status')
    before = timetable.text_content()
    assert '16:00–16:30' in before and '14:00' not in before
    course.click('#tab-lesson')
    course.click('#start-quiz')
    course.get_by_role('radio', name='DNA replication must stop').press('Space')
    course.click('#submit-answer')
    change = course.locator('#plan-change')
    expect(change).to_contain_text('lecture.txt · line 2')
    expect(change).to_contain_text('16:00–16:15 · Review Gene regulation')
    change.get_by_text('Decline').click()
    assert timetable.text_content() == before
    change.get_by_text('Reconsider timetable').click()
    course.locator('#daily-budget').evaluate("e=>{e.value='20';e.dispatchEvent(new Event('change'))}")
    change.get_by_text('Apply').click()
    expect(timetable).to_contain_text('Daily limit changed')
    course.locator('#daily-budget').evaluate("e=>{e.value='30';e.dispatchEvent(new Event('change'))}")
    change.get_by_text('Apply').click()
    expect(timetable).to_contain_text('17:00–17:15 · Design practice')
    change.get_by_text('Undo').click()
    assert timetable.text_content() == before
    change.get_by_text('Apply').click()
    course.reload()
    expect(timetable).to_contain_text('17:00–17:15 · Design practice')
    expect(course.locator('#attempt-count')).to_have_text('1 attempt')
    browser.close()
    server.shutdown()
    print('PASS local evidence, keyboard checkpoint, displacement, decline, apply, undo, restart')
