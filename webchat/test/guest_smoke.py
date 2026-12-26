"""Check the two-hour guest journey in Chromium with a simulated session API."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / 'public'


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=PUBLIC)) as server, sync_playwright() as playwright:
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--enable-unsafe-swiftshader'])
    context = browser.new_context()
    account = {'user': None}

    def sign_in(route):
        account['user'] = {'id': 'guest-upgrade', 'name': 'Guest learner'}
        route.fulfill(json={'accepted': True})

    context.route('**/api/web-auth?action=session', lambda route: route.fulfill(json=account))
    context.route('**/api/web-auth?action=signin', sign_in)
    study = context.new_page()
    study.clock.install()
    study.goto(origin + '/start.html')
    study.get_by_role('link', name='Continue to Workspace').click()
    study.get_by_role('button', name='Continue as guest').click()
    study.wait_for_url('**/study.html')
    expect(study.get_by_role('link', name='Guest · Sign in')).to_be_visible()
    deadline = study.evaluate("localStorage.getItem('studypilot-guest-deadline')")
    study.evaluate("localStorage.setItem('guest-smoke-progress', 'saved')")
    study.reload()
    expect(study.get_by_role('link', name='Guest · Sign in')).to_be_visible()
    assert study.evaluate("localStorage.getItem('studypilot-guest-deadline')") == deadline

    course = context.new_page()
    course.goto(origin + '/course.html')
    expect(course.get_by_role('link', name='Guest · Sign in')).to_be_visible()
    study.clock.fast_forward(2 * 60 * 60 * 1000)
    study.wait_for_url('**/auth.html?error=guest')
    expect(study.get_by_role('status')).to_have_text(
        'Your two-hour guest session has ended. Sign in or create an account to continue.'
    )
    expect(study.get_by_role('button', name='Continue as guest')).to_be_hidden()
    expect(study.get_by_role('button', name='Continue with Google')).to_be_visible()
    expect(study.get_by_role('button', name='Create an account')).to_be_visible()
    course.reload()
    course.wait_for_url('**/auth.html?error=guest')
    study.get_by_label('Email', exact=True).fill('guest@example.test')
    study.get_by_label('Password').fill('test-password')
    study.get_by_role('button', name='Sign in with email').click()
    study.get_by_role('button', name='Save and open workspace').click()
    study.wait_for_url('**/study.html')
    expect(study.get_by_role('link', name='Account')).to_be_visible()
    assert study.evaluate("localStorage.getItem('guest-smoke-progress')") == 'saved'
    browser.close()
    server.shutdown()
    print('Guest entry, reload, cross-tab expiry, account sign-in and local data retention passed.')
