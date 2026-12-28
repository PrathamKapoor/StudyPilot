"""Check public gateway discovery in the extracted Windows application."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from smoke_student import launch, stop


def verify():
    if not os.environ.get("PILOT_PACKAGED"):
        raise RuntimeError("Use an extracted StudyPilot Windows package.")
    for name in ("STUDYPILOT_GATEWAY_URL", "STUDYPILOT_NEON_AUTH_URL", "STUDYPILOT_AUTH_ORIGIN"):
        os.environ.pop(name, None)
    with TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as browser:
        process, page = launch(browser, Path(folder), Path(os.environ["ELECTRON"]))
        try:
            assert page.evaluate("window.study.action('entry-auth-status')") == {"available": True}
            assert page.evaluate("window.study.action('gateway-check')") == "authentication_required"
            page.fill('#profile-name', 'Portable guest')
            page.fill('#passphrase', 'Synthetic portable guest profile')
            page.click('#profile-submit')
            expect(page.locator('#chat-mode')).to_have_text('Offline lesson help')
        finally:
            stop(process)
    print("Packaged desktop discovers its production sign-in and gateway without environment configuration.")


if __name__ == "__main__":
    verify()
