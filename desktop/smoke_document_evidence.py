"""Check the offline source comparison in the Windows document reader."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas

from smoke_semester_student import choose_file
from smoke_student import ROOT, launch, stop


QUESTION = 'What balance factor is allowed in an AVL tree?'


def make_pdf(path, lines):
    pdf = Canvas(str(path))
    for index, line in enumerate(lines):
        pdf.drawString(50, 750 - index * 20, line)
    pdf.save()


def main():
    electron = Path(os.getenv('ELECTRON', ROOT / 'node_modules/electron/dist/electron.exe'))
    with TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as playwright:
        root = Path(folder)
        reference, draft = root / 'AVL reference.pdf', root / 'Unreviewed notes.pdf'
        make_pdf(reference, ['For every vertex in an AVL tree the absolute difference',
                             'between left and right subtree heights is at most one.'])
        make_pdf(draft, ['An AVL tree balance factor of 2 is allowed.'])
        process, page = launch(playwright, root / 'profile', electron)
        try:
            page.context.route('https://**/*', lambda route: route.abort())
            page.fill('#profile-name', 'Evidence learner')
            page.fill('#passphrase', 'Synthetic evidence test phrase')
            page.click('#profile-submit')
            expect(page.locator('#home-heading')).to_be_visible()
            page.fill('#question', 'Plan a course on AVL trees')
            page.locator('#question').press('Enter')
            advanced = page.get_by_role('button', name='Advanced settings')
            guided = page.get_by_role('button', name='Use guided planning')
            expect(advanced.or_(guided)).to_be_visible()
            if advanced.is_visible():
                advanced.click()
            page.get_by_role('button', name='Review course draft').click()
            page.get_by_role('button', name='Approve course', exact=True).click()
            expect(page.locator('#lesson-title')).to_be_visible()
            page.get_by_role('button', name='Add context', exact=True).click()
            for source in (reference, draft):
                choose_file(page, 'Add local document', source)
                expect(page.get_by_text(source.name, exact=True)).to_be_visible()
            dialog = page.locator('#dialog')
            question = dialog.get_by_label('Question for your documents')
            question.fill(QUESTION)
            find = dialog.get_by_role('button', name='Find evidence in course documents')
            find.click()
            expect(dialog).to_contain_text('These passages disagree')
            expect(dialog).to_contain_text('AVL reference.pdf · page 1')
            expect(dialog).to_contain_text('Unreviewed notes.pdf · page 1')
            dialog.get_by_text(draft.name, exact=True).click()
            dialog.get_by_role('button', name='Use selected text in chat').click()
            expect(page.get_by_role('button', name='Selected passage ×', exact=True)).to_be_visible()
            print('PASS native PDF conflict display, page attribution and linked passage.')
        finally:
            stop(process)


if __name__ == '__main__':
    main()
