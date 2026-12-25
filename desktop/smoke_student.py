"""Verify the student workspace in Electron using temporary local profiles."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SIZES = [(1366, 768), (1440, 900), (1920, 1080), (800, 675)]
SCREENSHOTS = os.getenv("PILOT_STUDENT_SCREENSHOTS")


def screenshot(page, name):
    if SCREENSHOTS:
        page.screenshot(path=str(Path(SCREENSHOTS) / (name + ".png")))


def launch(pw, folder, executable):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {**os.environ, "STUDYPILOT_DESKTOP_TEST": "1"}
    env.pop("STUDYPILOT_TEST_LEGACY", None)
    args = [str(executable)]
    if not os.getenv("PILOT_PACKAGED"):
        args.append(str(ROOT))
    args.extend(["--enable-unsafe-swiftshader", "--use-angle=swiftshader",
                 f"--remote-debugging-port={port}", f"--user-data-dir={folder}"])
    process = subprocess.Popen(args, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                urlopen(f"http://127.0.0.1:{port}/json/version", timeout=.3).close()
                break
            except OSError:
                time.sleep(.2)
        else:
            raise RuntimeError("Electron debugging endpoint unavailable")
        browser = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
        context = browser.contexts[0]
        page = context.pages[0] if context.pages else context.wait_for_event("page")
        page.wait_for_url("studypilot://app/desktop/student.html")
        page.set_viewport_size({"width": 1440, "height": 900})
        return process, page
    except Exception:
        stop(process)
        raise


def stop(process):
    if sys.platform == "win32":
        subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    else:
        process.terminate()
    process.wait(timeout=10)


def navigate(page, label):
    page.locator("#navigation").get_by_role("button", name=label, exact=True).click()


def create_course(page, topic):
    page.fill("#topic", topic)
    page.get_by_role("button", name="Review course draft").click()
    expect(page.get_by_label("Course title")).to_have_value(topic)
    page.get_by_label("Minutes per day").fill("20")
    page.get_by_role("button", name="Approve course").click()
    expect(page.locator("#lesson-title")).to_be_visible()


if __name__ == "__main__":
    default = ROOT / ("node_modules/electron/dist/electron.exe" if sys.platform == "win32" else "node_modules/electron/dist/electron")
    executable = Path(os.environ.get("ELECTRON", str(default)))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as scratch, sync_playwright() as pw:
        folder = Path(scratch) / "student"
        process, page = launch(pw, folder, executable)
        faults = []
        page.on("pageerror", lambda error: faults.append(str(error)))
        try:
            expect(page.locator("#profile-title")).to_have_text("Create a local profile")
            screenshot(page, "01-local-profile")
            page.fill("#profile-name", "River")
            page.fill("#passphrase", "A synthetic study passphrase")
            page.click("#profile-submit")
            expect(page.locator("#page-title")).to_have_text("Plan a course")
            screenshot(page, "02-first-course")
            assert page.evaluate("window.pilot === undefined && typeof require === 'undefined'")
            create_course(page, "AVL trees")
            expect(page.locator("#lesson-title")).to_have_text("Tree height and balance")
            page.get_by_role("button", name="Mark complete").click()
            page.get_by_role("button", name="Next →").click()
            expect(page.locator("#lesson-title")).to_have_text("AVL rotations")
            expect(page.locator("#pip-canvas")).to_have_attribute("data-rendered", "true", timeout=25000)
            for width, height in SIZES:
                page.set_viewport_size({"width": width, "height": height})
                box = page.locator("#player").bounding_box()
                assert box and box["height"] <= height
                assert page.evaluate("document.documentElement.scrollHeight === innerHeight")
                if width >= 1366:
                    for target, ratio in (("#outline", .14), ("#reader", .56), ("#assistant", .30)):
                        panel = page.locator(target).bounding_box()
                        assert panel and abs(panel["width"] / (width - 12) - ratio) < .02, (target, panel)
                    assert page.locator("#composer").bounding_box()["y"] < height
                    assert page.locator("#article").bounding_box()["x"] + page.locator("#article").bounding_box()["width"] <= page.locator("#pip-overlay").bounding_box()["x"]
                else:
                    expect(page.locator("#outline")).to_be_hidden()
                    expect(page.locator("#assistant")).to_be_hidden()
                    page.click("#toggle-assistant")
                    expect(page.locator("#question")).to_be_focused()
                    page.click("#close-assistant")
                screenshot(page, f"03-course-{width}")
            page.set_viewport_size({"width": 1440, "height": 900})
            handle = page.locator("#index-handle")
            width_before = page.locator("#outline").bounding_box()["width"]
            handle.press("ArrowRight")
            assert page.locator("#outline").bounding_box()["width"] > width_before
            handle.press("ArrowLeft")
            page.get_by_role("button", name="Timetable").click()
            page.get_by_label("Minutes available per day").fill("15")
            page.get_by_role("button", name="Preview new limit").click()
            expect(page.locator("#dialog")).to_contain_text("Day 1 · 15 min")
            page.get_by_role("button", name="Accept timetable").click()
            expect(page.locator("#dialog")).to_be_hidden()
            page.fill("#question", "What makes LL and LR different?")
            page.locator("#question").press("Enter")
            expect(page.locator("#transcript")).to_contain_text("heavy branch")
            page.fill("#question", "Show an example")
            page.locator("#question").press("Enter")
            expect(page.locator("#transcript .turn")).to_have_count(4)
            screenshot(page, "04-chat")
            page.get_by_role("radio").first.check()
            page.get_by_role("button", name="Check answer").click()
            expect(page.locator("#quiz-feedback")).to_contain_text("Try again")
            screenshot(page, "05-checkpoint")
            page.get_by_role("button", name="Retry checkpoint").click()
            page.get_by_role("radio").nth(1).check()
            page.get_by_role("button", name="Check answer").click()
            expect(page.locator("#quiz-feedback")).to_contain_text("Correct")
            page.get_by_role("button", name="Notes", exact=True).click()
            page.locator("#dialog textarea").fill("Practice the zig-zag case tomorrow.")
            page.get_by_role("button", name="Save note").click()
            navigate(page, "Planner")
            create_course(page, "Introductory thermodynamics")
            expect(page.locator("#lesson-title")).to_have_text("Systems and boundaries")
            page.fill("#question", "Show an example")
            page.locator("#question").press("Enter")
            expect(page.locator("#transcript")).to_contain_text("movable piston")
            navigate(page, "Settings")
            page.get_by_label("Appearance").select_option("dark")
            page.get_by_label("Hat", exact=True).select_option("grad")
            page.get_by_label("Animate Pip").uncheck()
            page.get_by_label("Keep Pip in a fixed position").check()
            page.get_by_label("Show Pip beside lessons").uncheck()
            navigate(page, "Study workspace")
            expect(page.locator("html")).to_have_attribute("data-theme", "dark")
            expect(page.locator("body")).to_have_attribute("data-motion", "off")
            expect(page.locator("#pip-overlay")).to_be_hidden()
            navigate(page, "Settings")
            page.get_by_label("Show Pip beside lessons").check()
            navigate(page, "Study workspace")
            expect(page.locator("#pip-canvas")).to_have_attribute("data-hat", "grad")
            screenshot(page, "06-dark-pip")
            assert not faults, faults
        finally:
            stop(process)
        process, page = launch(pw, folder, executable)
        try:
            expect(page.locator("#profile-title")).to_have_text("Open your local profile")
            page.fill("#passphrase", "A synthetic study passphrase")
            page.click("#profile-submit")
            expect(page.locator("#lesson-title")).to_have_text("Systems and boundaries")
            expect(page.locator("#transcript")).to_contain_text("movable piston")
            navigate(page, "My learning")
            page.locator(".list-row").filter(has_text="AVL trees").get_by_role("button", name="Continue learning").click()
            expect(page.locator("#lesson-title")).to_have_text("AVL rotations")
            expect(page.locator("#transcript")).to_contain_text("heavy branch")
            screenshot(page, "07-restored")
            page.get_by_role("button", name="Notes", exact=True).click()
            expect(page.locator("#dialog textarea")).to_have_value("Practice the zig-zag case tomorrow.")
            page.locator("#close-dialog").click()
            navigate(page, "Chats")
            row = page.locator(".list-row").filter(has_text="Introductory thermodynamics")
            row.get_by_role("button", name="Rename", exact=True).click()
            page.get_by_label("Chat title").fill("Energy bookkeeping")
            page.get_by_role("button", name="Save name").click()
            expect(row).to_contain_text("Energy bookkeeping")
            row.get_by_role("button", name="Archive", exact=True).click()
            expect(row).to_have_count(0)
            page.get_by_label("Include archived").check()
            expect(row).to_have_count(1)
            row.get_by_role("button", name="Delete", exact=True).click()
            page.locator("#dialog").get_by_role("button", name="Delete chat").click()
            expect(row).to_have_count(0)
            page.click("#lock")
            assert page.evaluate("study.action('draft',{topic:'Software design'}).then(()=>false,()=>true)")
            page.click("#toggle-profile")
            page.fill("#profile-name", "Sky")
            page.fill("#passphrase", "A different study passphrase")
            page.click("#profile-submit")
            expect(page.locator("#page-title")).to_have_text("Plan a course")
            navigate(page, "My learning")
            expect(page.locator(".list-row")).to_have_count(0)
            navigate(page, "Chats")
            expect(page.locator(".list-row")).to_have_count(0)
            assert page.evaluate("study.action('thread-open', {id:'another-profile-thread'}).then(()=>false,()=>true)")
            navigate(page, "Planner")
            page.fill("#topic", "Ocean currents")
            page.get_by_label("Syllabus outline (optional)").fill("# Surface currents\nWind transfers momentum to water.\n## Deep circulation\nDensity differences matter.")
            page.get_by_role("button", name="Review course draft").click()
            page.get_by_role("button", name="Approve course").click()
            expect(page.locator("#lesson-title")).to_have_text("Surface currents")
            expect(page.locator("#article")).to_contain_text("Wind transfers momentum to water.")
            if os.getenv("PILOT_LIVE_STUDENT") == "1":
                navigate(page, "Settings")
                page.get_by_label("Offer online study help").check()
                navigate(page, "Study workspace")
                page.fill("#question", "What are some examples of surface ocean currents? Keep it brief.")
                page.locator("#question").press("Enter")
                expect(page.locator("#dialog")).to_contain_text("Wind transfers momentum to water.")
                expect(page.locator("#transcript .turn")).to_have_count(0)
                page.get_by_label("This request contains only public study material.").check()
                page.locator("#dialog").get_by_role("button", name="Send this text").click()
                expect(page.locator("#transcript .turn.assistant .speaker")).to_have_text("Pip · Online study demo", timeout=70000)
                page.fill("#question", "How does that differ from deep circulation?")
                page.locator("#question").press("Enter")
                expect(page.locator("#dialog")).to_contain_text("Previous turns:")
                expect(page.locator("#dialog")).to_contain_text("surface ocean currents")
                page.get_by_label("This request contains only public study material.").check()
                page.locator("#dialog").get_by_role("button", name="Send this text").click()
                expect(page.locator("#transcript .turn.assistant .speaker")).to_have_count(2, timeout=70000)
                screenshot(page, "08-online-follow-up")
        finally:
            stop(process)
    print("PASS Electron student workspace, two courses, review, chat, retry, notes, profiles, restart, four sizes, dark theme and motion")
