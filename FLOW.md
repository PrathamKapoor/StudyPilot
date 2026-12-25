# StudyPilot flow

## 1. Local course planning

The learner opens `webchat/course.html`, answers knowledge checks, and selects a daily time limit in Study plan.

```text
showTab('plan') or #daily-budget change      webchat/src/course.js
└─ renderSchedule()                        reads the active course and progress
   ├─ lessons() → flatten()                 assigns stable lesson IDs and keeps course order
   ├─ sort by missed attempts              places difficult lessons first
   ├─ makeSchedule()                        webchat/src/curriculum.js
   │  ├─ skip passed lessons                keeps completed lessons off the plan
   │  ├─ split estimates above the limit    preserves the lesson ID on each session
   │  └─ group sessions by day              respects the daily limit
   └─ render schedule buttons               openLesson() opens the original lesson for each part
```

The plan is computed in the browser. Selecting a session opens its lesson. The quiz remains attached to the lesson, and parts do not have separate completion records. If every lesson is passed, the panel points to Review. A daily budget change calls `save()` only if the learner enabled local retention.

## 2. Optional cloud draft

`webchat/api/planner.js` checks the pilot code, validates consent and course ID, and calls `requestDraft()` in `webchat/server/openrouter-planner.js`. The server looks up the fixed public catalog outline. It tries the allowed NVIDIA route first, then the free GLM route subject to its privacy filters. The browser shows successful advice as a separate draft. The local plan continues to work if the pilot is off or a request fails.

## Changes in this session (local time limits)

| Area | Change | Files | Commit | Decision |
|---|---|---|---|---|
| Course planner | Long lessons can span identifiable sessions that fit the selected daily limit. | `webchat/src/curriculum.js`, `webchat/src/course.js`, `webchat/test/course.test.mjs`, `webchat/test/course_smoke.py` | Commit containing this entry | D-001 |

See the archive's `handoff/historical-landing-release/FLOW.md` for the earlier product and desktop flows.
