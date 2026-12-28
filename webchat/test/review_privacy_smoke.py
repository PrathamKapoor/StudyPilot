"""Browser regressions for local evidence, failed replies and independent material deletion."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from student_gateway_fixture import PATH, send

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
PRIVATE = 'Private marker violet-river-8.'
PUBLIC_QUESTION = 'Why does a binary search halve the candidate interval?'


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=PUBLIC)) as server, sync_playwright() as playwright:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page=browser.new_page()
    requests=[]

    def response(route):
        body=route.request.post_data_json
        requests.append(body)
        assert body['input']=={'question':PUBLIC_QUESTION}
        if len(requests)==1:
            return route.fulfill(status=503,json={'error':{'code':'provider_unavailable'}})
        if len(requests)==2:
            event={'version':1,'requestId':body['requestId'],'sequence':1,'type':'chat_delta','data':{'text':'Unfinished partial.'}}
            return route.fulfill(content_type='text/event-stream',body='data: '+json.dumps(event)+'\n\n')
        if len(requests)==3:
            return route.fulfill(content_type='text/event-stream',body='data: not json\n\n')
        send(route,'Each comparison chooses one side of the remaining interval.')

    page.route(PATH,response)
    page.goto(f'http://127.0.0.1:{server.server_port}/study.html')
    page.locator('#chat-question').fill('The lab is on March 12 and the exam is on March 19. Which comes first, the lab or the exam?')
    page.locator('#study-evidence').click()
    expect(page.locator('#evidence-box')).to_contain_text('The lab on March 12 comes before the exam on March 19.')
    expect(page.locator('#evidence-box')).to_contain_text('Your message')
    page.locator('#chat-upload').set_input_files({
        'name':'Synthetic notices.txt','mimeType':'text/plain',
        'buffer':b'The lab is on March 12. The exam is on March 19.',
    })
    expect(page.locator('#import-results')).to_contain_text('1 of 1')
    page.locator('#chat-question').fill('Which comes first, the lab or the exam?')
    page.locator('#study-evidence').click()
    expect(page.locator('#evidence-box')).to_contain_text('The lab on March 12 comes before the exam on March 19.')
    expect(page.locator('#evidence-box')).to_contain_text('Synthetic notices.txt')
    assert not requests

    page.locator('#workspace-settings').click()
    page.locator('#remember-chats').check()
    page.get_by_role('button',name='Done',exact=True).click()
    page.locator('#chat-question').fill(PRIVATE+' '+PUBLIC_QUESTION)
    page.locator('#chat-review').click()
    page.locator('#chat-outbound').fill(PUBLIC_QUESTION)
    page.locator('#chat-send').click()
    retry=page.locator('#chat-retry')
    for index in range(3):
        expect(retry).to_be_visible()
        expect(page.locator('#chat-thread .chat-message')).to_have_count(1)
        assert not page.evaluate("Object.entries(localStorage).some(([key,value])=>key.includes('chat-history')&&value.includes('Unfinished partial'))")
        retry.click()
        expect(page.locator('#chat-outbound')).to_have_value(PUBLIC_QUESTION)
        if not index:
            page.locator('#chat-cancel').click()
            assert len(requests)==1
            retry.click()
        page.locator('#chat-send').click()
    expect(page.locator('#chat-thread .chat-message')).to_have_count(2)
    expect(page.locator('#chat-thread')).to_contain_text('Each comparison chooses one side')
    assert len({item['requestId'] for item in requests})==4
    assert PRIVATE not in page.evaluate('JSON.stringify(localStorage)')
    expect(page.locator('#chat-thread')).not_to_contain_text('Unfinished partial')

    page.locator('#show-materials').click()
    page.once('dialog',lambda dialog:dialog.accept())
    page.locator('#chat-forget').click()
    expect(page.locator('#chat-status')).to_have_text('Materials and links cleared.')
    expect(page.locator('#chat-folder-label')).to_contain_text('0 materials')
    assert page.evaluate("Object.entries(localStorage).some(([key,value])=>key.includes('chat-history')&&value.includes('Each comparison chooses one side'))")
    page.reload()
    assert PRIVATE not in page.evaluate('JSON.stringify(localStorage)')
    expect(page.locator('#chat-thread')).to_contain_text('Each comparison chooses one side')
    print('PASS local inline and attached dates, reviewed retry through 503/abrupt/malformed replies, edited-text privacy, and archive retention after materials deletion.')
    browser.close()
    server.shutdown()
