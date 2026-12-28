"""Browser regression: completed work, resumed assessment mapping and meaningful transfer."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

root=Path(__file__).resolve().parents[1]/'public'
with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=root)) as server, sync_playwright() as playwright:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page=browser.new_page(viewport={'width':1440,'height':900})
    page.goto(f'http://127.0.0.1:{server.server_port}/course.html')
    page.locator('#save-progress').check()
    page.locator('#start-quiz').click()
    before=page.locator('#quiz-options input').evaluate_all('(xs)=>xs.map(x=>x.value)')
    page.locator('#quiz-options input[value=choice-2]').check()
    page.reload()
    page.locator('#start-quiz').click()
    assert page.locator('#quiz-options input').evaluate_all('(xs)=>xs.map(x=>x.value)')==before
    expect(page.locator('#quiz-options input[value=choice-2]')).to_be_checked()
    page.locator('#submit-answer').click()
    expect(page.locator('#quiz-feedback')).to_contain_text('Correct')
    expect(page.locator('#progress-text')).to_have_text('9%')
    page.locator('#retry-quiz').click()
    page.locator('#quiz-options input[value=choice-0]').check()
    page.locator('#submit-answer').click()
    expect(page.locator('#quiz-feedback')).to_contain_text('Your earlier completion is kept')
    expect(page.locator('#progress-text')).to_have_text('9%')
    page.reload()
    expect(page.locator('#progress-text')).to_have_text('9%')
    page.locator('#tab-review').click()
    expect(page.locator('#review-list')).to_contain_text('Complexity and growth')
    page.locator('#outline button').filter(has_text='AVL rotations').click()
    expect(page.locator('#lesson-example')).not_to_be_visible()
    page.locator('#start-quiz').click()
    page.locator('#quiz-options input[value=choice-0]').check()
    page.locator('#submit-answer').click()
    expect(page.locator('#quiz-feedback')).to_contain_text('Not quite')
    expect(page.locator('#lesson-example')).to_be_visible()
    page.get_by_role('button',name='Try a different example').click()
    expect(page.locator('#quiz-question')).to_contain_text('40, 20, 60, 10, 30, 25')
    page.locator('#retry-guidance summary').click()
    page.locator('#quiz-options input[value=choice-2]').check()
    page.locator('#submit-answer').click()
    expect(page.locator('#quiz-feedback')).to_contain_text('This attempt used guidance')
    expect(page.locator('#quiz-feedback')).to_contain_text('Correct')
    print('PASS resumed choice order, durable completion, corrective review, AVL worked sequence and assisted transfer')
    browser.close(); server.shutdown()
