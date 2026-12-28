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


def pdf_document(name, *lines):
    data = BytesIO()
    pdf = Canvas(data)
    for i, line in enumerate(lines):
        pdf.drawString(50, 750 - i * 20, line)
    pdf.save()
    return {'name': name, 'mimeType': 'application/pdf', 'buffer': data.getvalue()}


documents = [
    pdf_document('graph-reference.pdf', 'Breadth-first search finds shortest paths in an unweighted graph.'),
    pdf_document('tree-lecture.pdf', 'For every vertex in an AVL tree the absolute difference',
                 'between left and right subtree heights is at most one.'),
    pdf_document('unreviewed-notes.pdf', 'An AVL tree balance factor of 2 is allowed.'),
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
    find('What balance factor is allowed in an AVL tree?')
    expect(evidence).to_contain_text('These passages disagree')
    expect(evidence).to_contain_text('tree-lecture.pdf · page 1')
    expect(evidence).to_contain_text('unreviewed-notes.pdf · page 1')
    evidence.get_by_role('button', name='Link passage', exact=True).first.click()
    find('What balance factor is allowed in an AVL tree?')
    expect(evidence.locator('blockquote')).to_have_count(2)
    expect(evidence).to_contain_text('These passages disagree')
    page.locator('#show-materials').click()
    page.once('dialog', lambda dialog: dialog.accept())
    page.get_by_role('button', name='Remove unreviewed-notes.pdf', exact=True).click()
    find('Which balance factor is permitted in an AVL tree?')
    expect(evidence).to_contain_text('Related local passages')
    expect(evidence).not_to_contain_text('unreviewed-notes.pdf')
    assert not any(method != 'GET' for method, _ in outbound), outbound
    print('PASS exact-page PDF evidence, absent birthday support, conflicting AVL claims and source revocation.')
    browser.close()
    server.shutdown()
