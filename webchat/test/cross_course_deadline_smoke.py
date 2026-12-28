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
    url=f'http://127.0.0.1:{server.server_port}'
    context.route('**/api/**', lambda r:r.abort())
    p=context.new_page()
    p.set_default_timeout(8000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url+'/study.html')
    from reportlab.pdfgen.canvas import Canvas
    from io import BytesIO
    p.context.clock.set_fixed_time(datetime.fromisoformat('2031-04-06T10:00:00+05:30'))
    p.context.on('dialog',lambda d:d.accept())
    def file(name,text):return dict(name=name,mimeType='text/plain',buffer=text.encode())
    out=BytesIO()
    c=Canvas(out)
    c.drawString(55,765,'1. Thermodynamics')
    c.drawString(55,725,'In an isolated pair, heat flows from the hotter object to the colder object.')
    c.save()
    def draft(topic,files,due=None,blocked=False):
     p.goto(url+'/study.html');p.set_input_files('#chat-upload',files)
     expect(p.locator('#import-results')).to_contain_text(str(len(files))+' of '+str(len(files)))
     p.locator('#plan-new').click();p.get_by_text('Advanced settings').click()
     p.get_by_label('Learning topic').fill(topic)
     p.get_by_label('Minutes per day').fill('30')
     if due:p.get_by_label('Target date').fill(due)
     for box in p.locator('.web-planner input[type=checkbox]').all():box.check()
     p.get_by_text('Review course draft').click()
     if blocked:
      p.evaluate('window.open=()=>null')
      p.get_by_text('Approve course').click()
      f=p
     else:
      with p.expect_popup() as opened:p.get_by_text('Approve course').click()
      f=opened.value
     f.set_default_timeout(5000)
     expect(f.locator('#course-title')).to_have_text(topic)
     return f
    f=draft('Records studio',[file('tree.txt','1. Database indexing\nAn index can accelerate data retrieval.')],'2031-04-07')
    f.close()
    f=draft('HT471 Energy transfer',[dict(name='cycle.pdf',mimeType='application/pdf',buffer=out.getvalue()),file('rooms.csv','Subject,Code,Day,Start,End,Room\r\n"Energy, transport",HT471,Monday,17:00,18:00,H62'),file('first.txt','R7 issued 1 April 2031. HT471 exam on 10 April 2031.'),file('update.txt','R8 issued 3 April 2031. Correction to R7. HT471 exam moved to 8 April 2031 at 18:30.')],blocked=True)
    print('PASS two approved courses and blocked popup')
    f.locator('#chat-question').evaluate("e=>e.value='HT471 exam kab?'")
    f.locator('#study-evidence').evaluate('e=>e.click()')
    ev=f.locator('#evidence-box')
    print(ev.text_content()[:350])
    assert '8 April 2031' in ev.locator('strong').first.text_content()
    ev.get_by_text('Confirm',exact=True).last.evaluate('e=>e.click()')
    f.click('#tab-plan')
    f.locator('#calendar-fields textarea').first.fill('2031-04-07 17:00 18:25\n2031-04-08 18:00 18:30')
    f.locator('#calendar-fields textarea').nth(2).fill('Independent task, 15, 2031-04-08')
    f.get_by_text('Commit timetable').click()
    status=f.locator('#calendar-status')
    before=status.text_content()
    print(before)
    assert '18:00–18:25' in before and 'Records studio' in before
    f.locator('#course-list').get_by_role('button',name='Records studio',exact=True).click()
    f.click('#tab-plan')
    expect(f.locator('#schedule')).to_contain_text('already reserves time')
    f.click('#tab-lesson')
    f.click('#start-quiz')
    f.locator('#quiz-options input').first.check()
    f.locator('#course-list').get_by_role('button',name='HT471 Energy transfer',exact=True).click()
    f.click('#tab-plan')
    expect(f.locator('#calendar-status')).to_have_text(before)
    f.locator('#course-list').get_by_role('button',name='Records studio',exact=True).click()
    f.click('#start-quiz')
    correct=f.evaluate("""() => {const d=JSON.parse(Object.entries(localStorage).find(([k])=>k.includes('studypilot-courses-v1'))[1]);return d.custom.find(c=>c.title==='Records studio').modules[0].lessons[0].quiz.correct}""")
    f.locator(f'#quiz-options input[value="choice-{correct}"], #quiz-options input[value="{correct}"]').check()
    f.click('#submit-answer')
    expect(f.locator('#quiz-feedback')).to_contain_text('Correct')
    f.locator('#course-list').get_by_role('button',name='HT471 Energy transfer',exact=True).click()
    f.click('#tab-plan')
    expect(f.locator('#calendar-status')).to_contain_text('previous timetable is no longer current')
    expect(f.locator('#schedule')).to_contain_text('Review and recommit')
    f.reload()
    f.click('#tab-plan')
    expect(f.locator('#calendar-status')).to_contain_text('previous timetable is no longer current')
    expect(f.locator('#calendar-status')).to_contain_text('Records studio')
    expect(f.locator('#calendar-fields textarea').nth(2)).to_have_value('Independent task, 15, 2031-04-08')
    f.get_by_text('Commit timetable').click()
    expect(f.locator('#calendar-status')).to_contain_text('Independent task')
    f.evaluate("""() => {
      const [key,value]=Object.entries(localStorage).find(([k])=>k.includes('studypilot-courses-v1'));
      const d=JSON.parse(value), a=d.custom.find(c=>c.title==='Records studio');
      const b=d.custom.find(c=>c.title==='HT471 Energy transfer');
      const state=d.progress[b.id], cal=state.calendar;
      cal.dependencies=cal.dependencies.map(id=>id===a.id?'ds':id);
      d.progress.ds={lessons:{},seconds:0,attempts:0,correct:0,catalogSources:structuredClone(a.sources)};
      d.consent.push('ds');localStorage.setItem(key,JSON.stringify(d));
    }""")
    f.reload()
    f.locator('#course-list').get_by_role('button',name='Data structures & algorithms',exact=True).click()
    f.click('#start-quiz')
    f.locator('#quiz-options input').first.check()
    f.locator('#course-list').get_by_role('button',name='HT471 Energy transfer',exact=True).click()
    f.click('#tab-plan')
    expect(f.locator('#calendar-status')).to_contain_text('Independent task')
    expect(f.locator('#calendar-status')).not_to_contain_text('no longer current')
    f.evaluate("""() => {
      const [key,value]=Object.entries(localStorage).find(([k])=>k.includes('studypilot-courses-v1'));
      const d=JSON.parse(value), b=d.custom.find(c=>c.title==='HT471 Energy transfer');
      b.sources=[]; delete b.deadline;
      d.progress[b.id].confirmed=[]; d.progress[b.id].targetDate='';
      d.progress[b.id].calendarInvalidated=true;
      localStorage.setItem(key,JSON.stringify(d));
    }""")
    f.reload()
    f.locator('#course-list').get_by_role('button',name='HT471 Energy transfer',exact=True).click()
    f.click('#tab-plan')
    expect(f.locator('#schedule')).to_contain_text('Review and recommit')
    assert not errors,errors
    print('PASS cross-course reservation warning and dependent timetable invalidation after completed lesson and restart')
    browser.close()
    server.shutdown()
