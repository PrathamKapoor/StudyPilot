"""Exercise the checkpoint UI across independently stored browser contexts with a local fixture."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
PRIVATE = 'synthetic private reference meadowlark'
COURSE = {'title':'Portable practice','description':PRIVATE,'modules':[{'title':'Learning module','lessons':[{
    'title':'Energy check','minutes':20,'objective':'Track the work sign.',
    'body':'A closed gas absorbs heat and does work on the surroundings. ' + PRIVATE,
    'example':'Heating supplies 60 J and the gas does 20 J of work. ΔU is +40 J.',
    'quiz':{'question':'What is ΔU?','choices':['40 J','80 J'],'correct':0,'explanation':'Subtract the outward work.'},
}]}]}
learner = {'revision':0,'completed':[]}
traffic = []


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def endpoints(context):
    context.route('**/api/web-auth?action=session', lambda route: route.fulfill(json={
        'user': {'id':'synthetic-portable-qa','name':'Synthetic learner'},
    }))

    def checkpoint(route):
        body=route.request.post_data_json
        if body['operation']=='read':
            return route.fulfill(json={'revision':learner['revision'],'profile':{},'memories':[]})
        assert body['expectedAccount']=='synthetic-portable-qa'
        assert PRIVATE not in json.dumps(body) and 'Energy check' not in json.dumps(body)
        traffic.append(body)
        if body['operation']=='save-checkpoints':
            assert body['revision']==learner['revision'] and body['approved'] is True
            assert set(body)=={'revision','approved','courseId','completed','operation','expectedAccount'}
            if 'courseId' in learner:
                assert learner['courseId']==body['courseId']
            learner.update(revision=learner['revision']+1,completed=body['completed'],courseId=body['courseId'])
        route.fulfill(json={'revision':learner['revision'],'completed':learner['completed']})

    context.route('**/api/web-auth?action=learner', checkpoint)


def open_import(context, origin, contents):
    endpoints(context)
    page=context.new_page()
    page.goto(origin+'/auth.html?account=1')
    page.get_by_role('button',name='Save and open workspace').click()
    page.wait_for_url('**/study.html')
    page.goto(origin+'/course.html?view=catalog')
    page.locator('#import-course').set_input_files({'name':'private-course.json','mimeType':'application/json','buffer':contents})
    expect(page.locator('#course-title')).to_have_text('Portable practice')
    page.locator('#save-progress').check()
    return page


def checkpoint_menu(page):
    page.locator('#tab-syllabus').click()
    page.get_by_text('Sync course checkpoints',exact=True).click()


with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=PUBLIC)) as server, sync_playwright() as playwright:
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    first=browser.new_context(accept_downloads=True)
    second=browser.new_context()
    a=open_import(first,origin,json.dumps(COURSE).encode())
    a.locator('#start-quiz').click()
    a.get_by_role('radio',name='40 J').check()
    a.locator('#submit-answer').click()
    expect(a.locator('#course-progress')).to_have_attribute('value','100')
    checkpoint_menu(a)
    a.once('dialog',lambda dialog:dialog.dismiss())
    a.get_by_role('button',name='Share completed checkpoints').click()
    assert not traffic,'A declined share initiated a checkpoint request.'
    a.once('dialog',lambda dialog:dialog.accept())
    a.get_by_role('button',name='Share completed checkpoints').click()
    expect(a.locator('#checkpoint-sync-status')).to_have_text('Selected course checkpoints synchronized.')
    assert len(learner['completed'])==1 and learner['courseId'].startswith('portable-')
    with a.expect_download() as exported:
        a.get_by_role('button',name='Export course',exact=True).click()
    b=open_import(second,origin,Path(exported.value.path()).read_bytes())
    expect(b.locator('#course-progress')).to_have_attribute('value','0')
    checkpoint_menu(b)
    b.get_by_role('button',name='Restore shared checkpoints').click()
    expect(b.locator('#checkpoint-sync-status')).to_contain_text('Shared checkpoints restored')
    expect(b.locator('#course-progress')).to_have_attribute('value','100')
    b.once('dialog',lambda dialog:dialog.accept())
    b.get_by_role('button',name='Remove shared checkpoints').click()
    expect(b.locator('#checkpoint-sync-status')).to_contain_text('Shared checkpoints removed')
    assert not learner['completed']
    expect(b.locator('#course-progress')).to_have_attribute('value','100')
    print('PASS two clean browser contexts: no checkpoint request on cancel, private data stays local, explicit share/import/restore and deletion.')
    browser.close()
    server.shutdown()
