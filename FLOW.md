# StudyPilot flow

## Public entry and first launch

The public web root and `/about.html` render the restored landing page. **Try Now** opens `/start.html` for a fresh browser. That page offers the existing browser workspace and explains where to create or unlock a Windows profile. With an unexpired saved conversation or course, **Try Now** opens `/study.html` or `/course.html` directly through the existing restore logic. The **Ask Pip** application links still open `/study.html`.

On a fresh Electron installation the same landing opens at `studypilot://app/welcome.html`. **Try Now** and **Sign in** navigate to the existing `student.html` profile screen. Local profile creation and unlock open the existing student workspace. Subsequent launches and installations with existing profiles enter the profile screen directly. A separate welcome marker only records that the welcome has been opened. The public screen has no study IPC bridge. Direct routes and browser back and forward navigation remain available.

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

## 3. Native student workspace

```text
launch()                                   desktop/main.cjs
└─ student.html + student-preload.cjs      isolated student renderer
   └─ registerStudent()                    desktop/student.cjs
      ├─ Profiles.create() or unlock()     scoped encrypted profile and recovery
      ├─ buildDraft() → cleanCourse()      authored lessons or local syllabus draft
      ├─ course-save → studyPlan()         explicit approval and local timetable
      ├─ navigate → progress               resume, checkpoint, difficulty, notes
      ├─ material → readMaterial()         user-selected file, bounded local excerpt
      ├─ chat-prepare → student-chat      public-only reviewed online ticket
      │  └─ hostedReply()                 restricted SSE, timeout and cancellation
      └─ student-chat → lessonReply()     local lesson guidance without network
```

Both reply routes append completed turns to the active profile. Online failure leaves the question available for retry. The local scheduler reads progress without sending it to the assistant. Lock aborts pending requests, clears the profile key and removes local data from the renderer. The original workbench uses the explicit legacy route.

## 4. Versioned inference and curriculum gateway

```text
POST /api/v1/inference                        webchat/api/v1/inference.js
└─ createGateway()                            server/gateway/handler.js
   ├─ createAuthenticator() → jwtVerify()     branch-bound hosted identity
   ├─ createQuota() → reserve()               duplicate, per-user and daily controls
   ├─ research() → fetchPublic()              direct educational documents with DNS pinning
   ├─ createInference() → readCompletion()   restricted provider attempts and typed SSE
   ├─ cleanOutline() / cleanModule()          verify IDs, prerequisite order, quotes and arithmetic
   └─ release()                               finish or cancel the reservation

student gateway IPC                           desktop/student.cjs
└─ gatewayRequest()                           desktop/gateway-client.cjs
   ├─ verify stream sequence and terminal status
   └─ gateway-approve-module → approveModule()
      └─ encrypted profile write
```

The local profile owns progress, notes and approved modules. `study-timing` accumulates short foreground intervals. The scheduler reads measured time, quiz attempts, difficulty and learner feedback locally. A provider switch can happen only before answer bytes are emitted, and only to a checked free ZDR route.
