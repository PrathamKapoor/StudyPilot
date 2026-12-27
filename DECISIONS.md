# StudyPilot decisions

### D-008. Use a browser-local guest trial

- The web workspace uses one absolute two-hour deadline per browser profile and origin. It needs no hosted account or provider credential. Successful onboarding or entry into a signed-in workspace consumes a started trial without removing coursework.
- The deadline is an onboarding prompt. It does not grant hosted gateway access. Clearing site data or using another browser profile resets the trial.

### D-007: Separate initial identity, encrypted profiles and stable downloads

- Hosted identity is verified by Neon before a desktop profile is selected. Existing profile bindings use the same issuer and account hash as the gateway. The local passphrase and explicit link consent remain part of profile activation.
- Browser sign-in uses a same-origin relay for the existing Neon branch and keeps the provider session in HTTP-only cookies. The inference gateway is outside the authentication flow.
- GitHub's latest stable release supplies desktop download metadata. The resolver recognizes the legacy versioned Windows ZIP and the canonical Windows x64 name. Release automation builds clean tagged source, rebuilds the renderer, embeds provenance and verifies the extracted package.

### D-006: Use Neon's one-time verifier for desktop Google sign-in

- Date and phase. 2026-12-26 desktop authentication.
- A system-browser Google sign-in starts against the existing Neon Auth branch. The desktop binds one three-minute loopback listener to a random port and validates the one-use state. Neon requires the original challenge cookie when Electron redeems the returned verifier.
- The desktop holds the challenge and resulting hosted session in main-process memory. Linking still requires confirmation and a gateway-verified account identifier. Email sign-in and the offline passphrase use their existing entry points.
- A live Windows run completed a user-authorized Google sign-in, verified gateway identity, and confirmed that local profile data survived restart with no remaining hosted session. Focused tests cover invalid state, malformed callbacks, cancellation, expiration, replay and unsafe browser targets.

### D-004: Connect hosted Pip and progressive curriculum through the desktop v1 transport

- Date and phase. 2026-12-26 desktop integration.
- The renderer previously called the legacy local reply and draft actions. It now reviews public requests and uses gateway streaming, cancellation, terminal completion and local citations. Recent conversation context is bounded and explicitly reviewed. Hosted identity is linked by verified subject. Existing encrypted profiles remain the entry point.
- Approval now requires sufficient authored content for a new manual lesson. Hosted outlines stay in review until each module passes validation and receives explicit approval. The AVL outline has a curated prerequisite sequence and still uses hosted generation for module material.
- A live follow-up hit the earlier 500-token response ceiling. The gateway retains truthful incomplete status and now gives the model a bounded 1,450-token budget with a concise-answer target.
- A later AVL module copied a quotation inaccurately and failed validation. The model now selects the identifier of an actual passage. The gateway resolves and validates the verbatim quotation before returning the existing public citation shape.
- Related files. `desktop/student-ui.js`, `desktop/student.cjs`, `desktop/gateway-client.cjs`, `desktop/hosted-session.cjs`, `webchat/server/gateway/`, and `desktop/smoke_gateway_student.py`.

### D-005: Store semester and learner records in the existing encrypted profile

- Date and phase. 2026-12-26 Semester Workspace.
- The optional versioned academic record uses the existing atomic profile write and encryption. Older profiles load without migration or data duplication. Stable subjects survive timetable replacement. Per-field policy review and local text retrieval keep academic evidence inspectable and avoid a second database and separate index lifecycle.
- This release uses local matching against small approved documents and policies. XLSX support reads the first worksheet with prescribed headings. PDF import requires recognizable timetable rows. Rich layouts, OCR and semantic indexing need independent acceptance.
- Related files. `desktop/academic.cjs`, `desktop/student.cjs`, `desktop/student-ui.js`, `studyfiles.py`, and the native and unit regression tests.

### Restore the public entry separately from the learning workspace

- Recover the StudyPilot landing originally added in `711fbc7`. Keep its product-led structure, 3D Pip model and demo slot. Replace the obsolete recording with a capture of the current approved browser workspace and style the landing with its Geist, Lucide, black and orange visual system.
- Use the JCodesMore observe, map, rebuild and compare workflow. Causal showed the product early with a short explanation. Minimal Gallery informed the restrained typography and spacing. StudyPilot uses its own branding, copy, implementation and recording.
- Build the same landing source for the web and Electron. The web app keeps its existing `/study.html` and `/course.html` routes. Electron hands off to the existing profile screen using its allowlisted internal route and exposes the study bridge only on the student page.
- Restore eligible browser state through the existing workspace routes. Browser history and progress remain opt-in. Browser local state never serves as an authentication credential. The signed-in desktop flow remains local to the installed application.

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

### D-003: Gate public inference separately from the local learning profile

- Date / phase / commit: 2026-12-25, desktop gateway, commit containing this entry.
- Context: The existing planner accepts catalog IDs, and the former online desktop path uses a temporary demo. Neither provides a hosted identity or reliable stream completion for curriculum.
- Decision: Add a v1 SSE route. Verify Neon JWTs with the established JOSE library, reserve bounded requests using a Vercel-linked Neon Free development database, and match both model finish reason and transport termination. Use the existing exact provider IDs and require a checked zero-cost, zero-retention OpenRouter endpoint before an eligible fallback. Development NVIDIA access remains development-only.
- Why: Live NVIDIA returned completed synthetic answers after concise structured-output controls. GLM remained at quota. Live Neon issued a valid JWT and rejected a parallel request for the same identity.
- Alternatives considered: Reusing the old shared planner access code would not scope per-user limits. Routing through an unconstrained model router would drop the existing cost and privacy controls.
- Consequences: No public launch through the development model. A cold instance has its own circuit state, while the database enforces shared quota. Production trusted domains must be explicitly configured. The original API remains available.
- Packages: `jose@6.3.1` for standard verification, `@neondatabase/serverless@1.2.2` for parameterized Neon queries, and `htmlparser2@12.0.0` for inert HTML extraction. Existing PDF.js handles bounded lecture notes.
- Files: `webchat/api/v1/inference.js`, `webchat/server/gateway/`, `webchat/api/syllabus.js`, webchat package manifests, `webchat/vercel.json`, `webchat/.env.example`, `webchat/test/gateway.test.mjs`.

### D-004: Approve one grounded module at a time and adapt pacing locally

- Date / phase / commit: 2026-12-25, desktop gateway, commit containing this entry.
- Context: Generating whole courses risks truncation and unsupported content. Scheduling must use learner evidence without sending it to providers.
- Decision: Separate intent, research, outline, module and validation operations. Require reviewed prerequisite order, verified passage matches and valid assessments. Cache approved modules in the encrypted profile and compute future study minutes from local timing, attempts and feedback.
- Why: A single completed module can be reviewed and retained without waiting for other modules. Local pacing works without cloud identity.
- Alternatives considered: Persisting full draft JSON and study telemetry in Postgres would send private material to the service.
- Consequences: Outside curated discovery, a public educational URL is required. Staff review decides whether claims and explanations are pedagogically sound. Frontend controls use a typed contract.
- Files: `desktop/student.cjs`, `desktop/student-preload.cjs`, `desktop/gateway-client.cjs`, `desktop/curriculum-approval.cjs`, `desktop/adaptive.cjs`, `desktop/learning.cjs`, `desktop/adaptive.test.cjs`, `docs/INFERENCE-API-v1.md`, `docs/GATEWAY-VERIFICATION.md`.

### D-009. Separate transient course transfer from persistence

The sessionStorage handoff wrote unsaved material to disk. A framed course conflicts with DENY and frame-ancestors none. Use a new same-origin tab, check the opening window, origin and nonce, and acknowledge validation before clearing an approved draft. Keep the existing framing policy. A blocked popup leaves the workspace intact. Roll back the repair branch as a unit, including packaging inputs. Export new records first because the previous reader does not enforce individual consent.

### D-010. Keep reviewed text and schedule decisions local

Commit only complete chat pairs. Omit the original question after free-form edits, including retries. Store attempts separately from timetable snapshots. The minute allocator uses local dated windows, merges overlapping availability and excludes timetable rows. The learner reviews the displaced work. The existing study outline remains a separate estimate. Cross-course automatic synchronization and arbitrary subject generation remain open.

## Round 2 verification · 27 December 2026

Use a learner namespace for browser records and an exclusive browser lock for guest moves. If the lock is unavailable, skip migration. Browser storage still relies on the operating-system user for confidentiality. Keep desktop data inside the encrypted profile.

Use one CSV tokenizer, preserve physical source locations, and schedule by earliest deadline with review as a tie breaker. The optimizer assumes divisible minutes and shared availability. An assessment needs a supported, directional claim or an authored lesson. A source removal can invalidate a plan and convert a sourced lesson to ungraded practice. Keep hosted requests separately reviewed and preserve the existing provider cutoff.

## 27 December 2026 · Preserve evidence across interruptions

A broken stream could relay a successful terminal frame before a later error. The relay now validates bounded UTF-8 events and releases completion only at a clean end. Browser retries still require the reviewed text. Neither endpoint selection nor the public cutoff changed.

For unfamiliar terms the planner uses explicit definitions and alternatives from the same reading. Ambiguous matches abstain. This supports recall, with no claim of semantic verification. The scheduler reserves deadline capacity before adding or moving reviews. It reports unfilled time. Revert the scoped runtime commits independently if required. Keep the existing local storage format and preserve learner exports.

Expired targets are disclosed but no longer treated as schedulable deadlines. Preserve the work estimate. A learner must recommit an outdated daily limit before applying a revision. Keep the account page sealed during a failed initial check so an in-place retry is possible.

### D-028. Keep Cloudflare commissioning separate from learner acceptance

- The dedicated account is owner-confirmed Free and the pin is @cf/openai/gpt-oss-20b. Development workers and student inference have separate credentials.
- Permit bounded upstream framing overhead on the Cloudflare stream. Preserve downstream text, citation, terminal event and token limits. Present only validated citations in a completed answer.
- Rank the same evidence window returned to the learner. Require matching words in the passage itself and treat the section heading as supplemental evidence.

### D-029. Keep generated evidence reusable within an approved course

- Materialize a shared web evidence entry for the same public URL, locator and excerpt. Each lesson keeps its own quotation and receives the same deletion label for shared evidence.
- Keep approved public URL selection for desktop module continuation. Older profiles can review public references recovered from already cited evidence.
- Preserve terminal validation when an upstream model repeats a finish marker. Treat a length-limited stream as incomplete even if its usage arrives.

### D-030. Use locally evaluated language inference

Use a pinned browser embedding model for uncertain study requests and opt-in related-memory lookup. Check public model assets at build time and keep the deterministic path available offline. Apply record permissions and exclusions before ranking. Keep the shared frozen evaluation fixture intact and report local model measurements separately from product acceptance.

## Local source-backed readings

Use a uniquely matched imported section as an optional reading. Preserve its source locator and separate self-checks from graded mastery. Reject outline-only hosted lesson bodies and retain the draft for recovery.
