"""Open the native welcome, cross into the existing profile gate, and resume after restart."""
import ctypes
import os
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright
from smoke_student import ROOT, launch, screenshot_matrix, stop


if sys.platform == 'win32':
    ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
default = ROOT / ('node_modules/electron/dist/electron.exe' if sys.platform == 'win32' else 'node_modules/electron/dist/electron')
executable = Path(os.environ.get('ELECTRON', str(default)))
expect.set_options(timeout=15000)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as scratch, sync_playwright() as pw:
    folder = Path(scratch) / 'student'
    process, page = launch(pw, folder, executable, landing=True)
    try:
        expect(page.get_by_role('heading', name='Make progress, not just notes.')).to_be_visible()
        expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered', 'true', timeout=20000)
        assert page.evaluate("window.study === undefined && typeof require === 'undefined'")
        screenshot_matrix(page, 'native-landing')
        page.get_by_role('link', name='Watch the demo').click()
        expect(page.locator('#demo-toggle')).to_have_text('Pause demo')
        for _ in range(20):
            if page.locator('#product-demo').evaluate('(video) => video.currentTime > .25'):
                break
            page.wait_for_timeout(250)
        else:
            raise AssertionError('The native demo did not advance during playback.')
        page.locator('#demo-toggle').click()
        page.locator('#product-demo').scroll_into_view_if_needed()
        screenshot_matrix(page, 'native-demo')
        page.locator('header [data-try]').click()
        expect(page.locator('#profile-title')).to_have_text('Create a local profile')
        expect(page.get_by_role('button', name='Continue with Google')).to_be_visible()
        expect(page.get_by_role('button', name='Continue with email')).to_be_visible()
        assert (folder / 'welcome-opened').is_file()
        screenshot_matrix(page, 'native-create-profile')
        page.go_back()
        expect(page.get_by_role('heading', name='Make progress, not just notes.')).to_be_visible()
        page.go_forward()
        expect(page.locator('#profile-title')).to_have_text('Create a local profile')
        page.fill('#profile-name', 'River')
        page.fill('#passphrase', 'Synthetic welcome test passphrase')
        page.click('#profile-submit')
        expect(page.locator('#home-heading')).to_have_text('Welcome, River.')
        screenshot_matrix(page, 'native-workspace')
    finally:
        stop(process)

    process, page = launch(pw, folder, executable, landing=False)
    try:
        expect(page.locator('#profile-title')).to_have_text('Open your local profile')
        expect(page.locator('#profiles-list option')).to_have_text('River')
        screenshot_matrix(page, 'native-unlock-profile')
        page.fill('#passphrase', 'Synthetic welcome test passphrase')
        page.click('#profile-submit')
        expect(page.locator('#home-heading')).to_have_text('Welcome, River.')
    finally:
        stop(process)
print('PASS native welcome, demo, profile creation, browser history and profile unlock after restart.')
