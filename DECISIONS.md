# StudyPilot decisions

### D-001: Split long lessons at the daily time limit

- Date / phase / commit: 2026-12-25, local course planner verification, commit containing this entry.
- Context: A 45-minute lesson occupied one 45-minute day with a 20-minute limit. The new regression reproduced daily totals of 10, 45 and 15 minutes.
- Decision: Keep lessons that fit intact. Split longer estimates into consecutive sessions and let the final shorter session share a day with a following lesson when it fits. Preserve lesson identity, quiz and completion.
- Why: Daily totals can now respect the selected limit using the existing lesson schema. The regression verifies 10, 20, 20 and 20 minutes for the same input, with all 45 minutes of the long lesson accounted for.
- Alternatives considered: Splitting every lesson would fragment lessons that already fit. Creating separate quizzes or content slices would require content-level boundaries and evidence to validate them.
- Consequences: A part is a time estimate. Learners choose where to pause and resume inside the lesson, and passing the original quiz removes its remaining parts from the plan.
- Files: `webchat/src/curriculum.js`, `webchat/src/course.js`, `webchat/test/course.test.mjs`, `webchat/test/course_smoke.py`, `FLOW.md`, `DECISIONS.md`, `HANDOFF.md`.
- Symptom: Study plan showed a day above the selected time limit.
- Root cause: `makeSchedule()` closed a populated day before adding a lesson that would overflow, then added the whole lesson to an empty day.
- Regression test: `webchat/test/course.test.mjs`, “long lessons keep their identity and fit the daily budget across sessions”, plus 390px and 1440px course browser coverage.

See the archive's `handoff/historical-landing-release/DECISIONS.md` for the earlier decision register.

### D-002: Make the student course player the native entry point

- Date / phase / commit: 2026-12-25, desktop student redesign, commit containing this entry.
- Context: The native baseline showed raw model controls and a permanent source inspector. The replacement brief requires a course player with durable courses and assistance in context.
- Decision: Add a separate student renderer and IPC surface. Retain the older workbench through an explicit launch option. Store local profile state using atomic encrypted records. Give the user a review step for content and schedule changes.
- Why: The course and chat workflow runs without changing the existing web routes or replacing scoped native file reads. The Electron smoke verified restart, multi-profile isolation and two authored courses plus an unrelated syllabus.
- Alternatives considered: Reusing the public web player would not provide desktop profiles, native scoped attachments or the required three-pane geometry. Expanding the fixed public cloud planner would require separate authorization and data controls.
- Consequences: The local passphrase cannot be reset. Display names remain available on the profile screen. The temporary Fly route is optional and requires public-only review for each send. Device profiles do not establish hosted account authentication.
- Files: `desktop/main.cjs`, `desktop/student.html`, `desktop/student.css`, `desktop/student-ui.js`, `desktop/student-preload.cjs`, `desktop/student.cjs`, `desktop/profiles.cjs`, `desktop/learning.cjs`, `desktop/conversation.cjs`, `desktop/mascot.js`, `desktop/privacy.cjs`, `desktop/package_windows.py`, `desktop/smoke_native.py`, `desktop/smoke_student.py`, `desktop/learning.test.cjs`, `desktop/student.test.cjs`, `desktop/workspace.test.cjs`, `docs/DESKTOP-STUDENT-PREVIEW.md`.
