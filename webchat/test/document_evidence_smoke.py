"""Exercise local document ranking and conflict display through the browser."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


data = BytesIO()
pdf = Canvas(data)
pdf.drawString(50, 750, 'Breadth-first search finds shortest paths in an unweighted graph.')
pdf.save()
documents = [
    {'name': 'graph-reference.pdf', 'mimeType': 'application/pdf', 'buffer': data.getvalue()},
    {'name': 'tree-lecture.txt', 'mimeType': 'text/plain', 'buffer':
        b'An AVL tree has a balance factor of at most 1 in absolute value.'},
    {'name': 'unreviewed-notes.txt', 'mimeType': 'text/plain', 'buffer':
        b'An AVL tree permits a balance factor of 2 and remains balanced.'},
]
public = Path(__file__).resolve().parents[1] / 'public'
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=public)) as server, sync_playwright() as playwright:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page()
    origin = f'http://127.0.0.1:{server.server_port}'
    outbound = []

    def local_only(route):
        request = route.request
        if request.url.startswith(origin + '/') and request.method == 'GET' and '/api/' not in request.url:
            route.continue_()
        else:
            outbound.append((request.method, request.url))
            route.abort()

    page.route('**/*', local_only)
    page.goto(origin + '/study.html')
    page.locator('#chat-upload').set_input_files(documents)
    expect(page.locator('#import-results')).to_contain_text('3 of 3 imported')
    evidence = page.locator('#evidence-box')

    def find(question):
        page.locator('#chat-question').fill(question)
        page.locator('#study-evidence').click()

    find('Fewest hops between two nodes')
    expect(evidence).to_contain_text('graph-reference.pdf · page 1')
    expect(evidence).to_contain_text('Breadth-first search')
    find('AVL tree inventor birthday')
    expect(evidence).to_contain_text('No local passage supports an answer')
    expect(evidence).not_to_contain_text('balance factor')
    find('Which balance factor is permitted in an AVL tree?')
    expect(evidence).to_contain_text('These passages disagree')
    expect(evidence).to_contain_text('tree-lecture.txt')
    expect(evidence).to_contain_text('unreviewed-notes.txt')
    page.locator('#show-materials').click()
    page.once('dialog', lambda dialog: dialog.accept())
    page.get_by_role('button', name='Remove unreviewed-notes.txt', exact=True).click()
    find('Which balance factor is permitted in an AVL tree?')
    expect(evidence).to_contain_text('Related local passages')
    expect(evidence).not_to_contain_text('unreviewed-notes.txt')
    assert not any(method != 'GET' for method, _ in outbound), outbound
    print('PASS exact-page PDF evidence, absent birthday support, conflicting AVL claims and source revocation.')
    browser.close()
    server.shutdown()
