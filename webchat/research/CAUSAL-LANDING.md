# Landing redesign: reference-first workflow

## Source and local route mapping
- Reference: https://causal.so/ (public landing page, inspected in desktop browser)
- Template and workflow: https://github.com/JCodesMore/ai-website-cloner-template
- Read the repository's README, `.agents/skills/clone-website/SKILL.md`, inspection guide and motion guide via GitHub.
- Target route: `/` — `index.html`, `landing.css`, `src/landing.js` and original media under `assets/`.
- Preserved routes: `/course.html` and `/study.html`. Course query links support subject selection, teacher studio and catalog.
- Existing esbuild application retained rather than replacing the completed learning workspace with Next.js.

## Observed direction
Causal uses compact navigation, a deliberately spacious centered opening, a full-bleed backdrop for the product tour, a minimal editorial statement, feature demonstrations, templates, and FAQ. The product screenshot/video anchors the page. StudyPilot adopts this sequence at the level of information architecture with distinct original typography, colors, geometry, content, illustrations and real product media. Causal’s images, brand mark, source code and audiovisual material are not redistributed. No fictitious testimonials or unsupported metrics.

## Original visual system
- White / neutral paper, near-black text, orange #FF6900 and darker orange for accessible text.
- Cobalt #245CEA, emerald #00895A, purple #7851C9 in feature and course visuals.
- No third-party media or font fetches; all visuals are original HTML/CSS, Pip's existing 3D renderer, or actual StudyPilot screen recordings.
- 36-second silent recording: course navigation, plan adjustment, quiz correction and progress. It is a genuine recording from the local app with an on-screen pointer, not a fabricated UI or externally embedded video. Run `research/record-demo.py` after building; Playwright's FFmpeg dependency is required.
- The poster is a still from the same recorded workspace. Product illustrations are editable markup; subject tiles are temporary graphic placeholders.
- Enlarged Pip favicon from roughly 69% to 97% of the icon width. Active smiling, inactive sideways motion, browser scheduling permitting.
- Video autoplay is muted and viewport-aware; reduced-motion preferences disable autoplay. Manual playback controls, keyboard-accessible navigation, responsive menu and FAQ disclosures remain available.

## Verification
Production build, regression tests and browser workflow acceptance at 390px and 1440px. The reference was inspected for section composition and motion; the implementation is not an exact clone. Mobile layout is independently adapted around the course preview.
