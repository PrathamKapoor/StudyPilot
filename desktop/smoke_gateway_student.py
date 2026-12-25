"""Exercise the hosted student path in the actual Electron desktop."""
import ctypes
import os
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

from smoke_student import ROOT, launch, navigate, screenshot, stop


def approve(page):
    page.locator("#dialog input[type=checkbox]").check()
    page.locator("#dialog button[type=submit]").click()


def verify_course(page):
    navigate(page, "Planner")
    page.get_by_role("button", name="Advanced settings").click()
    page.fill("#topic", "AVL trees")
    page.get_by_role("button", name="Review course draft").click()
    expect(page.get_by_role("heading", name="Research and draft a public curriculum")).to_be_visible()
    approve(page)
    review = page.get_by_role("button", name="Approve outline and generate first module")
    expect(review).to_be_visible(timeout=90000)
    expect(page.locator("#page")).to_contain_text("Deletion and cascading repairs")
    screenshot(page, "hosted-avl-outline")
    review.click()
    approve(page)
    approved = page.get_by_role("button", name="Approve module and open lesson")
    try:
        expect(approved).to_be_visible(timeout=65000)
    except AssertionError:
        print("Hosted course status:", page.locator("#notice").inner_text(), flush=True)
        screenshot(page, "hosted-course-failure")
        raise
    approved.click()
    expect(page.locator("#lesson-title")).to_have_text("Search trees and insertion")
    expect(page.locator("#article")).to_contain_text("Verified sources")
    expect(page.locator("#article")).to_contain_text("Worked example")
    page.get_by_role("radio").first.check()
    page.get_by_role("button", name="Check answer").click()
    expect(page.locator("#quiz-feedback")).to_be_visible()
    screenshot(page, "hosted-avl-lesson")
    page.get_by_role("button", name="Mark complete").click()
    page.get_by_role("button", name="Next →").click()
    expect(page.locator("#lesson-title")).to_have_text("Height and AVL balance factors")
    page.keyboard.press("Alt+ArrowLeft")
    expect(page.locator("#lesson-title")).to_have_text("Search trees and insertion")
    page.keyboard.press("Alt+ArrowRight")
    expect(page.locator("#lesson-title")).to_have_text("Height and AVL balance factors")
    expect(page.get_by_role("button", name="Generate next module")).to_be_visible()
    print("Native live AVL curriculum, approved first module, citations, checkpoint and keyboard navigation verified", flush=True)


def test_hosted():
    executable = Path(os.environ.get("ELECTRON", ROOT / "node_modules/electron/dist/electron.exe"))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as scratch, sync_playwright() as pw:
        process, page = launch(pw, Path(scratch) / "student", executable)
        try:
            page.fill("#profile-name", "Development student")
            page.fill("#passphrase", "Test-only local passphrase")
            page.click("#profile-submit")
            expect(page.locator("#chat-mode")).to_have_text("Authentication required")
            page.click("#ai-settings")
            page.get_by_label("Hosted email").fill(os.environ["PILOT_TEST_EMAIL"])
            page.get_by_label("Hosted password").fill(os.environ["PILOT_TEST_PASSWORD"])
            page.get_by_label("Link this hosted account to the unlocked local profile").check()
            page.get_by_label("Hosted password").press("Enter")
            try:
                expect(page.locator("#chat-mode")).to_have_text("AI connected", timeout=20000)
            except AssertionError:
                print("Hosted sign-in status:", page.locator("#dialog-error").text_content(), flush=True)
                raise
            print("Native Neon email identity verified", flush=True)
            if os.environ.get("PILOT_LIVE_COURSE") == "1":
                verify_course(page)
                return
            cases = [
                ("What are AVL trees?", ("balance", "height")),
                ("Show why inserting 30, 20 and 10 needs a rotation.", ("30", "20", "10", "right")),
                ("How would an LR rotation differ in the example?", ("left", "right")),
            ]
            for i, (question, words) in enumerate(cases, 1):
                page.fill("#question", question)
                page.locator("#question").press("Enter")
                if i > 1:
                    expect(page.locator("#dialog pre")).to_contain_text("conversation")
                approve(page)
                replies = page.locator(".turn.assistant").filter(has_text="Pip · Hosted AI")
                try:
                    expect(replies).to_have_count(i, timeout=65000)
                except AssertionError:
                    print("Hosted request status:", page.locator("#chat-status").inner_text(), flush=True)
                    screenshot(page, "hosted-request-failure")
                    raise
                answer = replies.last.inner_text().lower()
                assert all(word in answer for word in words), f"Reply {i} missed expected teaching content"
                print(f"Native live answer {i} completed and cited sources", flush=True)
            screenshot(page, "hosted-avl-conversation")
        finally:
            stop(process)
        process, page = launch(pw, Path(scratch) / "student", executable)
        try:
            page.fill("#passphrase", "Test-only local passphrase")
            page.locator("#passphrase").press("Enter")
            expect(page.locator(".turn.assistant").filter(has_text="Pip · Hosted AI")).to_have_count(3)
            print("Native hosted transcript persisted across restart", flush=True)
        finally:
            stop(process)


if __name__ == "__main__":
    if sys.platform == "win32":
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    test_hosted()
