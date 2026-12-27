"""Verify the offline semester journey through the native student interface."""
import ctypes
import os
from pathlib import Path
import sys
import tempfile
import time
from ctypes import wintypes

from playwright.sync_api import expect, sync_playwright

from smoke_student import ROOT, launch, navigate, screenshot, stop


def choose_file(page, button, filename):
    page.get_by_role("button", name=button, exact=True).click()
    user32 = ctypes.windll.user32
    user32.SendMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    user32.FindWindowExW.restype = wintypes.HWND
    user32.GetDlgItem.restype = wintypes.HWND
    callback_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    dialogs = []

    @callback_type
    def find_dialog(hwnd, _):
        owner = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        window_class = ctypes.create_unicode_buffer(50)
        user32.GetClassNameW(hwnd, window_class, len(window_class))
        if owner.value == page.electron_pid and user32.IsWindowVisible(hwnd) and window_class.value == "#32770":
            dialogs.append(hwnd)
        return True

    for _ in range(60):
        dialogs.clear()
        user32.EnumWindows(find_dialog, 0)
        if dialogs:
            window = dialogs[0]
            combo = user32.GetDlgItem(window, 1148)
            if combo:
                wrapped = user32.FindWindowExW(combo, 0, "ComboBox", None) or combo
                entry = user32.FindWindowExW(wrapped, 0, "Edit", None) or wrapped
                open_button = user32.GetDlgItem(window, 1)
                if open_button:
                    value = ctypes.create_unicode_buffer(str(filename))
                    user32.SendMessageW(entry, 0x000C, 0, ctypes.addressof(value))
                    user32.SendMessageW(open_button, 0x00F5, 0, 0)
                    return
        time.sleep(0.1)
    raise AssertionError(f"StudyPilot file picker controls unavailable (visible dialogs: {len(dialogs)})")


def run():
    electron = Path(os.environ.get("ELECTRON", ROOT / "node_modules/electron/dist/electron.exe"))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as scratch, sync_playwright() as pw:
        root = Path(scratch)
        timetable = root / "timetable.csv"
        timetable.write_text("Subject,Code,Day,Start,End\nAdvanced Data Structures,ADS,Tuesday,10:00,11:00\nNetworks,NET,Wednesday,11:00,12:00", encoding="utf-8")
        policy = root / "course-policy.txt"
        policy.write_text("Credits: 4\nModules: BST prerequisites and AVL rotations\nAssessment weightage: Final 60%, exercises 40%\nTextbooks: Algorithms, 4th Edition", encoding="utf-8")
        reference = root / "local-reference.txt"
        reference.write_text("AVL rebalance trees using rotations. Indexing token starling.", encoding="utf-8")
        profile = root / "student"
        process, page = launch(pw, profile, electron)
        try:
            page.fill("#profile-name", "Semester learner")
            page.fill("#passphrase", "Synthetic semester passphrase")
            page.locator("#passphrase").press("Enter")
            expect(page.locator("#home-heading")).to_have_text("Welcome, Semester learner.")
            navigate(page, "Settings")
            page.get_by_role("button", name="Edit learner profile").click()
            page.get_by_label("University", exact=True).fill("Example University")
            page.get_by_label("Semester", exact=True).fill("VI")
            page.get_by_label("Preferred name").fill("River")
            page.get_by_role("button", name="Save learner profile").click()
            navigate(page, "My semester")
            page.get_by_role("button", name="Create semester").click()
            page.get_by_label("Semester title").fill("Spring semester")
            page.get_by_role("button", name="Save semester").click()
            choose_file(page, "Import timetable file", timetable)
            expect(page.locator("#dialog")).to_contain_text("Advanced Data Structures")
            page.get_by_role("button", name="Approve timetable and subjects").click()
            expect(page.get_by_role("button", name="Networks", exact=True)).to_have_count(1)
            screenshot(page, "semester-workspace")
            page.get_by_role("button",name="Review a weekly study plan").click()
            page.get_by_label("Earliest start").fill("08:30")
            page.get_by_label("Finish by").fill("10:30")
            page.get_by_role("button",name="Calculate plan").click()
            expect(page.locator("#dialog")).to_contain_text("No eligible lessons")
            page.keyboard.press("Escape")
            page.get_by_role("button", name="Advanced Data Structures", exact=True).click()
            choose_file(page, "Import course policy", policy)
            expect(page.get_by_label("Extracted credits")).to_have_value("4")
            expect(page.get_by_label("Extracted weightage")).to_have_value("Final 60%, exercises 40%")
            page.get_by_role("button", name="Approve selected policy fields").click()
            expect(page.get_by_role("heading", name="Algorithms, 4th Edition")).to_be_visible()
            choose_file(page, "Link authorized local reference", reference)
            expect(page.locator("#page")).to_contain_text("text indexed locally")
            screenshot(page, "subject-policy-and-library")
            navigate(page, "Study sessions")
            page.get_by_role("button", name="Quick revision").click()
            page.get_by_label("Study topic").fill("AVL review")
            page.get_by_role("button", name="Record completed session").click()
            page.locator("#page").get_by_role("button", name="Start focus", exact=True).click()
            page.get_by_label("Study topic").fill("Practice rotations")
            page.get_by_label("Focus minutes").fill("1")
            page.locator("#dialog").get_by_role("button", name="Start focus", exact=True).click()
            expect(page.locator("#focus-clock")).to_contain_text("Studying", timeout=10000)
            page.get_by_role("button", name="Pause focus").click()
            expect(page.locator("#focus-clock")).to_contain_text("Paused")
            screenshot(page, "focus-session")
            if os.environ.get("PILOT_FOCUS_FULL") == "1":
                page.get_by_role("button", name="Resume focus").click()
                expect(page.get_by_role("heading", name="Focus session complete")).to_be_visible(timeout=80000)
                page.locator("#close-dialog").click()
            else:
                page.get_by_role("button", name="End and save session").click()
            expect(page.get_by_role("heading", name="Practice rotations")).to_be_visible()
        finally:
            stop(process)
        process, page = launch(pw, profile, electron)
        try:
            page.fill("#passphrase", "Synthetic semester passphrase")
            page.locator("#passphrase").press("Enter")
            expect(page.locator("#home-heading")).to_have_text("Welcome, River.")
            navigate(page, "Study sessions")
            expect(page.get_by_role("heading", name="AVL review")).to_be_visible()
            expect(page.get_by_role("heading", name="Practice rotations")).to_be_visible()
            navigate(page, "My semester")
            page.get_by_role("button", name="Open Spring semester").click()
            timetable.write_text(timetable.read_text(encoding="utf-8").replace("10:00", "10:15"), encoding="utf-8")
            choose_file(page, "Import timetable file", timetable)
            page.get_by_role("button", name="Approve timetable and subjects").click()
            expect(page.get_by_role("button", name="Advanced Data Structures", exact=True)).to_have_count(1)
            expect(page.locator("#page")).to_contain_text("2 saved timetable revisions")
            page.get_by_role("button", name="Advanced Data Structures", exact=True).click()
            expect(page.get_by_role("heading", name="Algorithms, 4th Edition")).to_be_visible()
            page.get_by_role("button", name="Unlink Algorithms, 4th Edition").click()
            page.get_by_role("button", name="Unlink reference").click()
            expect(page.get_by_role("button", name="Link authorized local reference")).to_be_visible()
            navigate(page, "Settings")
            page.get_by_role("button", name="Academic memory").click()
            page.get_by_label("Search local academic memory").fill("starling")
            page.get_by_role("button", name="Search locally").click()
            expect(page.get_by_text("No local matches.")).to_be_visible()
            assert reference.is_file()
        finally:
            stop(process)
    print("PASS native learner profile, timetable import and update, policy, library, focus, revision, restart and index cleanup")


if __name__ == "__main__" and sys.platform == "win32":
    ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    run()
