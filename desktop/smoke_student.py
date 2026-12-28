"""Verify the student workspace in Electron using temporary local profiles."""
import os
import ctypes
from ctypes import wintypes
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
        page.evaluate('document.fonts.ready')
        page.screenshot(path=str(Path(SCREENSHOTS) / (name + ".png")))


def resize_native(page, width, height):
    if sys.platform != 'win32':
        page.set_viewport_size({'width': width, 'height': height})
        return
    user32 = ctypes.windll.user32
    windows = []
    callback_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    @callback_type
    def find_window(hwnd, _):
        owner = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value == page.electron_pid and user32.IsWindowVisible(hwnd):
            title = ctypes.create_unicode_buffer(100)
            user32.GetWindowTextW(hwnd, title, len(title))
            if title.value == 'StudyPilot':
                windows.append(hwnd)
        return True

    user32.EnumWindows(find_window, 0)
    assert len(windows) == 1, windows
    hwnd = windows[0]
    outer, client = wintypes.RECT(), wintypes.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(outer))
    user32.GetClientRect(hwnd, ctypes.byref(client))
    frame_x = (outer.right - outer.left) - client.right
    frame_y = (outer.bottom - outer.top) - client.bottom
    assert user32.SetWindowPos(hwnd, 0, 0, 0, width + frame_x, height + frame_y, 0x15)
    # CDP capture uses the exact content viewport independently of the OS frame.
    page.set_viewport_size({'width': width, 'height': height})


def screenshot_matrix(page, name):
    if not SCREENSHOTS:
        return
    for width, height in SIZES[:3]:
        resize_native(page, width, height)
        screenshot(page, f'{name}-{width}x{height}')
    resize_native(page, 1440, 900)


def launch(pw, folder, executable, landing=None):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {**os.environ, "STUDYPILOT_DESKTOP_TEST": "1"}
    env.pop("STUDYPILOT_TEST_LEGACY", None)
    if landing is not None:
        env['STUDYPILOT_TEST_LANDING'] = '1'
    args = [str(executable)]
    if not os.getenv("PILOT_PACKAGED"):
        args.append(str(ROOT))
    args.extend(["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--force-device-scale-factor=1",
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
        page.wait_for_url("studypilot://app/welcome.html" if landing else "studypilot://app/desktop/student.html")
        page.electron_pid = process.pid
        resize_native(page, 1440, 900)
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
    page.get_by_role("button", name="Advanced settings").click()
    page.fill("#topic", topic)
    page.get_by_role("button", name="Review course draft").click()
    expect(page.get_by_label("Course title")).to_have_value(topic)
    page.get_by_label("Minutes per day").fill("20")
    page.get_by_role("button", name="Approve course").click()
    expect(page.locator("#lesson-title")).to_be_visible()


if __name__ == "__main__":
    if sys.platform == 'win32':
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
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
            screenshot_matrix(page, "auth")
            page.fill("#profile-name", "River")
            page.fill("#passphrase", "A synthetic study passphrase")
            page.click("#profile-submit")
            expect(page.locator("#home-heading")).to_have_text("Welcome, River.")
            expect(page.locator("#conversation-shelf")).to_be_visible()
            page.locator("#shelf-toggle").focus()
            page.keyboard.press("Control+k")
            expect(page.locator("#conversation-search")).to_be_focused()
            page.locator('#shelf-toggle').click()
            expect(page.locator('#conversation-shelf')).to_be_hidden()
            page.locator('#shelf-toggle').click()
            screenshot_matrix(page, "empty-chat")
            assert page.evaluate("window.pilot === undefined && typeof require === 'undefined'")
            exact_request = "plan a cource for me to lean DSA especially AV;L and RB treees"
            page.fill("#question", exact_request)
            page.locator("#question").press("Enter")
            expect(page.get_by_label("Subject or topic")).to_have_value("Data Structures and Algorithms especially AVL and Red-Black trees")
            expect(page.get_by_label("Learning goal or exam")).to_have_value(exact_request)
            assert "Red-Black trees" in page.get_by_label("Syllabus outline (optional)").input_value()
            page.get_by_role("button", name="Review course draft").click()
            expect(page.get_by_role("heading", name="Review your curriculum")).to_be_visible()
            screenshot(page, "misspelled-course-request")
            navigate(page, "Home")
            page.fill("#question", "I want to learn AVL trees")
            page.locator("#question").press("Enter")
            expect(page.get_by_role('heading', name='How much experience do you have?')).to_be_visible()
            page.get_by_label('Experience', exact=True).select_option('Some experience')
            screenshot_matrix(page, "guided-planning")
            page.get_by_role('button', name='Continue', exact=True).click()
            page.get_by_label('Minutes per day', exact=True).fill('20')
            page.get_by_role('button', name='Continue', exact=True).click()
            page.get_by_role('button', name='Continue', exact=True).click()
            page.get_by_role('button', name='Review course draft').click()
            expect(page.get_by_label('Course title')).to_have_value('AVL trees')
            expect(page.get_by_label('Minutes per day', exact=True)).to_have_value('20')
            resize_native(page, 1366, 768)
            expect(page.get_by_role('button', name='Approve course')).to_be_in_viewport()
            screenshot_matrix(page, "curriculum-approval")
            page.get_by_role('button', name='Approve course').click()
            expect(page.locator("#lesson-title")).to_have_text("Tree height and balance")
            page.locator('#article input[value="choice-1"]').check()
            page.get_by_role("button", name="Check answer").click()
            expect(page.locator("#quiz-feedback")).to_contain_text("Correct")
            page.get_by_role("button", name="Mark as read").click()
            expect(page.get_by_role("button", name="Undo read")).to_be_visible()
            page.get_by_role("button", name="Next →").click()
            expect(page.locator("#lesson-title")).to_have_text("AVL rotations")
            expect(page.locator("#article .diagram")).to_have_count(0)
            expect(page.locator("#pip-canvas")).to_have_attribute("data-rendered", "true", timeout=25000)
            for width, height in SIZES:
                resize_native(page, width, height)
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
            expect(page.locator('#send')).to_be_enabled()
            page.fill('#question', 'Quiz me on what I just studied.')
            page.locator('#question').press('Enter')
            expect(page.get_by_role('radio').first).to_be_focused()
            expect(page.locator('#transcript .turn')).to_have_count(4)
            screenshot(page, "04-chat")
            screenshot_matrix(page, "active-conversation")
            from datetime import date, timedelta
            page.get_by_text('Checkpoint timetable', exact=True).click()
            tomorrow = str(date.today() + timedelta(days=1))
            page.get_by_label('Available windows', exact=False).fill(tomorrow+' 17:00 19:00')
            page.get_by_role('button', name='Commit timetable').click()
            page.locator('#article input[value="choice-0"]').check()
            page.get_by_role("button", name="Check answer").click()
            expect(page.locator("#quiz-feedback")).to_contain_text("Try again")
            expect(page.locator("#article .diagram")).to_be_visible()
            revision = page.locator('details').filter(has_text='Checkpoint timetable').last
            expect(revision).to_contain_text('Review AVL rotations')
            revision.get_by_role('button', name='Decline', exact=True).click()
            expect(revision.get_by_role('button', name='Reconsider', exact=True, include_hidden=True)).to_be_attached()
            page.get_by_text('Checkpoint timetable', exact=True).click()
            revision.get_by_role('button', name='Reconsider', exact=True).click()
            for choice in ('Apply','Undo','Apply'):
                revision.get_by_role('button', name=choice, exact=True).click()
            expect(revision.locator('pre').first).to_contain_text('Review AVL rotations')
            screenshot(page, "05-checkpoint")
            screenshot_matrix(page, "quiz")
            page.get_by_role("button", name="Retry checkpoint").click()
            page.locator('#article input[value="choice-1"]').check()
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
            navigate(page, "Settings")
            page.get_by_label("Animate Pip").check()
            page.get_by_label("Background effect").select_option("veil")
            navigate(page, "Study workspace")
            expect(page.locator("body")).to_have_attribute("data-motion", "on")
            screenshot(page, "06-dark-pip")
            screenshot_matrix(page, "pip-beside-lesson")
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
            screenshot_matrix(page, "restored-session")
            page.get_by_role("button", name="Notes", exact=True).click()
            expect(page.locator("#dialog textarea")).to_have_value("Practice the zig-zag case tomorrow.")
            page.locator("#close-dialog").click()
            navigate(page, "Chats")
            row = page.locator(".list-row").filter(has_text="Introductory thermodynamics")
            row.get_by_role("button", name="Rename", exact=True).click()
            page.get_by_label("Chat title").fill("Energy bookkeeping")
            page.get_by_role("button", name="Save name").click()
            expect(row).to_contain_text("Energy bookkeeping")
            page.fill('#conversation-search', 'bookkeeping')
            expect(page.get_by_role('option', name='Energy bookkeeping')).to_have_count(1)
            page.fill('#conversation-search', 'no matching thread')
            expect(page.get_by_text('No matching conversations')).to_be_visible()
            page.fill('#conversation-search', '')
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
            expect(page.locator("#home-heading")).to_have_text("Welcome, Sky.")
            navigate(page, "My learning")
            expect(page.locator(".list-row")).to_have_count(0)
            navigate(page, "Chats")
            expect(page.locator(".list-row")).to_have_count(0)
            assert page.evaluate("study.action('thread-open', {id:'another-profile-thread'}).then(()=>false,()=>true)")
            navigate(page, "Planner")
            page.get_by_role("button", name="Advanced settings").click()
            page.fill("#topic", "Ocean currents")
            page.get_by_label("Syllabus outline (optional)").fill(
                "# Surface currents\nWind transfers momentum to water. Over time, the prevailing winds move the ocean surface, "
                "while the rotation of Earth changes the direction of that movement.\n"
                "## Deep circulation\nDensity differences matter. Cold or salty water is denser and can sink, establishing "
                "flows distinct from wind-driven surface currents that help redistribute heat between ocean basins.")
            page.get_by_role("button", name="Review course draft").click()
            page.get_by_role("button", name="Approve course").click()
            expect(page.locator("#lesson-title")).to_have_text("Surface currents")
            expect(page.locator("#article")).to_contain_text("Wind transfers momentum to water.")
        finally:
            stop(process)
    print("PASS Electron student workspace, two courses, review, chat, retry, notes, profiles, restart, four sizes, dark theme and motion")
