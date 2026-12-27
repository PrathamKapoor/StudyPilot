# StudyPilot handoff

## Portable learner memory

The active development branch is feature/portable-learner-memory. The prior branch record preserves engineering history. The [PS08 evidence](docs/PS08-COMPLIANCE.md) tracks frozen benchmark results, implementation limits and the remaining live account and independent agent acceptance.

## Cloudflare commissioning sprint

The account owner confirmed Free eligibility. The account token and pinned model passed direct qualification, and the additive quota migration was applied to the independently matched development Neon endpoint. The quota check used a rolled-back fixture. Live Cloudflare chat, outline, module and checkpoint generation passed through a local production-mode gateway with a synthetic identity. Keep this evidence separate from actual Preview OAuth and learner traffic. Three independent reviews found regressions in learner scope, evidence reuse and desktop course continuation. The follow-up has focused tests for those cases. Real model output still needs cross-subject educational acceptance. See [Preview commissioning](docs/PREVIEW-INFERENCE.md) and the [acceptance matrix](docs/SEMESTER-REPAIR.md).

## 1. Current phase
Semester repair candidate for review against desktop/student-course-player. See [audit matrix](docs/SEMESTER-REPAIR.md).

## 2. Work completed
PDF cleanup and partial imports, local transfer, scoped saving, chat approval and retry, deletion controls, local evidence, authored matching, two grounded checks and reversible timetable review.

## 3. Files changed
Desktop learning and packaging, webchat parser, planner, retrieval, chat, course, shell, theme, service and tests. Compare b413814 through 1dfe12e for runtime changes.

## 4. Current architecture
The workspace hands selected extracts to a same-origin course tab in memory. Separate course consent controls durable writes. The schedule stores its attempt log separately from the before and after states.

## 5. Decisions
D-009 and D-010 explain the framing restriction, review boundary, slot allocator and rollback.

## 6. Constraints
Preserve existing inference policies, two-hour guest duration, encrypted desktop profiles, production, historical submission and stable releases. Keep development credentials external.

## 7. Verification
50 web, 30 desktop and 65 Python tests passed. Browser tests and three packaged smoke suites passed within the limits in the matrix. The Windows candidate is unsigned.

## 8. Risks
Account switching in one browser profile, legacy consent provenance, concurrent tabs, generalization to new subjects, long documents, broader accessibility checks and real hosted authorization need further work.

## 9. Unfinished work
Persist confirmed fact history and invalidation, reconcile automatic cross-course scheduling and expand the native decision flow. Obtain independent final-build verification.

## 10. Next subphase
Retest the exact protected origin with owner-authorized identity. Run the semester browser regression after each scheduling change. Avoid releasing stale desktop assets.

## 11. Critical context
The reviewed web code is 1dfe12e. The deployed Preview is linked from the matrix. Stable v1.1.0 predates this work. Earlier handoff sections describe previous deployments.

## 12. Agent instructions
Use an isolated checkout. Check the latest remote, regenerate bundles locally, test with synthetic records, and keep the working branch separate from production.

---

## Web guest access and Google branding

The auth chooser offers a two-hour guest trial that retains local data and prompts for Google, email or account creation when time expires. The deadline is scoped to that web origin and browser profile. Guest entry, reload, cross-tab expiry and data retention are covered by `python webchat/test/guest_smoke.py` with a simulated session API.

To show StudyPilot on Google's consent screen, set the application name in [Google Auth Platform Branding](https://support.google.com/cloud/answer/15549049) for the StudyPilot-owned Google OAuth client. If the Neon development branch uses shared Google credentials, register the branch's Neon Auth URL with `/callback/google` appended in the StudyPilot-owned Web client and configure that client in the existing branch using [Neon's OAuth guide](https://neon.com/docs/auth/guides/setup-oauth). Neon-managed sign-in messages have a separate [application name setting](https://neon.com/docs/auth/production-checklist#customize-application-name). The user reported a screen after completing Google authorization. The screenshot was unavailable for diagnosis.

## Authentication and release candidate

The live production entry followed the browser button directly to Ask Pip in a fresh profile. The stable v1.1.0 download targets `7b16a03` and precedes the desktop Google integration. The desktop branch now has a hosted chooser before local profile unlock, an independently authenticated browser entry, a GitHub latest-stable Windows download resolver, manual update checks and a tagged release pipeline. Production deployment and inference provider policy remain under their existing controls. The release candidate is `1.2.0-rc.1`. Coordinate landing integration with the active UI checkout before promoting any release.

The [protected web Preview](https://askpip-361vgmh29-hex-sembly.vercel.app) uses `34f1ee7`. Its browser smoke reached the sign-in screen and its download resolver redirected to the official stable v1.1.0 Windows asset. The owner added the exact Preview origin to Trusted Domains in the existing Neon development Auth branch. The deployed Google initiation request then returned HTTP 200 with a Google authorization URL. Local browser email signup, repeat access, logout and sign-in passed against the existing Auth branch with inference unavailable.

The unsigned Windows x64 candidate was packaged from `a7ad23f72ef36f42462fb4475e79af0090dc0181` with a freshly rebuilt renderer. Its SHA-256 is `1d944daf29a3aa38905852e6adbeac6740bf30cb6360cbf5f6cea06ca0483349`. The extracted package passed landing, student, legacy and semester smoke tests. Live email and user-authorized Google sign-in both passed from the initial screen without an inference gateway. Google linked to a newly created encrypted local profile. Restart retained the learner profile and cleared the hosted session. About showed the embedded version and source, and the manual update check found stable v1.1.0. No release tag was published for this candidate.

The latest observed production deploy moved to frontend commit `b282146` on `main` during verification. A fresh browser still reached Ask Pip directly there. The authentication and release changes remain on the desktop branch and protected Preview pending coordination with the frontend agent. GitHub CI passed for the [web integration](https://github.com/PrathamKapoor/StudyPilot/actions/runs/51846761240) and [final desktop packaging source](https://github.com/PrathamKapoor/StudyPilot/actions/runs/51900467322).

## Current native integration

The desktop student entry point on `desktop/student-course-player` uses the v1 inference gateway for reviewed public chat and curriculum generation. The original offline profile and lessons remain available. Neon email and system-browser Google sign-in use the existing development Auth branch. The live Google smoke verified an authorized sign-in and confirmed that the encrypted learner profile survived restart while the hosted session cleared. GitHub OAuth remains deferred.

Native Windows verification completed all three hosted AVL questions and restored their genuine transcript after restart. The packaged course smoke approved the five-module outline and all five live-generated modules, displayed verified evidence, graded a checkpoint and exercised lesson history with Alt+Left and Alt+Right. The Semester Workspace smoke imported a multi-subject timetable and policy through the native picker, saved revision and completed focus sessions, restored local records, re-imported a timetable without duplicate subjects, and verified removal of reference text from search while retaining the original file.

Use [the development and deployment verification notes](docs/GATEWAY-VERIFICATION.md), [the v1 API](docs/INFERENCE-API-v1.md), and [the Semester Workspace feature matrix](docs/SEMESTER-WORKSPACE.md). The remaining release gates include a reliable approved hosted production model, ordinary-student usability, signed Windows distribution and the remaining advanced import, planning and academic memory features in the matrix.

## Previous backend milestone

## Public landing restoration

The public entry is built from `webchat/index.html`. Web `/` and `/about.html` show the same landing. `/start.html` is the new-visitor handoff, and **Try Now** resumes still-valid browser chats or course progress directly. The existing workspace routes and storage rules remain in place. The published browser workspace offers local use without an account. Desktop account creation and unlock use the existing student profile screen.

`npm run build:renderer` builds the shared intro for first-launch Electron. The original desktop workbench and student workspace remain separately testable. The previous demonstration came from `711fbc7`. The replacement was recorded by `webchat/research/record-demo.py` from the approved application and shows planning, approval, a timetable, a quiz and lesson context. Set `FFMPEG` to the executable path when recording where FFmpeg is absent from `PATH`.

Run `npm run build` then `python test/smoke.py` under `webchat`. Run `npm run build:renderer`, `python desktop/smoke_landing.py` and `python desktop/smoke_student.py` from the repository root. Use `STUDYPILOT_LANDING_SCREENSHOTS` for browser captures and `PILOT_STUDENT_SCREENSHOTS` for native captures. The landing tests use temporary browser and Electron profiles.

## Current backend handoff

The desktop branch now provides a separate authenticated inference gateway and local module-approval actions. The existing offline profile, encrypted storage, assessments and student renderer routes still work. Use the [v1 API and Electron contract](docs/INFERENCE-API-v1.md) for frontend integration and the [gateway verification report](docs/GATEWAY-VERIFICATION.md) for commands, live evidence and release gates.

Vercel provisioned Neon Free and connected it to Development on `askpip`. The development quota migration, real JWT and live concurrency check passed. NVIDIA completed the synthetic development benchmarks. OpenRouter's free ZDR route returned 429. The Windows packaged executable passed both native smoke tests and is unsigned. No deployment was made in this backend pass.

Next release gates are wiring the frontend to the v1 contract, verifying an eligible live production provider path without lowering privacy, configuring the authorized hosted origin and least-privilege role, and verifying signed release artifacts. The existing offline mode can be evaluated independently.

## Desktop redesign follow-up

The desktop student preview is implemented on branch `desktop/student-course-player`, based on public main `12e1a39209fb9e61649452c37d75723f28188b6c`. Read [the desktop runbook and acceptance evidence](docs/DESKTOP-STUDENT-PREVIEW.md) with D-002 and the native flow. The Windows source build starts the student workspace by default. Local profiles, course approval, scheduling, reading, checkpoint review, notes and conversations are usable. The older workbench remains available through `--legacy-workspace`.

Before a public release, arrange student usability sessions, provision enduring authorized hosted services or explicitly ship an offline edition, complete arbitrary-topic generation evaluation, and run signed/package-specific acceptance. Preserve the existing public web catalog scope and hosted provider privacy gates. No desktop deployment or released binary is claimed.

## 1. Current phase

Local web and native reproduction, followed by a scoped course scheduling fix. Local web verification is complete. Live provider and packaged desktop verification remain open.

## 2. Work completed

Reproduced the archive on Windows with Node 24.19.0, Python 3.13.14 and the machine's existing pypdf 6.16.1. Created a blank local planner environment file from the template. Updated the browser schedule so a lesson that exceeds the selected daily limit spans several labeled sessions. Each session opens the same lesson and the quiz is still the completion check.

## 3. Files changed

- `webchat/src/curriculum.js` calculates daily totals and assigns session numbers.
- `webchat/src/course.js` renders session labels and durations.
- `webchat/test/course.test.mjs` verifies the cap, minutes, order, identity and exclusion of completed lessons.
- `webchat/test/course_smoke.py` checks labels, daily totals and lesson navigation at two viewport sizes.
- `FLOW.md`, `DECISIONS.md` and `HANDOFF.md` record behavior, decisions and verification.

## 4. Current architecture and state

Web landing, courses and chat build with `webchat/build.mjs`. The course browser handles learning, assessment, scheduling and teacher course JSON. Optional cloud planning sends consent and a fixed public course ID to `/api/planner`. Hosted chat has its own review flow. Electron launches separately from the repository root and uses the Python service and scoped native workspace.

## 5. Decisions made

D-001 uses time blocks on the existing lesson identity. The browser can build a plan for any valid imported teacher course using its authored durations.

## 6. Requirements and constraints

Preserve the original landing and demo. Keep planner credentials server-side in `webchat/.env.local`, separate from the pilot access code. Keep private student data local and retain the fixed public catalog and provider privacy gates for the pilot. Treat imported content as data. Preserve the deterministic offline planner and keep the desktop release separate.

## 7. Testing and verification

- `npm ci`, `npm run build` and `npm test` in `webchat` succeeded. The focused regression failed before the fix and passed afterward. All 22 web tests passed.
- `python test/smoke.py` passed chat and course flows at 390px and 1440px with mocked providers.
- The loopback helper served landing, courses and chat. Planner disabled returned 503, missing chat consent and an invalid syllabus URL returned 400, a foreign origin returned 403, and the local environment file route returned 404.
- Root `npm ci`, `npm run build:renderer`, `npm start`, and `python desktop/smoke_native.py` succeeded. The native smoke used the development executable and temporary course data.
- Root `python -m unittest -q` passed 64 tests. Root `npm test` passed 12 of 13. Windows denied fixture creation with `EPERM` before the symlink boundary assertion. Ubuntu WSL also could not mount its existing virtual disk.
- GitHub web run 51791372597 finished successfully for the starting commit `e72d24b0835e06b7f2a4dd068f596961937dc307`. The production course page returned HTTP 200 during the starting audit. This is baseline evidence.

## 8. Known issues and risks

Session numbers do not mark exact places within lesson content. The GitHub workflow and live service checks above cover the starting commit. The production pilot's access code is not account-level authentication or distributed quota enforcement. Local installs reported npm advisories. No package updates were made in this change.

## 9. Unfinished work

Verify the local pilot UI with user-provided credentials and the separate access code. GLM availability remains unverified live. Packaged desktop smoke belongs to a desktop release. Syllabus-to-course drafts, prerequisite-aware scheduling and teacher review remain open.

## 10. Next subphase

Define a local syllabus-to-draft workflow with excerpts tied to source locations. Test that teachers can review and edit drafts before publishing them into the local course library. Start with representative synthetic syllabi and test malformed sources, unsupported sections and extraction failures. Verify that local imports cause no network request. Compare draft usefulness with the existing manual teacher workflow in user testing before broadening it.

## 11. Critical context

`webchat/dev-server.mjs` is an archive-only loopback helper. Start it from the extracted `webchat` directory after building. The historical archive predates the current cloud route. A plain Git checkout uses the tracked build and deploy configuration.

## 12. Agent instructions

Check Git status, CI and deployment provenance before editing. Read the extracted archive's `START-HERE-LOCAL.md` and `handoff/CURRENT-STATUS.md` alongside this handoff. Keep provider credentials and student data out of Git and source archives. Preserve the separate Carryleaf and Traceback projects.

## Round 2 verification · 27 December 2026

Read docs/SEMESTER-REPAIR.md for the current finding matrix. Candidate ab63854 received separate academic and isolation static reviews. The latter flagged guest transfer contention and missing catalog evidence. The fixes at 9a9c35d include concurrent upgrade, source restoration and transfer tests. The revised web tree passed 68 unit tests and eight browser scripts. No independent post-fix certification. Desktop passed 32 unit tests and the three extracted Windows suites after waiting for the completion confirmation before navigating. The local build is unsigned.

For a new developer run use Node 24, npm ci at the root and in webchat, then run both builds and type checks. Browser tests need Playwright Chromium and reportlab. Keep live account consent and hosted evaluation separate from offline tests. Only the repair branch and its protected Preview are in delivery scope.

## Continuation from 440798e · 27 December 2026

The sections above are historical. See docs/SEMESTER-REPAIR.md for current acceptance. In webchat run npm ci, npm run build, npm run check:workspace and npm test. Run test/account_isolation_smoke.py and test/course_revision_smoke.py with Playwright and Chrome. At root run npm ci, npm run build:renderer, npm run check:renderer, npm test and python -m unittest -q. Package with publishing disabled into a new directory. Keep live identity checks separate from simulated API tests.

The owner confirmed the Neon origin for askpip-cqjrt2plp-hex-sembly.vercel.app and reached Google's account chooser. That deployment has no alias. A newly generated deployment hostname requires its own exact trust check. No wildcard, production setting or release was changed.

Read the continuation evidence in docs/SEMESTER-REPAIR.md before using older counts. The final review and deployment records live outside Git under the local Hexsembly campaign directory.

## Authenticated student inference continuation

Web chat, course advice and public outline requests use the existing gateway through the browser's Neon session. The desktop keeps its JWT transport. The student UI no longer asks for developer worker tokens or planner access codes. The server policy and legacy demo expiry remain in place. Local source search, recall and timetable tools work with the gateway unavailable. See docs/ACCEPTANCE-COMPLETION.md for the remaining acceptance procedures and docs/INFERENCE-API-v1.md for the request contract.

Streaming text previews and web module generation use the same approved gateway request contract. The browser fixture in webchat/test/hosted_course_smoke.py uses an HTTP stream with an observable delay, cancellation, a reviewed retry, checked citations and opt-in lesson URLs. See docs/PREVIEW-INFERENCE.md before enabling a student provider. Run the real provider and identity checks separately.

## Student journey and memory review

The course request accepts a reviewed subject and preserves the original message. The local model reports initialization in chat. The Memory Center supports reviewed strengths, difficulties, availability and recipient restrictions. Approved availability can set the planner's initial time budget. The learner can explicitly remove an exact-topic memory from chat.

Desktop streaming waits for a clean end before accepting completion. The current lesson checkpoint can be opened from a conversational quiz request. See the associated unit and rendered smoke checks for synthetic coverage.

Live hosted course generation is currently constrained by the development gateway's rolling request cap. A real Cloudflare outline succeeded, while the next module request was rejected at that cap. The separately metered Cloudflare allocation still had capacity. The capped requests remain in place. Google sign-in was reported by the owner, while callback, account session and cross-device restoration have not been independently verified in the current browser environment. Exact-revision independent reviews and the full student journey remain open.

## Adaptive learning handoff

See [adaptive learning acceptance](docs/ADAPTIVE-ACCEPTANCE.md) for reproduction commands and current evidence. Hosted generation needs a free rolling-cap slot. Publish only a protected development Preview.
