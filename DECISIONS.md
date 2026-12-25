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
