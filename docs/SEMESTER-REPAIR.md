# Semester repair preview

The working branch starts at b413814. Main at inspection was f4243ae. The historical submission was not independently identified. The [protected Preview](https://askpip-c06qtwkcw-hex-sembly.vercel.app) was built from the webchat tree at 1dfe12e. A Vercel login protects it. Stable studypilot-v1.1.0 resolves to the Windows x64 ZIP at 7b16a03. That release predates these changes. The local unsigned 1.2.0-rc.1 package was exercised separately. No release promotion.

## Evidence by finding

The baseline web suite passed 42 tests despite a reproducible PDF failure in built Chrome. Other starting conditions below include source inspection. They are not all separately captured failing tests. Grouped IDs share paths and evidence. Later commits refine earlier ones.

| IDs | Baseline and change | Verification and limits |
| --- | --- | --- |
| 01, 25 | Destroying the document proxy failed on a single page. c13de6b cleans up the loading task and reports individual results. | Chrome imported 4/8 including DOCX and a truncated 31-page PDF. Blank, encrypted, corrupt and oversized files reported reasons. 10/11 succeeded in the file-count run. |
| 02, 27, 28 | Global consent and a storage-backed handoff could include unsaved work. f6b1c07, 791d8f6, 1b90c2f and 1dfe12e scope saving and show earlier drafts. | Chrome saved A, opened unsaved B and saved C. Only A and C returned. B absent from local and session storage. No IndexedDB databases or cache names observed. Legacy global records cannot prove each historical opt-in. Browser profiles share data across account changes within one origin. |
| 03, 16, 26 | Original question entered history before success. f6b1c07 and 1b90c2f separate edited approval, retry and archived dialogue. | Mock 503, reviewed retry, follow-up and archive checks passed. No privacy sentinel sent. Edited questions use an omission marker. Live inference excluded. |
| 04 | Clearing materials previously erased history. f6b1c07 and 1b90c2f separate actions. | Current thread deletion and failed storage deletion exercised. Saved dialogue and independent course copies can remain. Full multi-tab concurrent deletion matrix outstanding. |
| 05, 06, 20 | Planner navigation lost attachments and lesson context could persist. 791d8f6 and 1b90c2f use a same-origin tab and scoped conversation restoration. | Chrome transfer with deployment headers, direct planner entry and saved embedded conversation reload passed. Popup permission required. Dedicated cross-course pin reuse is not offered. |
| 07, 08, 09 | C selected an incidental substring, Python and DBMS missed, 13 became 12. 791d8f6 and 1b90c2f share the matcher. | Web and native tests cover aliases, ambiguity and 13 units. Web outline supports 20 modules. Complex headings and semantic unit matching remain limited. |
| 10 | Generic self-review earned progress. 791d8f6 and 1dfe12e separate ungraded outlines and grounded checks. | Two supported concepts, distinct answers and citations. Chrome exercised wrong DNA repair and gene regulation answers. Recognition depends on specific excerpt patterns and does not generalize to arbitrary materials. |
| 11, 12 | Day buckets lacked actual slots and undo. 791d8f6 and 1dfe12e add an editable local timetable. | Two browser journeys, lab exclusion, split, decline, apply, undo, reapply and restart passed. A 90-minute task in 30 minutes reported 60 missing. Work from other courses is entered manually. No automatic semester-wide reconciliation, calendar sync or native equivalent of this web decision panel. |
| 13, 14, 15 | Ranking dropped short lines. 791d8f6 through 1dfe12e retain rows and compare notices locally. | Exam March 19, lab March 12, CS101 March 25, deadline March 31 and 75 percent attendance checked separately. Reverse-order correction and rumor, inline provenance, unseen May notices and CSV checks covered. Confirmations are transient. Arbitrary paraphrases, persisted fact history and downstream replanning remain open. |
| 17 | Review could proceed past the cutoff. f6b1c07 adds a content-free availability check. | Controlled clock before, at and after cutoff, mock 429, 503, timeout and interrupted stream. Preview GET returned demo availability. This does not establish live model health. |
| 18, 21 | Floating controls and theme discontinuity. 791d8f6 and 1b90c2f add a dock, first-paint theme and mobile back action. | 24 study/course combinations across 320, 390, 768, 1366, 1440, 1920 in light and dark showed no measured Pip overlap in tested initial states. Chrome WebGL smoke separate. Full keyboard-open and enlarged-text matrix remains open. |
| 19 | Sign in linked to desktop profile. 791d8f6 routes directly to auth while preserving native mapping. | Chrome guest expiry across tabs with mocked session, public landing paths and protected Preview HTML verified. Live Google consent, email delivery and exact trusted-domain configuration outstanding. |
| 23, 24, 29 | Low-contrast labels, missing quiz grouping and ambiguous send action. 791d8f6 through 1dfe12e address labels, accessible group, counts and review copy. | Keyboard radio selection, status feedback and responsive browser checks passed. Full computed contrast and screen-reader coverage outstanding. |

## Verification notes

- Both directories used npm ci. Root ran npm run build:renderer, npm run check:renderer, npm test (30), python -m unittest -q (65), and npm run package with publishing disabled. Packaged smoke_student.py, smoke_semester_student.py and smoke_native.py passed on Windows.
- In webchat, npm run build, npm run check:workspace and npm test (50) passed. Guest, course, workspace and semester browser tests passed. Chat and landing checks ran with video cases excluded.
- At the controlled March 15 clock, Tuesday 14:00–17:00 was blocked. A missed repair answer cited page 1 and proposed 18:00–18:15. CS101 retained 30 minutes across Tuesday and Wednesday. Undo restored the previous slot. Reapplying and reopening showed one attempt.
- Independent static reviews of 791d8f6 raised retry leakage, failed deletion, autosave consent, course status, evidence readability and mobile navigation. Patch review of 1b90c2f confirmed key repairs and requested prior-draft and conflict clarity. Those changes and a second browser regression are in 1dfe12e. No independent full-build certification.
- Preview access returned an anonymous redirect. Authenticated study, auth, chat availability and release metadata were checked without student content. No live provider or OAuth result is implied.

## Round 2 verification · 27 December 2026

This section supersedes earlier limitations where a newer test is named. Verified means the specified local scenario passed. Partial means an acceptance condition remains open. Source fixtures are synthetic. Finding 22 is excluded.

| Finding | Status | Evidence or remaining gap |
| --- | --- | --- |
| 01, 25 | Verified | Real single-page PDF, DOCX, protected, blank, broken, oversize and truncated inputs. Four of eight intentionally mixed files imported. The batch cap accepted ten of eleven. |
| 02, 27, 28 | Partial | Per-course save, unsaved handoff, guest opt-in, simultaneous upgrade, logout and second-account checks. Browser profiles are not a confidentiality boundary. Legacy records can be exported locally. |
| 03, 16, 26 | Partial | Reviewed text survived simulated 503 and retry without the redacted sentinel. Live hosted inference remains untested. |
| 04 | Partial | Two open course tabs, deletion and stale autosave passed. Archive writes check for removed threads. Simultaneous writes across every browser storage path remain unproven. |
| 05, 06, 20 | Partial | Real tab and same-tab transfer, saved course restart, direct planner navigation and lesson context. Cross-course reuse of explicit source pins remains limited. |
| 07, 08, 09 | Verified | Whole-word aliases, ambiguous titles and 13 outline units retained on both clients. |
| 10 | Partial | Five local concept families, including database indexing, heat flow and unit tests. Seven supported examples have expected answers and citations in grounded-r2.test.mjs. Denials and reversed claims abstain in the tested cases. Arbitrary prose is not covered. |
| 11, 12 | Partial | 250 seeded tiny schedules matched exhaustive allocation. Browser and Windows use the same deadline-first logic. Automatic estimates cover the next incomplete lesson per other course. Full notice processing on Windows remains open. |
| 13, 14, 15 | Partial | Clause offsets, mixed-language queries, supersession, same-day times, quoted CSV, confirmed facts, reversal and removal passed. Unsupported zones, complex clauses and desktop evidence parity need review. |
| 17 | Partial | Controlled cutoff and failure tests pass. Live service health and authenticated streaming remain unverified. |
| 18, 21 | Partial | No measured Pip overlaps in 24 initial views across six widths and two themes. Keyboard task creation and short viewport checks passed. Physical mobile keyboard and full zoom matrix outstanding. |
| 19 | Blocked | Mock sign-in, guest expiry and logout passed. Live Google, email and trusted Preview origin need owner authorization. Stable Windows download remains at 1.1.0. |
| 23, 24, 29 | Partial | Keyboard quiz, controls and status names exercised. Minimum computed contrast 7.30 to 1 across 16 sampled elements per theme. Manual screen reader coverage remains open. |

The original diagnostic improved from 2 of 7 to 7 of 7. In course_revision_smoke.py, a quoted Monday meeting blocked 17:00–18:00. The database task retained Monday 18:00–18:25. A wrong thermodynamics answer cited PDF page 1 and proposed Tuesday 18:00–18:15 before the corrected exam. Decline, reconsider, apply, undo, reapply and restart passed. Removing the correction invalidated the plan, recommit produced a new proposal and removing the PDF removed its excerpt. account_isolation_smoke.py, guest_transfer_smoke.py and catalog_sources_smoke.py exercise the storage boundaries.

Two separate read-only reviews of ab63854 used the same model family. Their scope was static and complementary. Regressions cover the two identified problems. Keep live sign-ins, stable packages and production outside local acceptance claims.

## Continuation evidence · 27 December 2026

Retain the finding statuses above with these updates. The local suite now has 92 web, 36 desktop and 65 Python tests. The original diagnostic still passes all seven cases. Eight browser journeys passed against the built workspace. These results apply to the named scenarios only.

| Findings | Status | Additional evidence |
| --- | --- | --- |
| 02, 27, 28 | Partial | Stale tab sign-out regression and initial offline session lock, recovery and revocation in Chrome with simulated sessions. |
| 03, 16, 17, 26 | Partial | stream-integrity.test.mjs exercises malformed, torn and stalled streams, split Unicode, sanitized upstream errors and request parsing. Live inference remains open. |
| 10 | Partial | Glossary recall in glaciology, rhetoric and botany, plus native geology. Checked source offsets, correct choices, negative cases and page retention. General prose and teaching quality require further evaluation. |
| 11, 12 | Partial | Nine additional reconciliation tests cover dated conflicts, limited spare capacity and redundant or late reviews. The two-course browser demonstration still passes. |
| 18, 21, 23, 24, 29 | Partial | Inspected dark course and task views, including focus after adding and removing a task at 360 pixels. Assistive technology review remains open. |
| 19 | Blocked | Owner reached the account chooser on the previously authorized Preview. Mock callback, cancellation, expiry and sign-out checks passed. Personal Google consent, email and desktop browser return remain unverified. |

The remaining rows retain their earlier scope. No release approval follows from these checks.

### Rechecking the desktop week

The first read-only review of 0750963 questioned the single daily slot. Splitting a 50-minute lesson over two days with a 30-minute daily cap is correct. Two short lessons and an evening start exposed lost capacity and suggestions in the past. The new academic.test.cjs case covers a partially occupied evening, an elapsed start minute and the daily limit. The planner now consumes available gaps between classes. Additional glossary cases reject a following retraction and lists of incorrect claims. A separate 5,000-plan check verified minute conservation, excluded busy intervals, daily limits and deadline feasibility, including 1,323 initially feasible schedules.

### Follow-up from 024dae0

Two fresh Codex review sessions and an Antigravity review of supplied code excerpts found issues in scheduling, hosted drafts, validation and recovery. The first Antigravity harness attempts returned no usable text. Only the excerpt review counts. No personal or live-service data was included.

* A hosted course suggestion now needs clean stream termination before display. course_smoke.py sends partial text and an error and checks that the draft is empty.
* The learner can retry session verification without losing the selected page. The guest clock already rejects stored deadlines beyond two hours, so the proposed multi-week timer overflow was not reproducible.
* An overdue course no longer blocks another course's timetable. Expired targets are reported separately. A changed daily budget prevents applying an outdated proposal. The native calendar recovers missed checkpoints recorded before availability.
* Weekly planning supports custom start and end times and skips holidays and exam days. The native session form and the browser task editor check fields before committing.
* A new local Chrome experiment used four phonology definitions. An incorrect answer for Apheresis cited seminar.txt line 1 and added a 17:00–17:15 review on 7 April 2031. Apply, undo, reapply, reload and source deletion passed. The glossary deliberately skips equivocal claims and still uses deterministic distractors.

## Progressive replies and web curriculum

| Findings | Status | New evidence or dependency |
| --- | --- | --- |
| 03, 16, 26 | Partial | A delayed HTTP fixture displayed the first text before completion. Stop left the export disabled. Review and retry produced one complete turn with linked public sources. Removing the lesson link clears its optional URLs. |
| 06, 10 | Partial | The web generated a module and assessment through the same reviewed gateway contract as desktop. The browser approved the draft, displayed a checked source quotation and rejected a wrong answer. The fixture is synthetic. Source contradiction, assessment quality and cross-course reuse need further checks. |
| 17, 19 | Partial / Blocked | See PREVIEW-INFERENCE.md for the gated student runtime and identity checks. A provider qualified for live student use and a dedicated live test learner remain open. |
| 23, 24, 29 | Partial | Loading, writing, stopped, interrupted and completed states expose status text. The browser exercised the controls in a narrow viewport. Manual screen-reader and mobile keyboard runs are open. |

The next continuation corrected outline consent to display any reviewed public URLs, discarded generated modules after planning edits, and added a fifth-choice grading regression. The legacy branch exclusion of smoke.py skipped the whole landing and chat journey because it included video playback. The smoke case now retains the existing navigation, import, review, chat, recall, keyboard and idle erasure checks and runs on the repair branch. Video assertions are outside this campaign. Live provider and identity findings remain open pending the separately authorized test account.

## Cloudflare commissioning and local regression evidence

The web unit suite passed 115 tests, desktop passed 36, Python passed 65, and the original diagnostic passed 7 of 7.

| Findings | Status | Evidence and gap |
| --- | --- | --- |
| 04 | Partial | The isolated browser stale-save regression and Chrome account-isolation suite passed. Atomic deletion across every storage writer remains unverified. |
| 10 | Partial | Live network retrieval found passages in all five subject fixtures. A live thermal conduction module and assessment passed curriculum validation. Independent grading and the full five-subject course journeys remain open. |
| 11, 12 | Partial | Expired saved tasks are reported as shortfalls while feasible dated work continues. The corrected-exam Chrome test retained evidence, conflict handling, undo and restart. Native and complete semester parity still require acceptance. |
| 16, 17, 26 | Partial | Workers AI returned a progressive reply with a verified citation, and structured outline, module and assessment passed on the local production-mode gateway with a synthetic learner. Development Neon quotas passed a rollback-isolated check. These checks did not exercise a signed-in protected Preview learner. |
| 19 | Blocked | Complete Google callback, email verification and packaged Windows return remain dependent on a personal learner session. |
| 23, 24, 29 | Partial | The hosted planner has persistent polite status and visible keyboard focus. Manual assistive technology verification remains open. |

The existing finding statuses remain in effect. The revision does not carry a stable release approval.

Exact-revision independent reviews by Codex Luna, Codex Sol and Antigravity Gemini on 7e58696 identified a stale same-tab learner key, lost desktop curriculum URLs, duplicate evidence preventing web approval, an overly narrow passage match, and false conflicts during local dependency invalidation. The follow-up includes regressions for these defects, previously accepted desktop profiles, prior deadline validation, and planner approval controls at constrained sizes. Google initiation for the earlier protected Preview reached the live Google redirect from the development Neon relay. That evidence ends before personal consent and before the callback.
