"""Verify learning-memory consent and revocation in Chromium with a local fixture."""
from copy import deepcopy
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import re
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
profile = {'revision': 1, 'profile': {'dailyMinutes': '35'}, 'memories': [
    {'kind': 'difficulty', 'topic': 'AVL deletion',
     'value': 'Needs guided practice', 'source': 'conversation'},
]}


def learner(route):
    body = route.request.post_data_json
    assert body.pop('expectedAccount') == 'memory-browser'
    operation = body.pop('operation')
    if operation == 'save':
        assert body.pop('approved') is True
        assert body.pop('revision') == profile['revision']
        profile.update(deepcopy(body), revision=profile['revision'] + 1)
    else:
        assert operation == 'read'
    route.fulfill(json=profile)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=PUBLIC)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context()
    context.route('**/api/web-auth?action=session', lambda route: route.fulfill(json={
        'user': {'id': 'memory-browser', 'name': 'Synthetic learner'},
    }))
    context.route('**/api/web-auth?action=learner', learner)
    page = context.new_page()
    origin = f'http://127.0.0.1:{server.server_port}'
    page.goto(origin + '/auth.html?account=1')
    page.get_by_text('Learning profile and memory', exact=True).click()
    expect(page.get_by_role('heading', name='Memory Center')).to_be_visible()
    page.get_by_text('Who can use AVL deletion?', exact=True).click()
    expect(page.get_by_text('Approved from a conversation')).to_be_visible()
    page.get_by_role('checkbox', name='Course Planner').uncheck()
    page.get_by_role('checkbox', name='Sync this reviewed profile and these memories').check()
    page.get_by_role('button', name='Save synced learning profile').click()
    expect(page.locator('#sync-status')).to_have_text('Learning profile synchronized.')
    assert 'planner' not in profile['memories'][0]['roles']
    assert 'tutor' in profile['memories'][0]['roles']

    page.get_by_role('button', name='Save and open workspace').click()
    page.wait_for_url('**/study.html')
    page.locator('#chat-question').fill('I am a third-year IT student. I have 45 minutes every evening. I understand BSTs but struggle with AVL deletion and Red-Black rotations.')
    page.locator('#chat-review').click()
    expect(page.get_by_role('heading', name='Review what Pip remembers')).to_be_visible()
    page.get_by_role('checkbox', name='Already know').check()
    for checkbox in page.get_by_role('checkbox', name='Practise').all():
        checkbox.check()
    page.get_by_role('checkbox', name='45 minutes every evening').check()
    page.get_by_role('button', name='Save selected memories').click()
    expect(page.locator('#chat-status')).to_have_text('Selected learning memories saved.')
    assert {item['topic'] for item in profile['memories']} == {'BSTs', 'AVL deletion', 'Red-Black rotations', 'Study availability'}
    avl = next(item for item in profile['memories'] if item['topic'] == 'AVL deletion')
    assert 'planner' not in avl['roles']
    request = 'plan a cource for me to lean DSA especially AV;L and RB treees'
    page.locator('#chat-question').fill(request)
    page.locator('#chat-review').click()
    expect(page.get_by_label('Learning topic')).to_have_value('Data Structures and Algorithms especially AVL and Red-Black trees')
    assert 'Guided practice with AVL deletion' not in page.get_by_label('Syllabus outline').input_value()
    assert 'Guided practice with Red-Black rotations' in page.get_by_label('Syllabus outline').input_value()
    page.get_by_role('button', name='Find related learning memories').click()
    expect(page.get_by_text('Related approved memories', exact=True)).to_be_visible()
    expect(page.get_by_text('Red-Black rotations', exact=True)).to_be_visible()
    second_tab = context.new_page()
    second_tab.goto(origin + '/style.css')
    second_tab.evaluate("(revision) => localStorage.setItem('studypilot-context-revision:account-memory-browser', String(revision))", profile['revision'] + 1)
    expect(page.get_by_label('Syllabus outline')).not_to_have_value(
        re.compile('Guided practice with Red-Black rotations'))
    second_tab.close()

    page.get_by_role('button', name='Back to chat').click()
    page.locator('#chat-question').fill('Forget my AVL deletion')
    page.locator('#chat-review').click()
    page.get_by_role('button', name='Forget AVL deletion · I would like more practice with this topic.').click()
    expect(page.locator('#chat-status')).to_have_text('Memory removed.')
    assert {item['topic'] for item in profile['memories']} == {'BSTs', 'Red-Black rotations', 'Study availability'}
    page.locator('#chat-question').fill('I prefer worked examples over theoretical explanations.')
    page.locator('#chat-review').click()
    page.get_by_role('checkbox', name='Worked examples').check()
    page.get_by_role('button', name='Save selected memories').click()
    expect(page.locator('#chat-status')).to_have_text('Selected learning memories saved.')
    preference = next(item for item in profile['memories'] if item['topic'] == 'Explanation style')
    preference.update(scope='course', scopeId='ds')
    page.goto(origin + '/course.html')
    expect(page.locator('#example-order')).to_contain_text('approved explanation preference')
    page.evaluate(""" record => {
        const key = 'studypilot-approved-context-v1';
        const current = JSON.parse(sessionStorage.getItem(key));
        sessionStorage.setItem(key, JSON.stringify({...current, record}));
        document.dispatchEvent(new Event('studypilot:learner-context-changed'));
    } """, profile)
    page.goto(origin + '/course.html')
    expect(page.locator('#example-order')).to_contain_text('approved explanation preference')
    assert page.locator('#lesson-example').bounding_box()['y'] < page.locator('#lesson-body').bounding_box()['y']
    page.get_by_role('button', name='Python programming', exact=True).click()
    expect(page.locator('#example-order')).to_be_empty()
    page.get_by_role('button', name='Data structures & algorithms', exact=True).click()
    expect(page.locator('#example-order')).to_contain_text('approved explanation preference')
    second_tab = context.new_page()
    second_tab.goto(origin + '/style.css')
    second_tab.evaluate("(revision) => localStorage.setItem('studypilot-context-revision:account-memory-browser', String(revision))", profile['revision'] + 1)
    expect(page.locator('#example-order')).to_be_empty()
    assert page.locator('#lesson-example').bounding_box()['y'] > page.locator('#lesson-body').bounding_box()['y']
    print('PASS Memory Center provenance, consent, planner revocation and individual removal (fixture)')
    browser.close()
    server.shutdown()
