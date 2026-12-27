"""Verify the chat-first entry point, local draft approval and inline course chat."""
from student_gateway_fixture import PATH as INFERENCE, send as gateway_reply
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
SHOTS = os.getenv('STUDYPILOT_WEB_SCREENSHOTS')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC, **kwargs)

    def log_message(self, *_):
        pass


def capture(page, name, width, height):
    if SHOTS:
        page.evaluate('document.fonts.ready')
        page.screenshot(path=str(Path(SHOTS) / f'{name}-{width}x{height}.png'))


class WorkspaceServer(ThreadingHTTPServer):
    request_queue_size = 64


with WorkspaceServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--enable-unsafe-swiftshader'])
    origin = f'http://127.0.0.1:{server.server_port}'
    for width, height in ((390, 844), (1366, 768), (1440, 900), (1920, 1080)):
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce',color_scheme='dark')
        errors, outbound = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def reply(route):
            outbound.append(route.request.post_data_json)
            if route.request.post_data_json['type']=='outline':
                gateway_reply(route,outline={'modules':[{'lessons':[{'title':'Ekman transport'}]}]})
            else:
                gateway_reply(route,'**Compare** the heights. $h=1$.')

        # Route before opening either page. Enabling interception mid-load can strand popup module requests.
        page.context.route(INFERENCE, reply)
        page.goto(origin+'/study.html')
        expect(page.get_by_role('heading', name='What do you want to learn?')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
        capture(page, 'home', width, height)
        page.fill('#chat-question', 'I want to learn ocean currents')
        page.locator('#chat-question').press('Enter')
        expect(page.get_by_role('heading', name='How much experience do you have?')).to_be_visible()
        page.get_by_role('button', name='Advanced settings').click()
        page.get_by_label('Experience', exact=True).select_option('Some experience')
        page.get_by_label('Minutes per day').fill('35')
        page.get_by_role('button', name='Suggest an outline online').click()
        expect(page.get_by_label('Public topic')).to_have_value('ocean currents')
        page.get_by_role('button', name='Send reviewed topic').click()
        expect(page.get_by_label('Syllabus outline')).to_have_value('Ekman transport')
        assert outbound.pop()['input']=={'topic':'ocean currents','level':'intermediate'}
        page.get_by_label('Syllabus outline').fill('Surface currents\nDeep circulation')
        page.get_by_label('Save this draft, approved course').check()
        page.reload()
        page.get_by_role('button', name='Plan a course', exact=True).last.click()
        page.get_by_role('button', name='Advanced settings').click()
        expect(page.get_by_label('Syllabus outline')).to_have_value('Surface currents\nDeep circulation')
        capture(page, 'planning', width, height)
        page.get_by_role('button', name='Review course draft').click()
        page.get_by_label('Course title').fill('Ocean circulation')
        capture(page, 'curriculum', width, height)
        opener=page
        with opener.expect_popup() as opened:
            opener.get_by_role('button', name='Approve course').click()
        page=opened.value
        page.on('pageerror',lambda error:errors.append(str(error)))
        try:
            page.wait_for_function("!location.hash.startsWith('#transfer-') && document.querySelector('#course-title')?.textContent === 'Ocean circulation'", timeout=31000)
        except Exception:
            print('Handoff state',width,page.evaluate('() => [document.readyState, !!window.opener, document.body.hidden]'),errors)
            raise
        page.set_viewport_size({'width':width,'height':height})
        expect(page.locator('#course-title')).to_have_text('Ocean circulation')
        expect(page.locator('#lesson-title')).to_have_text('Surface currents')
        assert page.locator('#learn-view').evaluate('(node) => getComputedStyle(node).backgroundColor') == 'rgb(18, 18, 20)'
        if width > 850:
            for selector, ratio in (('.course-sidebar', .14), ('.course-main:visible', .56), ('.course-right', .30)):
                assert abs(page.locator(selector).bounding_box()['width'] / width - ratio) < .021
            handle = page.locator('#resize-index')
            before = page.locator('.course-sidebar').bounding_box()['width']
            handle.press('ArrowRight')
            assert page.locator('.course-sidebar').bounding_box()['width'] > before
            handle.press('ArrowLeft')
            handle.blur()
        expect(page.locator('#pip-canvas')).to_have_attribute('data-rendered', 'true', timeout=20000)
        capture(page, 'course', width, height)
        page.click('#start-quiz')
        page.locator('#quiz-options input').first.check()
        page.click('#submit-answer')
        expect(page.locator('#quiz-feedback')).to_contain_text('Self-review does not earn mastery.')
        capture(page, 'quiz', width, height)
        page.click('#ask-lesson')
        expect(page.locator('#chat-question')).to_be_focused()
        page.click('#workspace-settings')
        page.check('#remember-chats')
        page.locator('#study-settings').get_by_role('button', name='Done').click()
        page.click('#chat-review')
        expect(page.locator('#chat-outbound')).to_have_value('Help me understand Surface currents.')
        assert not outbound
        page.click('#chat-send')
        expect(page.locator('.chat-message.pip strong')).to_have_text('Compare')
        expect(page.locator('.chat-message.pip math')).to_have_count(1)
        capture(page, 'conversation', width, height)
        page.reload()
        expect(page.locator('#course-title')).to_have_text('Ocean circulation')
        if width == 390:
            page.click('#mobile-pip')
        expect(page.locator('.chat-message.pip')).to_contain_text('the heights')
        assert len(outbound) == 1 and set(outbound[0]['input'])=={'question'}
        assert not errors, errors
        capture(page, 'restored', width, height)
        page.close()
        opener.close()
        print(f'PASS browser workspace {width}×{height}', flush=True)
    browser.close()
    server.shutdown()
