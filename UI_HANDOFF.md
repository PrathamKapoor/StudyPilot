# StudyPilot UI handoff

## Authentication and release integration

The desktop branch owns the entry contracts, authentication screen, and download resolver. The landing checkout retains ownership of its visual design, Pip motion, favicon, and shared landing build. Route browser entry through `/start.html` and desktop downloads through `/api/desktop-release?download=1`. Review the desktop branch changes before integrating those links into new landing markup.

Updated 26 December 2026. Public repository: https://github.com/PrathamKapoor/StudyPilot. Production: https://ask-pip.vercel.app.

## Current state

The landing restored for the user is the earlier white, Causal-inspired StudyPilot page from commit 711fbc7. The user explicitly identified it using a screenshot. It includes the original centered Pip, “Make progress, not just notes” hero, orange demo section and feature sections. Preserve this identity when continuing UI work. The application workspace and backend are separate from the public landing.

The animated 3D Pip starts at approximately 20% of viewport height and shrinks while scrolling to the earlier landing size. The transition reverses when scrolling back. Reduced-motion users see the settled size immediately. The implementation is in `webchat/src/landing.jsx`, `webchat/public-landing.css` and the existing `webchat/src/pip.js` model.

The original flat orange Pip favicon is `webchat/assets/pip-icon.png`. The existing `webchat/src/favicon.js` makes its eyes move left and right when the browser tab is inactive and restores the original favicon on return. The animation is loaded on the landing, entry, course and study pages. The user explicitly requested retaining this favicon.

The desktop app retains the existing triangle icon in `desktop/studypilot.png`. A separate prior experimental Pip-icon build exists locally and is superseded by this decision.

## Entry and integration

`webchat/index.html` is built for both web root and `/about.html`. Landing entry links use `data-try` and route fresh visitors to `/start.html`. Existing saved browser chats or course progress can resume through the existing logic in `webchat/src/landing.jsx`. The native build maps entry links to the existing student profile screen. `webchat/build-landing.mjs` builds the shared native intro and browser landing. `desktop/main.cjs` registers native intro assets.

The demo at `webchat/assets/studypilot-demo.mp4` is a real recording of the current hosted workspace. Keep the current app navigation, local profiles, course/session data, consent, IPC isolation and backend contracts intact. The user's backend agent is working independently. Coordinate integration with that agent before merging or changing its files.

The separate working checkout `C:/Projects/studypilot/StudyPilot-git` is on `desktop/student-course-player`. Its latest observed commit was `5e1d782` when this handoff was written. The landing work has been merged into this checkout alongside the backend agent’s work. Review the merge and current working tree before continuing.

## Verification and evidence

The landing, video, entry, navigation and retained course state passed browser smoke tests at 390×844 and 1440×900. The course and workspace smoke tests passed, and the root desktop suite passed 23 tests. The packaged Windows executable passed the native landing, profile creation, history and profile unlock smoke test. The favicon animation was checked by simulating visibility changes and verifying alternating frames and restoration of the original image. Browser scheduling may throttle background timers.

Screenshots are in `C:/Projects/studypilot/Desktop-redesign-evidence/pip-scroll`, including `live-hero-1909.png`, `live-settled-1909.png` and `pip-3d-icon.png`. These are local evidence and are not committed.

Useful commands from the repository root:

- `npm run build:renderer`
- `npm test`
- `python desktop/smoke_landing.py`
- `npm run build --prefix webchat`
- `python webchat/test/smoke.py`

Production deployment for the inactive-tab animation was reported ready on Vercel at commit `845091a`. Browser caches may retain an earlier favicon until refreshed. The UI handoff commit itself contains documentation only.
