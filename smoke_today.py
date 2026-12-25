"""Browser acceptance for StudyRelay's student entry points."""
import os, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from server import create_server
from carry import Book

with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
    for width in (390, 1440):
        path = Path(folder) / f"{width}.sqlite"
        server, keys = create_server(path)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            key = next(k for k, (_, role) in keys.items() if role == "owner")
            book = Book(path)
            book.change("demo", "save", "Language", 0, "Hindi")
            page = browser.new_page(viewport={"width":width,"height":940})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(f"http://127.0.0.1:{server.server_port}/#{key}")
            expect(page.locator("#subject option")).to_have_count(7)
            page.click("#example")
            expect(page.locator(".session")).to_have_count(3)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if os.environ.get("SHOTS"):
                page.screenshot(path=f"{os.environ['SHOTS']}/today-{width}.png",full_page=True)
            page.locator(".session input").first.check()
            page.get_by_text("Save plans on this browser").click()
            page.reload()
            expect(page.locator(".session input").first).to_be_checked()
            page.click("[data-mode=miss]")
            page.fill("#course","Economics")
            page.fill("#syllabus","Supply and demand\nInflation")
            page.click("#make")
            page.click("#agenda summary")
            assert "Inflation" in page.input_value("#agenda textarea")
            page.click("[data-mode=tutor]")
            page.fill("#stuck","Explain the second rotation")
            page.click("#brief button")
            expect(page.locator("#agenda textarea")).to_be_visible()
            assert "Hindi" not in page.input_value("#agenda textarea")
            book.change("demo","share","Language",1,role="tutor")
            page.click("#brief button")
            expect(page.locator("#agenda textarea")).to_have_value("I’m studying AVL rotations.\nExplain the second rotation\nPlease explain in Hindi.")
            assert not errors,errors
            page.close()
            print("PASS student workflows",width)
        finally:
            server.shutdown()
            server.server_close()
    browser.close()
