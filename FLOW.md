# StudyPilot flow

## Hosted curriculum feedback

The planner announces outline preparation, completion, stop and handoff through an atomic status region. Errors remain alerts. A course tab remembers each saved course revision as it is observed and rejects a stale save when that course was changed or deleted elsewhere. When a local revision invalidates a dependent calendar, that tab updates its baseline only if it still has the preceding state. Web learner switches update the active local scope after the transition succeeds. Desktop module continuation reuses approved public URLs in the request review. The semester planner reports an expired saved task as a shortfall and keeps scheduling feasible tasks.

## Desktop learner journey

The initial desktop screen offers Google, email, existing encrypted profiles and offline profile creation. Neon sign-in produces a short-lived pending link in Electron independently of the gateway. The learner can use a passphrase to create or unlock a profile and must explicitly select linking. A mismatched hosted account cannot attach to an existing linked profile.

Electron opens the original passphrase-protected profile. The home workspace uses the learner's preferred name, actual course position and due reviews. The Pip connection panel checks the configured gateway and can link a verified Neon email account. It keeps active hosted credentials in the main process. The local profile remains available across lock, sign-out and gateway failure.

Google sign-in starts in Electron's main process and opens the system browser. A three-minute loopback callback accepts a single matching state and Neon verifier. Electron exchanges the verifier with the original Neon challenge cookie, verifies the hosted identity through the gateway, and links it to the approved local profile. Cancelling or locking aborts the attempt. A restart preserves the local profile and clears the hosted session.

The renderer previews each public request before dispatching it through the v1 preload API. Pip shows streamed text provisionally. The main process saves the answer and verified citations to the selected local transcript only after the terminal completion event. Offline lesson help is visibly labeled.

The planner reviews a public topic and source selection, researches evidence and shows a prerequisite-ordered outline. The learner requests and reviews each generated module. Approval creates or extends the encrypted local course. A syllabus imported from disk is a curriculum requirement and remains an editable manual outline until it contains lesson prose. The reader offers lesson history and a useful next action at the end of available content.

Semester Workspace previews imported timetable rows and clashes. Approval resolves stable subject IDs and saves a timetable revision. Course policy fields retain document and locator metadata with approval status. The subject library indexes selected local references. Local academic search computes matches from retained records during the request, so removing a memory or reference removes its text from search. The weekly planner chooses prerequisite-ready lessons and avoids approved recurring class blocks and examination days.

## Public entry and first launch

The browser entry page links to the auth chooser and the stable Windows download resolver. The chooser checks an existing Neon session with a bounded timeout, opens the existing workspace for an onboarded learner, or offers Google, email and account creation. The web relay keeps Neon cookies HTTP-only. Hosted session checks use Neon directly and the learner name remains in browser storage.

The web auth chooser also offers a two-hour guest trial. Ask Pip and the course workspace use the same deadline in browser storage. Revisiting or reopening the browser keeps the original deadline. At expiry both pages return the guest to sign-in or account creation and retain local learning data.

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

## Semester repair preview

Local files → bounded PDF.js loading task or document parser → compressed tab materials → explicit subset in the planner → one-time same-origin transfer to a new course tab. The source tab retains the draft if transfer fails. Opted-in course IDs filter persistent progress. Find evidence evaluates subject and source rows locally. The chat review separates editable text from dialogue, and only a completed stream adds a pair to history.

Study plan → local windows plus class exclusions and movable work → committed blocks → scored attempt → proposed 15-minute review with source and displaced work → decline or apply → undo. An attempt remains independent of its schedule change. The desktop reuses the library matcher and keeps native encrypted profile storage and the existing gateway.

## Round 2 verification · 27 December 2026

Choose a learner before opening saved work. A guest moving into an empty account can explicitly approve a local transfer. A second tab cannot repeat that move. Older unassigned browser records require separate local review.

Review and attach source material, then approve the draft. A blocked popup opens the course in the same tab. Confirm a dated notice in local evidence. In Study plan, add available windows and check the next lesson proposed for each other saved course. Commit, answer a graded checkpoint, inspect previous and proposed slots, then decline or apply. Undo keeps the attempt. Removing evidence requires recommitting the available windows. Desktop exposes Checkpoint timetable below a graded lesson.

## Account restoration and review planning · 27 December 2026

When reopening a hosted workspace, wait for a matching session before showing the saved course. An unavailable initial check keeps the course hidden and offers retry in place or a link to Account. An old tab cannot clear a newer learner's active scope. Local device and guest sessions remain separate.

For an unfamiliar subject, provide four distinct definitions in one source, one per line, using “means”, “denotes” or “is defined as”. An explicit syllabus takes precedence. Compare the quiz against the displayed source and page or line. An incorrect answer proposes review inside eligible windows. Check the minutes that fit and the commitments preserved before applying. Undo restores the previous plan.

## Review a learning memory

Open Account, expand Learning profile and memory, and inspect the Memory Center. Expand a memory to see its origin and which learning tools can use it. Approve and save permission changes. Uncheck Keep and save to remove one memory. The planner can look up related approved topics locally. The study request and memory embeddings stay in the browser.

## Adaptive learning verification

The [adaptive learning report](docs/ADAPTIVE-ACCEPTANCE.md) records the frozen baseline, rendered remediation journey, and remaining release gates.
