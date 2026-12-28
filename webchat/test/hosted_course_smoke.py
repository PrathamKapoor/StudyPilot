"""Exercise the web course workflow with a controlled HTTP gateway fixture."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Event, Thread
from playwright.sync_api import expect, sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
sent = []
allow_second_chunk = Event()
first_chunk_written = Event()
module_started = Event()
release_first_module = Event()
source = {'id':'s-hydrology','title':'Hydrology lab notes','url':'https://example.edu/watersheds',
          'locator':'Section 1','excerpt':'Infiltration is the movement of surface water into the soil.'}
outline = {'title':'Watershed hydrology','modules':[{
    'id':'water','title':'Water into soil','objective':'Explain infiltration.','requires':[],
    'lessons':[{'id':'entry','title':'Infiltration','minutes':20,'objective':'Explain water movement through soil.'}]
}]}
module = {'moduleId':'water','lessons':[{
    'id':'entry','body':'Soil can absorb part of a rainfall event. Water moving off the surface and into the soil is infiltration. Compare it with surface runoff.',
    'example':{'text':'Rain falling onto dry, permeable ground can enter the soil.'},
    'assessment':{'question':'Which movement describes infiltration?',
        'choices':['Rain entering soil','Water running across pavement'],'correct':0,'explanation':'Infiltration enters the soil.'},
    'citations':[{'sourceId':source['id'],'quote':source['excerpt']}]
}]}

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        assert self.path == '/api/web-auth?action=inference'
        envelope = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        sent.append(envelope)
        assert envelope['publicOnly'] and self.headers.get('Authorization') is None
        self.send_response(200)
        self.send_header('Content-Type','text/event-stream')
        self.end_headers()
        sequence = 0

        def emit(kind, data):
            nonlocal sequence
            sequence += 1
            frame = dict(version=1,requestId=envelope['requestId'],sequence=sequence,type=kind,data=data)
            self.wfile.write(('data: '+json.dumps(frame)+'\n\n').encode())
            self.wfile.flush()

        try:
            kind = envelope['type']
            emit('start', {'operation':kind})
            emit('source', source)
            if kind == 'outline':
                emit('outline', {'draft':outline})
            elif kind == 'module':
                assert envelope['input']['outline'] == outline
                assert envelope['input']['moduleId'] == 'water'
                if not module_started.is_set():
                    module_started.set()
                    if not release_first_module.wait(12):
                        emit('failure', {'message':'Fixture timed out.'})
                        return
                emit('module', {'draft':module})
            elif kind == 'chat':
                emit('chat_delta', {'text':'Water enters the soil'})
                first_chunk_written.set()
                if not allow_second_chunk.wait(12):
                    emit('failure', {'message':'Fixture timed out.'})
                    return
                emit('chat_delta', {'text':' [s-hydrology].'})
            else:
                raise AssertionError(kind)
            emit('complete', {'provider':'fixture','citations':[source['id']]})
        except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
            pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=PUBLIC)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(8000)
    origin=f'http://127.0.0.1:{server.server_port}'
    page.goto(origin+'/study.html')
    original = 'plan a cource for me to lean DSA especially AV;L and RB treees'
    page.locator('#chat-question').fill(original)
    page.locator('#chat-review').click()
    expect(page.get_by_label('Learning topic')).to_have_value('Data Structures and Algorithms especially AVL and Red-Black trees')
    expect(page.locator('.planning-response')).to_contain_text(original)
    syllabus = page.get_by_label('Syllabus outline').input_value()
    assert 'AVL rotations' in syllabus and 'Red-Black insertion' in syllabus
    assert not sent, 'The original planning request must stay on the device'
    page.get_by_role('button', name='Review course draft').click()
    expect(page.get_by_role('heading', name='Review your curriculum')).to_be_visible()
    page.get_by_role('button', name='Back to chat').click()
    page.locator('#chat-question').fill('How does soil take in water?')
    page.locator('#chat-review').click()
    page.locator('#chat-send').click()
    expect(page.locator('.chat-message.pip .body')).to_have_text('Water enters the soil')
    assert first_chunk_written.is_set()
    expect(page.locator('#chat-status')).to_contain_text('writing')
    page.locator('#chat-stop').click()
    expect(page.locator('#chat-status')).to_contain_text('stopped')
    expect(page.locator('#chat-save')).to_be_disabled()
    allow_second_chunk.set()
    page.locator('#chat-retry').click()
    expect(page.locator('#chat-outbound')).to_have_value('How does soil take in water?')
    page.locator('#chat-send').click()
    expect(page.get_by_role('link',name='Hydrology lab notes')).to_have_attribute('href',source['url'])
    expect(page.locator('#chat-save')).to_be_enabled()
    page.goto(origin+'/study.html')
    page.get_by_role('button',name='Plan a course',exact=True).filter(visible=True).first.click()
    page.get_by_role('button',name='Advanced settings').click()
    page.get_by_label('Learning topic').fill('Watershed hydrology')
    page.get_by_role('button',name='Suggest an outline online').click()
    page.get_by_label('Public educational URLs (optional)').fill(source['url'])
    expect(page.get_by_label('Outbound outline details')).to_contain_text(source['url'])
    page.get_by_role('button',name='Send reviewed topic').click()
    page.get_by_text('Review exact module input').click()
    expect(page.get_by_text('Water into soil',exact=False).first).to_be_visible()
    page.get_by_role('button',name='Generate reviewed module').click()
    assert module_started.wait(5)
    page.get_by_label('Experience',exact=True).select_option('Reviewing')
    release_first_module.set()
    expect(page.get_by_role('status').filter(has_text='Planning preferences changed')).to_be_visible()
    expect(page.get_by_role('button',name='Generate reviewed module')).to_have_count(0)
    expect(page.get_by_role('button',name='Review complete online course')).to_have_count(0)
    page.get_by_role('button',name='Suggest an outline online').click()
    expect(page.get_by_label('Outbound outline details')).to_contain_text('Reviewing')
    page.get_by_role('button',name='Send reviewed topic').click()
    page.get_by_role('button',name='Generate reviewed module').click()
    expect(page.get_by_role('button',name='Review complete online course')).to_be_visible()
    page.get_by_label('Syllabus outline',exact=True).fill('Edited plan')
    expect(page.get_by_role('button',name='Review complete online course')).to_have_count(0)
    expect(page.get_by_role('status').filter(has_text='Planning preferences changed')).to_be_visible()
    page.get_by_role('button',name='Suggest an outline online').click()
    page.get_by_role('button',name='Send reviewed topic').click()
    page.get_by_role('button',name='Generate reviewed module').click()
    page.get_by_role('button',name='Review complete online course').click()
    expect(page.get_by_text('Which movement describes infiltration?')).to_be_visible()
    actions = page.locator('.web-plan-turn footer')
    for dimensions in ({'width':360,'height':580},{'width':1366,'height':768}):
        page.set_viewport_size(dimensions)
        assert actions.evaluate('footer => footer.getBoundingClientRect().top >= footer.previousElementSibling.getBoundingClientRect().bottom')
    page.set_viewport_size({'width':390,'height':844})
    with page.expect_popup() as popup:
        page.get_by_role('button',name='Approve course in new tab').click()
    course=popup.value
    expect(course.locator('#lesson-title')).to_have_text('Infiltration')
    expect(course.locator('#lesson-body')).to_contain_text(source['excerpt'])
    course.locator('#start-quiz').click()
    course.get_by_role('radio',name='Water running across pavement').check()
    course.locator('#submit-answer').click()
    expect(course.locator('#quiz-feedback')).to_contain_text('Not quite')
    course.locator('#ask-lesson').click()
    course.locator('#chat-review').click()
    expect(course.locator('#chat-public-links')).to_have_text(source['url'])
    expect(course.locator('#share-public-sources')).not_to_be_checked()
    course.locator('#share-public-sources').check()
    course.locator('#chat-send').click()
    expect(course.get_by_role('link',name='Hydrology lab notes')).to_be_visible()
    assert sent[-1]['input']=={'question':'Help me understand Infiltration.','sourceUrls':[source['url']]}
    course.locator('#chat-links').get_by_role('button',name='Remove',exact=True,include_hidden=True).evaluate('button=>button.click()')
    course.locator('#chat-question').fill('How does this process work?')
    course.locator('#chat-review').click()
    expect(course.locator('#chat-public-sources')).to_be_hidden()
    assert [row['type'] for row in sent] == ['chat','chat','outline','module','outline','module','outline','module','chat']
    assert sent[4]['input']['level']=='review'
    assert sent[6]['input']['level']=='review'
    assert sent[2]['input']=={'topic':'Watershed hydrology','level':'beginner','sourceUrls':[source['url']]}
    learner=browser.new_page(viewport={'width':1000,'height':740})
    learner.add_init_script('''(() => {
      localStorage.setItem('studypilot-current-learner','account-synthetic');
      sessionStorage.setItem('studypilot-current-learner','account-synthetic');
      sessionStorage.setItem('studypilot-hosted-workspace','1');
    })()''')
    learner.route('**/api/web-auth?action=session', lambda route: route.fulfill(json={'user':{'id':'synthetic'}}))
    memory_record={'revision':1,'profile':{'dailyMinutes':'35'},'memories':[]}
    learner_calls=[]
    def sync_memory(route):
        body=route.request.post_data_json
        assert body['expectedAccount']=='synthetic'
        learner_calls.append(body)
        if body['operation']=='save':
            assert body['revision']==memory_record['revision'] and body['approved']
            assert len(body['memories'])==1 and body['memories'][0]['topic']=='AVL deletion', body['memories']
            memory_record.update(revision=2, memories=body['memories'])
        route.fulfill(json=memory_record)
    learner.route('**/api/web-auth?action=learner',sync_memory)
    learner.goto(origin+'/study.html')
    learner.locator('#chat-question').fill('I already know BSTs but struggle with AVL deletion.')
    learner.locator('#chat-review').click()
    expect(learner.get_by_role('dialog',name='Review what Pip remembers')).to_be_visible()
    learner.get_by_role('checkbox',name='Practise').check()
    learner.get_by_role('button',name='Save selected memories').click()
    expect(learner.locator('#chat-status')).to_have_text('Selected learning memories saved.')
    learner.locator('#chat-question').fill(original)
    learner.locator('#chat-review').click()
    expect(learner.get_by_label('Minutes per day')).to_have_value('35')
    assert 'Guided practice with AVL deletion' in learner.get_by_label('Syllabus outline').input_value()
    learner.get_by_label('Change this outline').fill('I can study 20 minutes per day')
    learner.get_by_role('button',name='Preview change').click()
    expect(learner.get_by_text('35 to 20 minutes per day')).to_be_visible()
    learner.get_by_role('button',name='Decline',exact=True).click()
    expect(learner.get_by_label('Minutes per day')).to_have_value('35')
    learner.get_by_role('button',name='Preview change').click()
    learner.get_by_role('button',name='Apply change').click()
    expect(learner.get_by_label('Minutes per day')).to_have_value('20')
    learner.get_by_role('button',name='Undo change').click()
    expect(learner.get_by_label('Minutes per day')).to_have_value('35')
    learner.get_by_role('button',name='Review course draft').click()
    learner.get_by_role('button',name='Generate complete course').click()
    expect(learner.get_by_label('Outbound outline details')).to_contain_text('Red-Black trees')
    expect(learner.get_by_label('Outbound outline details')).not_to_contain_text('Guided practice')
    operations = [entry['operation'] for entry in learner_calls]
    assert operations[0] == 'read' and operations.count('save') == 1
    assert all(operation in ('read','save') for operation in operations)
    assert all(set(entry) == {'operation','expectedAccount'} for entry in learner_calls if entry['operation'] == 'read')
    browser.close()
    server.shutdown()
print('PASS progressive reply, stop, reviewed retry, citations, online module and assessment')
