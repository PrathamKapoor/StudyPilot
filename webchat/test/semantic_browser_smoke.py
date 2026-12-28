"""Run the pinned WASM model with real Chromium and enforce same-origin assets."""
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

WEB = Path(__file__).resolve().parents[1]
PUBLIC = WEB / 'public'
CSP = json.loads((WEB / 'vercel.json').read_text())['headers'][0]['headers'][-1]['value']
if not (PUBLIC / 'dist/semantic-worker.js').is_file():
    raise SystemExit('Build with the pinned semantic assets before running this browser test.')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC, **kwargs)

    def end_headers(self):
        self.send_header('Content-Security-Policy', CSP)
        super().end_headers()

    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context()
    page = context.new_page()
    origin = f'http://127.0.0.1:{server.server_port}'
    unexpected = []

    def check(route):
        if route.request.url.startswith(origin + '/') and route.request.method == 'GET':
            route.continue_()
        else:
            unexpected.append(route.request.url)
            route.abort()

    context.route('**/*', check)
    page.goto(origin + '/dist/semantic/tokenizer_config.json')
    scores = page.evaluate("""
      async () => {
        const worker = new Worker('/dist/semantic-worker.js', {type:'module'});
        const query = 'How do I remove a node from an AVL tree?';
        const texts = [query, 'AVL deletion', 'DNA deletion', 'AVL rotations', 'Medieval trade routes'];
        const started = performance.now();
        function embed(id) {
          return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(Error('Local worker timed out')), 20000);
            worker.onerror = error => { clearTimeout(timeout); reject(Error(error.message)); };
            worker.onmessage = ({data}) => {
              clearTimeout(timeout);
              if(data.id === id && data.vectors) resolve(data.vectors);
              else reject(Error('The worker returned no vectors'));
            };
            worker.postMessage({id,texts});
          });
        }
        try {
          const vectors = await embed(1);
          const cold = performance.now() - started;
          const next = performance.now();
          await embed(2);
          const similarities = vectors.slice(1).map(vector =>
            vector.reduce((sum, value, index) => sum + value * vectors[0][index], 0));
          return {cold, warm:performance.now()-next, similarities, dimension:vectors[0].length};
        } finally {
          worker.terminate();
        }
      }
    """)
    assert scores['dimension'] == 384, scores
    assert scores['similarities'][0] > max(scores['similarities'][1:]), scores
    assert not unexpected, unexpected
    page.goto(origin + '/study.html')
    request = 'Can you organise a learning path on sediment transport?'
    page.locator('#chat-question').fill(request)
    page.locator('#chat-review').click()
    route = page.get_by_role('dialog', name='Plan a course?')
    expect(route).to_be_visible()
    route.get_by_role('button', name='Continue as chat').click()
    expect(page.locator('#chat-consent')).to_be_visible()
    page.locator('#chat-cancel').click()
    expect(page.locator('#chat-question')).to_have_value(request)
    page.locator('#chat-review').click()
    route.get_by_role('button', name='Open course planner').click()
    page.get_by_role('button', name='Step 1: Topic').click(timeout=12000)
    expect(page.get_by_label('Learning topic')).to_have_value('sediment transport', timeout=12000)
    expect(page.locator('.planning-response')).to_contain_text(request)
    page.goto(origin + '/study.html')
    request = 'Open up a new course card for Introductory Marine Ecology with Professor Alvarez.'
    page.locator('#chat-question').fill(request)
    page.locator('#chat-review').click()
    page.get_by_role('button', name='Step 1: Topic').click(timeout=12000)
    expect(page.get_by_label('Learning topic')).to_have_value('Introductory Marine Ecology')
    page.goto(origin + '/study.html')
    request = 'plan a course for me to lean DSA especially AV;L and RB treees'
    page.locator('#chat-question').fill(request)
    page.locator('#chat-review').click()
    expect(page.get_by_label('Learning topic')).to_have_value('Data Structures and Algorithms especially AVL and Red-Black trees')
    page.goto(origin + '/study.html')
    page.locator('#chat-question').fill('Quiz me on what I just studied.')
    page.locator('#chat-review').click()
    expect(page.locator('#chat-status')).to_have_text('Import study notes before starting recall practice.')
    assert not unexpected, unexpected
    print(json.dumps(scores))
    browser.close()
    server.shutdown()
