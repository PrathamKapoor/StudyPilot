# StudyPilot UI handoff

## Hosted planner accessibility

The outline and handoff status stay in a mounted live region. Successful requests and stops use a polite announcement. Failures use an alert. Keyboard focus is visibly outlined on planner controls in both themes. Course approval follows the lesson evidence and assessment in document flow so these controls cannot obscure the review. Manual NVDA verification remains open.

## Authentication and release integration

The desktop branch owns the entry contracts, authentication screen, and download resolver. The landing checkout retains ownership of its visual design, Pip motion, favicon, and shared landing build. Route browser entry through `/start.html` and desktop downloads through `/api/desktop-release?download=1`. Review the desktop branch changes before integrating those links into new landing markup.

Updated 26 December 2026. Public repository: https://github.com/PrathamKapoor/StudyPilot. Production: https://ask-pip.vercel.app.

## Landing-page reference audit (26 December 2026)

Active UI checkout: `C:/Projects/studypilot/StudyPilot-pip-scroll` on branch `main` (starting commit `3d5bdde`).
Separate backend checkout: `C:/Projects/studypilot/StudyPilot-git` on `desktop/student-course-player` (`5e1d782`) — untouched.
Older uncommitted checkout: `C:/Projects/studypilot/StudyPilot-landing` (`36de157`) — untouched.

### 1. Live reference: https://causal.so/
- **Sections inspected**: `#hero` (1411px), `#about` sticky showcase (3636px desktop, 3047px mobile), `#features` (833px).
- **Fonts loaded**: `Manrope Variable` (200–800) and `Inter Variable` (100–900). H1 `60px/72px` weight `700`.
- **Observed motion triggers & behavior** (Playwright verified at 1440×900 & 390×844):
  - Sticky container (`position: sticky`) in `#about` advances surrounding floating media along curved paths, scaling from `0.70–0.99` and fading from `opacity: 0` to `1` as scroll progresses (`frac 0.0 -> 0.25 -> 0.5 -> 0.75 -> 0.95`).
  - **Pointer movement confirmed**: with scroll stationary at 50% of `#about`, moving the pointer `(100,100) -> (1300,800) -> (720,450)` shifted **11 distinct layers** with different depth amplitudes (~3–19px deltas), creating real parallax depth.
  - **Weaknesses NOT to copy**: at `25%` scroll, statement text collides behind the center mark and cards; at `390×844` mobile, cards overlap the center mark and clip off-screen with a broken image; white `#f9f9f9` aesthetic and asterisk branding are unrelated to StudyPilot's dark workspace.
- **Concrete qualities to adapt**: cohesive spatial stage around a central anchor, distinct depth/rotation parallax rates across objects, restrained scroll-linked entrance progression.

### 2. Live reference: https://www.campuscode.co.in/
- **Sections inspected**: `#hero`, `#about` ("WHERE STUDENTS BUILD."), `#watch`, `#how-it-works`, `#builders`, `#tracks`, `#hackathons`, `#mission`, `#final-cta`, `#footer`.
- **Fonts requested/loaded**: stylesheet requests `Archivo`, `DM Mono`, `Inter`, `Space Mono`; DOM loads `Inter` (400–900) and `DM Mono` (400/500).
- **Observed motion triggers & behavior**: scroll-triggered section heading reveals (`opacity: 0, translateY(34px) -> opacity: 1, translateY(0)`), crisp hairline section breaks, numbered editorial sequence (`01`..`04`).
- **Weaknesses NOT to copy**: neon green/purple diagonal ticker ribbons clash with a calm study companion; initial mobile paint appeared blank while reveal/hydration ran — hero content must be legible immediately on first paint.
- **Concrete qualities to adapt**: mono uppercase section indices (`01 / ...`), tight geometric display typography, crisp numbered workflow steps, hairline structural rhythm, and intentional contrast between dark surface bands.

### 3. Local repo reference: `C:/Projects/MissingAPI` (`PrathamKapoor/Missing-API`)
- Note: GitHub repo is not publicly indexed; audited directly from the local checkout (`web/src/theme/tokens.css`, `web/src/landing/`, `docs/assets/hero.webp`, submission screenshots).
- **Fonts loaded** (all SIL OFL 1.1, local `@fontsource`): `Archivo` (500/600/700) for display headings, `Inter Variable` for UI/body, `Geist Mono Variable` and `JetBrains Mono Variable` for metadata/code.
- **Qualities making it feel polished**: deep obsidian `#07080a`/`#000` canvas with subtle SVG fractal noise grain instead of loud glow blobs; floating glass header that condenses cleanly on scroll (`nav-morph.css`); crisp `1px` low-alpha borders (`rgba(255,255,255,0.06–0.12)`) with subtle inset top highlights; tactile button depth; disciplined spacing and typography hierarchy; React Bits used sparingly (`AnimatedContent`, `Grainient`, `Threads`, MIT + Commons Clause v1.0).

### Current StudyPilot landing issues
1. **Visual disconnect**: `webchat/index.html` loads the old white Arial/Helvetica Causal-clone (`public-landing.css`), while `/start.html`, `/study.html`, and `/course.html` use the approved jet-black (`#000`/`#0a0a0b`), rich-orange (`#ff6b00`), Geist + Geist Mono design system.
2. **Generic aesthetics**: relies on Arial/Helvetica, an orange radial glow behind the video, pastel rounded feature cards, and a purple teacher band instead of tactile dark surfaces and sharp editorial hierarchy.
3. **Hero & Pip**: Pip shrinks on scroll inside a plain empty hero with no product context around him. He deserves a dedicated, interactive spatial centerpiece surrounded by authentic StudyPilot artifacts.
4. **Placeholder iconography**: landing header/footer uses a flat `P` bookmark square instead of the approved `webchat/assets/studypilot.svg` brand mark (while keeping the animated flat orange `pip-icon.png` browser tab favicon untouched!).

### Proposed typography, scene and responsive behavior
- **Typography** (all local, offline-ready for Electron, SIL OFL 1.1):
  - Display (`--font-display`): **Archivo** (`500`, `600`, `700`) — geometric grotesque with editorial presence and tight tracking (`-0.035em` to `-0.045em`).
  - Body / UI (`--font-sans`): **Geist Variable** — matches the approved workspace seamlessly.
  - Mono / metadata (`--font-mono`): **Geist Mono Variable** — section indices, durations, course codes, quiz states, keyboard hints.
  - License files bundled alongside assets (`archivo-license.txt`, `geist-license.txt`, `react-bits-license.md`).
- **Palette & depth**: Approved jet-black `#050506` / `#0a0a0b`, elevated surfaces `#111113` / `#161619`, crisp hairline borders `rgba(255,255,255,0.08–0.14)` with subtle inset top highlights, rich orange `#ff6b00` used with restraint for primary actions and active states, plus subtle SVG noise grain overlay and delicate studio radial vignette (no flashy orange blobs).
- **Central Pip interactive scene**: Dedicated `#pip-universe` section with the existing animated 3D Pip (`webchat/src/pip.js`) anchored dead-center, surrounded by 6 authentic, interactive StudyPilot artifacts matching real app features:
  1. **Syllabus excerpt** (`Data structures & algorithms · AVL trees` with module checklist)
  2. **Today's study session** (60 min budget split matching `makeSchedule()` in `curriculum.js`)
  3. **Interactive Knowledge Check** (clickable AVL rotation quiz with real inline feedback — selecting updates Pip's emotion!)
  4. **Lecture notes excerpt** (local PDF preview with `Review & send` privacy gate — never uploads automatically)
  5. **Course progress** (`1 of 3 complete`, active study time, quiz accuracy)
  6. **Ask Pip conversation** (short grounded question/answer with linked reference label)
  - Spatial choreography: IntersectionObserver reveal on scroll-in, smooth scroll-linked orbit offset + distinct pointer-parallax depth factors and gentle tilt per artifact (desktop), Pip looks toward the hovered/focused artifact or cursor and reacts via `data-pip` modes (`idle`, `reading`, `thinking`, `happy`, `concerned`, `listening`), hover/focus lift & hairline highlight, `pause` when off-screen, instant static settled layout under `prefers-reduced-motion`, useful static SVG/CSS Pip fallback if WebGL fails.
  - Deliberate mobile composition (`<= 900px`): Pip sits prominently at the top of the stage with a clean 2-column (tablet) / 1-column horizontal-snap or stacked interactive artifact grid below — zero clipping, zero overlap, full legibility.
- **React Bits usage**: Keep bundle lean & honor MIT + Commons Clause v1.0 (`react-bits-license.md`). Adapt the restrained spotlight hairline border pattern from the existing `webchat/src/react-bits/SpotlightCard.jsx` (CSS-only pointer highlight inside our own lightweight vanilla/ES module hook so we don't mount unnecessary React roots or heavy WebGL background shaders!).
- **Narrative & entry flow**: Glass morphing header -> compelling above-the-fold hero (`Make progress, not just notes.` — preserves existing brand tagline & smoke-test clarity with crisp Archivo typography, immediate first paint, primary `Start studying` CTA + `Watch the demo`, subtle live status cue) -> Central interactive Pip ecosystem -> Real product demo (`studypilot-demo.mp4` framed like the real desktop app window) -> Student & teacher workflows (numbered editorial `01`–`03` + subject library + real Teacher Studio course editor preview) -> Privacy & FAQ accordions -> Clean closing CTA (`Try Now` -> existing `/start.html` / restore logic / Electron `student.html`).

## Current state

The public StudyPilot landing page (`webchat/index.html` + `webchat/public-landing.css` + `webchat/src/landing.jsx`) has been refined to match the approved **jet-black & rich-orange** application design system, replacing the earlier white Causal-inspired clone from `711fbc7`.

- **Typography** (local, SIL OFL 1.1, offline-safe for Electron): **Archivo** (`500`/`600`/`700` display headlines), **Geist Variable** (body & UI), and **Geist Mono Variable** (section indices, metadata, durations, course codes). Licenses bundled in `assets/fonts/archivo-license.txt`, `assets/geist-license.txt`, and `assets/react-bits-license.md`.
- **Navigation & depth**: Morphing glass pill header with the approved `webchat/assets/studypilot.svg` mark, subtle SVG fractal noise overlay, faint masked architectural grid, and CSS-only pointer-spotlight hairline borders adapted from `webchat/src/react-bits/SpotlightCard.jsx` (MIT + Commons Clause v1.0).
- **Central interactive Pip stage (`#pip-universe`)**: Uses the existing animated 3D Pip (`webchat/src/pip.js`) centered inside a zero-overlap 3-column spatial grid (desktop) that deliberately stacks into 2-column tablet (`<= 1120px`) and 1-column mobile (`<= 640px`) layouts. Surrounded by 6 authentic interactive artifacts (Syllabus excerpt, live `makeSchedule()` Study Plan budget switcher, Course Progress, interactive Knowledge Check quiz that triggers Pip `happy`/`concerned` reactions, Local PDF excerpt with Review & Send gate, and Ask Pip grounded Q&A). Includes smooth pointer-parallax depth, scroll-rate shifts, hover/focus gaze steering (`data-pip-look-x`/`y`), Hat/Glasses & expression preview chips, off-screen `IntersectionObserver` pausing, `prefers-reduced-motion` static mode, and a crisp inline SVG Pip fallback when WebGL is unavailable.
- **Preserved product flow & favicon**: `data-try` links keep the exact resume logic (`/study.html` / `/course.html` / `/start.html` on web; `/desktop/student.html` on Electron). The animated flat orange `webchat/assets/pip-icon.png` browser tab favicon (`webchat/src/favicon.js`) remains untouched on web. The real workspace recording (`webchat/assets/studypilot-demo.mp4`) is framed inside a dark obsidian window chrome matching the app. All Student & Teacher workflows clearly distinguish **Available today** vs **Planned** capabilities.
- **Hero 3D Pip & browser-default theme toggle**: The animated 3D Pip (`mountPip()` in `webchat/src/pip.js`) now also appears right above `Make progress, not just notes.` in the hero (`#hero-pip-scene`, tracking pointer movement across `.hero`, syncing Hat/Glasses with `#pip-universe`). A compact React Bits `<SquishSwitch />` (`webchat/src/react-bits/SquishSwitch.jsx`, `motion` dependency) sits beside `Try Now` in the header to toggle dark/light mode (`data-theme` on `<html>`), defaulting strictly to the visitor's browser `prefers-color-scheme` and persisting explicit overrides in `localStorage['studypilot-theme']`. `dist/landing.css` is linked in `webchat/index.html` and served by both web and Electron (`desktop/main.cjs`).
- **Redesigned sign-in & sign-up experience (`webchat/auth.html` + `webchat/auth.css` + `webchat/src/web-auth-ui.js`)**: Split-screen layout matching the StudyPilot brand system (**Archivo** / **Geist** / **Geist Mono**, dark `#050506` & warm-paper light `#f7f6f2`, `#ff6b00` accent, SVG fractal noise grain, masked grid). Sticky left brand stage includes a compact workspace preview card and trust points; right stage presents a focused auth card with authentic 4-color Google OAuth button, inline password visibility toggle (`aria-label="Reveal input"` to keep Playwright's `get_by_label('Password')` unambiguous), quiet neutral status notice vs bordered amber error alert with inline retry, dynamic `Sign in to StudyPilot` / `Create your account` heading & copy, separated two-hour guest trial box, styled account/onboarding panel with avatar initial, and browser-default theme sync sharing `localStorage['studypilot-theme']` with zero flash via CSS `@media (prefers-color-scheme: light)`. Removed legacy `/landing.css` from `auth.html` and added the animated flat orange Pip favicon (`assets/favicon-animation.js`). All auth API calls, IDs, labels, guest-trial expiry rules, and redirect contracts remain unchanged.
- **Electron CSP & offline fonts**: `webchat/build-landing.mjs` copies `geist-mono.woff2`, `archivo-latin-500/600/700-normal.woff2`, and font licenses into `desktop/intro/assets/`; `desktop/main.cjs` registers every font route under `studypilot://app/`.

The original flat orange Pip favicon is `webchat/assets/pip-icon.png`. The existing `webchat/src/favicon.js` makes its eyes move left and right when the browser tab is inactive and restores the original favicon on return. The animation is loaded on the landing, entry, auth, course and study pages. The user explicitly requested retaining this favicon.

The desktop app retains the existing triangle icon in `desktop/studypilot.png` (restored in commit `84c0e9e`). A separate prior experimental Pip-icon build exists locally and is superseded by this decision.

## Entry and integration

`webchat/index.html` is built for both web root and `/about.html`. Landing entry links use `data-try` and route fresh visitors to `/start.html`. Existing saved browser chats or course progress can resume through the existing logic in `webchat/src/landing.jsx`. The native build maps entry links to the existing student profile screen. `webchat/build-landing.mjs` builds the shared native intro and browser landing. `desktop/main.cjs` registers native intro assets.

The demo at `webchat/assets/studypilot-demo.mp4` is a real recording of the current hosted workspace. Keep the current app navigation, local profiles, course/session data, consent, IPC isolation and backend contracts intact.

`C:/Projects/studypilot/StudyPilot-git` (`desktop/student-course-player`) now includes the merged `main` landing page (`f4243ae`: hero 3D Pip + `<SquishSwitch />` browser-default theme toggle) alongside the redesigned auth screen and backend/guest-trial work.

## Verification and evidence

- `npm run build --prefix webchat` and `npm run build:renderer` succeeded with all local fonts, `auth.html`/`auth.css`, and licenses bundled.
- `npm test --prefix webchat` passed **42/42** tests; root `npm test` passed **28/28** tests.
- `python webchat/test/landing_smoke.py` passed at **390×844** and **1440×900** (including Pip render, pointer parallax, live `20m` budget split, interactive quiz → Pip `happy`, demo playback, Sign in/Try Now navigation, `Continue to Workspace` → `Sign in to StudyPilot` / `Continue with Google`, back/forward history, and saved Python course resume).
- `python webchat/test/guest_smoke.py` passed (guest entry, reload, cross-tab 2-hour expiry, email sign-in upgrade, and local data retention).
- Playwright auth checks verified dark & light `prefers-color-scheme` defaults, theme persistence, `brand-foot` fitting inside `1440×900`, `Create your account` toggle, password reveal toggle, error/retry alert state, onboarding panel, and `390×844` mobile layout with zero horizontal overflow and zero page errors.

### Changed files (latest pass)
- `webchat/auth.html`
- `webchat/auth.css`
- `webchat/src/web-auth-ui.js`
- `UI_HANDOFF.md`
- Merged from `origin/main` (`80dacf2`): `webchat/index.html`, `webchat/public-landing.css`, `webchat/src/landing.jsx`, `webchat/src/pip.js`, `webchat/src/react-bits/SquishSwitch.{jsx,css}`, `webchat/build-landing.mjs`, `webchat/assets/fonts/*`, `webchat/test/landing_smoke.py`, `desktop/main.cjs`, `webchat/package.json`, `webchat/package-lock.json`

Useful commands from the repository root:

- `npm run build:renderer`
- `npm test`
- `python desktop/smoke_landing.py`
- `npm run build --prefix webchat`
- `npm test --prefix webchat`
- `python webchat/test/landing_smoke.py`
- `python webchat/test/guest_smoke.py`

## Semester preview follow-up

Keep the existing landing and React Bits components. The constrained-width header owns Pip up to 1100 px. Use Expand Pip to open the companion and Back to lesson to leave mobile chat. Keep retention and export beside the course title. The two-step review uses Review message then Send. The course opens in a new tab after source selection. Retest both themes and narrow navigation whenever editing shared headers. See docs/SEMESTER-REPAIR.md for evidence and outstanding scope.

## Round 2 verification · 27 December 2026

Keep the existing React Bits stepper, theme and Pip. Timetable editing adds date, start, end, task name, duration and deadline fields. Check the automatic task and imported busy times before committing. Keyboard users can add a task with Enter. Test simultaneous tabs, restored confirmation badges and the blocked-popup path with the deployed CSP. Local Chrome checks covered 320 through 1920 CSS pixels. Manual assistive-technology testing and exact Preview OAuth remain open.

## Calendar and study sessions · 27 December 2026

At 360 × 720 in dark Chrome the first focus outline touched its label. Increased label spacing and inspected again with a populated task. The editor fits 360 CSS pixels and the focus outline clears the label. Add task focuses the title and removing the final row returns focus to Add task. Keep the 44 pixel controls and reduced motion setting. No new decorative effects were needed. Native revision shows course, lesson and reason. Focus suggests an editable duration and displays the local learning goal.

The hosted session retry stays on the current page while account content remains hidden. The weekly native planner now exposes Earliest start and Finish by. Test time inputs with both keyboard and pointer.

## Memory Center

In Account, expandable permissions expose provenance and recipient choices without crowding the initial profile form. The learner confirms changes using the existing sync approval. The planner offers an on-device related-memory lookup with a status announcement and clears displayed results when the account snapshot changes.
