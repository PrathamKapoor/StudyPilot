"""Run the native Google sign-in smoke with a manually authorized Google account."""
import ctypes
import os
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

from smoke_student import ROOT, launch, stop


def main():
    if not os.getenv("STUDYPILOT_GATEWAY_URL") or not os.getenv("STUDYPILOT_NEON_AUTH_URL"):
        raise SystemExit("Set the development gateway and Neon Auth URLs first.")
    default = ROOT / ("node_modules/electron/dist/electron.exe" if sys.platform == "win32" else "node_modules/electron/dist/electron")
    executable = Path(os.environ.get("ELECTRON", default))
    passphrase = "Synthetic Google smoke local passphrase"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as scratch, sync_playwright() as pw:
        process, page = launch(pw, Path(scratch), executable)
        try:
            page.fill("#profile-name", "Google development smoke")
            page.fill("#passphrase", passphrase)
            page.click("#profile-submit")
            expect(page.locator("#chat-mode")).to_have_text("Authentication required")
            page.evaluate("study.action('learner-save', {preferredName:'Local smoke learner'})")
            page.click("#ai-settings")
            page.get_by_label("Link this hosted account to the unlocked local profile").check()
            page.get_by_role("button", name="Continue with Google").click()
            print("Waiting for the tester to authorize Google in the system browser.", flush=True)
            expect(page.locator("#chat-mode")).to_have_text("AI connected", timeout=190000)
            assert page.evaluate("study.action('status').then(status => status.gatewayAuthenticated)")
            print("Live Google sign-in completed and the gateway verified the hosted identity.", flush=True)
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
