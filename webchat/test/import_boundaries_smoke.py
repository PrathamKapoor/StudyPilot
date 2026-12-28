"""Exercise documented import limits in the real browser, without network inference."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen import canvas

PUBLIC = Path(__file__).resolve().parents[1] / 'public'


def pdf(pages, readable=True):
    stream = BytesIO()
    document = canvas.Canvas(stream)
    for page in range(pages):
        if readable:
            document.drawString(72, 720, f'Synthetic page {page + 1}: academic material.')
        else:
            document.rect(72, 650, 100, 100, fill=1)
        document.showPage()
    document.save()
    return stream.getvalue()


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=PUBLIC)) as server, sync_playwright() as playwright:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page()
    page.goto(f'http://127.0.0.1:{server.server_port}/study.html')
    upload = page.locator('#chat-upload')
    results = page.locator('#import-results')

    upload.set_input_files([{'name':f'file-{i}.txt','mimeType':'text/plain','buffer':b'Synthetic course material.'} for i in range(11)])
    expect(results).to_contain_text('10 of 11 imported')
    expect(results).to_contain_text('file-10.txt')
    expect(results).to_contain_text('10 files per batch')
    for i in range(11):
        expect(results).to_contain_text(f'file-{i}.txt')

    upload.set_input_files({'name':'long.txt','mimeType':'text/plain','buffer':b'x'*60500})
    expect(results).to_contain_text('60000 characters retained')
    expect(results).to_contain_text('truncated, paste remaining text')

    upload.set_input_files({'name':'pages.pdf','mimeType':'application/pdf','buffer':pdf(31)})
    expect(results).to_contain_text('pages 1–30 of 31')
    expect(results).to_contain_text('truncated, paste remaining text')

    upload.set_input_files({'name':'scan.pdf','mimeType':'application/pdf','buffer':pdf(1,False)})
    expect(results).to_contain_text('0 of 1 imported')
    expect(results).to_contain_text('No readable text. Run OCR or paste text.')

    upload.set_input_files([
        {'name':'classes.csv','mimeType':'text/csv','buffer':b'day,course,start,end\nMonday,Math,09:00,10:00'},
        {'name':'notes.json','mimeType':'application/json','buffer':b'{"subject":"Math","topic":"algebra"}'},
    ])
    expect(results).to_contain_text('2 of 2 imported')
    expect(results).to_contain_text('classes.csv')
    expect(results).to_contain_text('notes.json')
    print('PASS explicit per-file results, batch limit, 60,000-character and 30-page clipping, scanned PDF warning, and CSV/JSON import.')
    browser.close()
    server.shutdown()
