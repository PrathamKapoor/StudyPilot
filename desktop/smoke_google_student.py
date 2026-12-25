"""Run the native Google sign-in smoke with a manually authorized Google account."""
import ctypes
import os
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

from smoke_student import ROOT, launch, screenshot, stop


def main():
    if not os.getenv("STUDYPILOT_NEON_AUTH_URL") and not os.getenv("PILOT_PACKAGED"):
        raise SystemExit("Set the Neon Auth URL first.")
    default = ROOT / ("node_modules/electron/dist/electron.exe" if sys.platform == "win32" else "node_modules/electron/dist/electron")
    executable = Path(os.environ.get("ELECTRON", default))
    passphrase = "Synthetic Google smoke local passphrase"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as scratch, sync_playwright() as pw:
        process, page = launch(pw, Path(scratch), executable)
        try:
            initial = page.get_by_role("button", name="Continue with Google")
            expect(initial).to_be_visible()
            screenshot(page, "desktop-auth")
            initial.click()
            print("Waiting for the tester to authorize Google in the system browser.", flush=True)
            expect(page.locator("#entry-auth-status")).to_contain_text("Signed in", timeout=190000)
            screenshot(page, "desktop-google-verified")
            page.fill("#profile-name", "Google development smoke")
            page.fill("#passphrase", passphrase)
            page.get_by_label("Link the signed-in account to this local profile").check()
            page.click("#profile-submit")
            expect(page.locator("#home-heading")).to_have_text("Welcome, Google development smoke.")
            assert page.evaluate("study.action('status').then(status => status.gatewayAuthenticated)")
            page.evaluate("study.action('learner-save', {preferredName:'Local smoke learner'})")
            print("Live Google sign-in and local profile linking completed from the desktop entry screen.", flush=True)
        finally:
            stop(process)
        process, page = launch(pw, Path(scratch), executable)
        try:
            page.fill("#passphrase", passphrase)
            page.locator("#passphrase").press("Enter")
            expect(page.locator("#home-heading")).to_have_text("Welcome, Local smoke learner.")
            assert not page.evaluate("study.action('status').then(status => status.gatewayAuthenticated)")
            print("Local learner profile survived restart. The hosted session cleared.", flush=True)
        finally:
            stop(process)


if __name__ == "__main__":
    if sys.platform == "win32":
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    main()
