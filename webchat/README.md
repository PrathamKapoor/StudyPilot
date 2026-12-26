# Ask Pip — StudyPilot browser edition

A course planning and chat companion to the StudyPilot desktop app. The browser imports PDF, DOCX, text, Markdown, CSV and JSON files (2 MB per file; at most 20 materials; up to 30 PDF pages), accepts public HTTPS syllabus links or pasted notes, and supports finding, inspecting and selecting excerpts locally. The 3D bookmark mascot animates as it listens, reads, thinks and replies; hats and glasses are configurable.

## Run and deploy

Node.js 24: `npm ci`, `npm run build`, `npm test`. Deploy this directory as a Vercel project with build command `npm run build` and output directory `public`; its functions support authentication, inference, release resolution and educational materials. Browser journey: `CHROMIUM=/path/to/chromium python test/smoke.py` (Python Playwright). The smoke uses mocked network responses; live deployment should be verified separately.

## Privacy and retention

No student document or transcript storage on Vercel or Fly. Browser memory holds parsed material, selected passages, access token and session chat. An explicit review of the outbound text is required before the model gets context. Syllabus retrieval sends the public URL to Vercel and retrieves the response; private addresses, signed URLs, redirects and non-HTTPS endpoints are rejected. Do not send personal or confidential information to the shared demo. The dedicated Fly worker requires a service-scoped token; use access settings to enter it in the browser. The shared demo has a temporary availability window, ending December 31, 2026 at 10:30 IST.

Idle expiry defaults to 30 minutes, configurable to 5, 15, 30 or 60 minutes. Meaningful input resets the timer; replies do not. On expiry, reset the chat, material, source selections, token, buffers and pending request. Background tabs may enforce on resume. Closing or reloading clears volatile state. Opted-in records and preferences can remain as described below. Original files and explicitly downloaded transcripts remain untouched. This is logical deletion, not a promise of forensic erasure or deletion of infrastructure logs, and a remote request already submitted cannot be recalled.

### What stays in this browser

| Store | Lifetime and deletion |
| --- | --- |
| Material drawer and links | Memory per tab. Clear materials removes extracts, search results and pins in that tab. Copies already sent to another tab are independent. Clearing inside a course also resets its attached timetable. Lesson content and approved dialogue may remain. |
| Planner | One optional draft in localStorage. Expires on read after seven days. Changing a resumed topic starts unsaved work. Delete the earlier draft explicitly or replace it by saving. Select files again after reload. |
| Course records | Saving includes the course, selected extracts, progress, attempt evidence and timetable in localStorage. The library expires after seven days without a save, checked when opened. Uncheck Save to remove that course from the saved set. Clear saved course data resets the library. Export before leaving if saving is unavailable. |
| Chat archive | Optional localStorage, up to 12 conversations and 40 messages per conversation. In-course chat requires course saving too. Idle expiry clears saved chats. Delete current chat removes its saved copy. Clear saved conversations removes the archive but leaves the open discussion in memory. Further turns can save it again. |
| Guest and identity | The independent two-hour guest deadline is in localStorage across tabs. Expiry prompts sign-in and does not erase courses. The hosted workspace marker uses sessionStorage. Browser records are scoped to origin and browser profile. Use separate browser profiles on shared machines. |

Clearing site data erases that origin’s saved browser records, preferences and guest state. Exports remain on disk. Course transfer opens a same-origin tab and sends selected extracts in memory. Allow pop-ups for your workspace if opening fails.

### Try the local timetable

Open **Study plan**. Enter one local date and two 24-hour times per line in Study windows. Add other commitments in the same format. An attached CSV with Subject, Day, Start and End columns also blocks class time. For movable work enter a label, minutes and optional YYYY-MM-DD deadline separated by commas. Commit the timetable before taking a checkpoint. A missed check can propose a 15-minute review. Compare all slots, decline or apply, and use Undo to restore the earlier timetable without deleting the attempt. This timetable is local to a course and can include manually entered work from other subjects.

Run python test/semester_smoke.py after the web build with Playwright and Chromium installed. It checks the course handoff under deployment headers, keyboard grading and timetable persistence using synthetic records.

## Compression and capacity guards

Imported text extracts are packed locally using lossless gzip, keeping raw bytes instead when compression would increase size. The material collection is admitted against both a 256 KiB stored-byte ceiling and a 768 KiB expanded-byte ceiling. Original files are never overwritten. The sidebar shows resident material bytes and actual savings; this is not a measure of the browser's entire memory footprint. Conversation retention is bounded to 40 messages, and recent context is compacted and clipped on a UTF-8 boundary before review. Short requests are limited to 96 generated tokens, instructional requests to 192; the dedicated worker already has hard queue, per-minute and per-day admission limits. The Vercel proxy cancels its upstream request when the client connection closes. These controls reduce resource pressure and spending but cannot eliminate all abuse or provider usage.

The separate public landing page is at `/`; the course workspace is at `/course.html` and the source-grounded chat is at `/study.html`. The browser can suggest relevant passages via a trained local ranker and create extractive recall prompts with a self-rated retry queue. Both are local, no inference quota required. The model is trained from original synthetic examples, not student data, and its ranking scores are not calibrated answer confidence. See [research and exact design references](research/README.md).

### Course-based learning

Open `/course.html` to select a subject, study lessons with worked examples, complete the embedded knowledge checks, and build a daily plan. Failed questions are queued for review. Teachers can create and export course JSON for learners to import. The sample subject library is introductory material, not accredited coursework. Quiz keys are visible in the exported file for offline self-study; this is not a secure high-stakes examination service. Local progress is opt-in and can be erased in Syllabus → Local data preferences. The optional AI planning draft uses the existing review-gated worker; local schedules and grading do not require AI.

Browser acceptance: `python test/course_smoke.py` in addition to the chat acceptance test.

### Optional dual-provider planner (restricted prototype)
The Study plan tab includes a review-gated public-course draft: NVIDIA Nemotron direct first, OpenRouter GLM-5.3 free fallback. See [configuration and architecture](research/OPENROUTER-PLANNER.md) and `.env.example`. Server keys never go to the browser. Only fixed published course outlines are sent; personalized scheduling and custom courses remain local. NVIDIA hosted free access is for prototyping, not unrestricted production. Live model evaluation requires the new NVIDIA secret.
# Hosted workspace

The production home (`/`) and `/about.html` show the public overview and real product demo. `/start.html` offers the browser workspace and desktop profile options. `/study.html` opens the chat-first workspace and `/course.html` opens learning, checkpoints and the embedded Pip conversation.

The React/TypeScript islands add conversation search, an optional remembered planning dialogue, and an editable curriculum. They build with the existing esbuild application and share the official React Bits source with Electron. Review message shows the outbound text. Send approves that text. Free-form edits omit the original question from chat memory. The browser can create a local self-study outline from a syllabus. Hosted identity and grounded inference require a configured production gateway.

`npm run check:workspace`, `npm run build`, `npm test` and `python test/smoke.py` exercise the hosted UI. Set `STUDYPILOT_WEB_SCREENSHOTS` to an existing folder to record browser workspace captures.
