# StudyPilot desktop student preview

## Run on Windows

Use Node 24 and Python 3.13. Install pypdf for PDF attachments and Playwright for native tests. Run from the repository root.

```powershell
python -m pip install pypdf==6.21.4 playwright==1.62.0
npm ci
npm run build:renderer
npm start
```

Create a local profile. Try **AVL trees** or **Introductory thermodynamics** in Planner, preview the timetable, and approve the course. For another topic, paste a syllabus with headings or choose a local file, then review and edit the lesson drafts. In the workspace, complete a lesson, check an answer, and ask Pip for an example. Lock the profile or exit and reopen. Unlock to resume.

The original desktop workbench remains available via `npm start -- --legacy-workspace` after closing the student window. Its developer-oriented tools and old history have a separate entry route and are outside the student profile.

## References inspected on December 25, 2026

| Reference and scope | Observable pattern | StudyPilot application |
|---|---|---|
| [Coursera Algorithms Part I](https://www.coursera.org/learn/algorithms-part1), public course overview | A named sequence, time commitment and assessed work are exposed before enrollment. | The draft exposes the outline, objectives, minutes and checkpoints before approval. |
| [Coursera Data Structures](https://www.coursera.org/learn/data-structures/), public overview | Outcomes, course level and modules are separately described. | Module names, learning objectives and prerequisite indicators have different roles. |
| [Coursera Coach](https://www.coursera.org/explore/coach/), public product explanation | Explaining, summarizing and practicing are offered in the learning context. | Pip sits beside the active article with optional lesson context and study prompts. |
| [ChatGPT public entry](https://chatgpt.com/) and [history documentation](https://help.openai.com/en/articles/10056348-finding-your-chats-projects-and-files-in-chatgpt) | The composer is immediate, and history has a separate search surface. | A fixed composer and independent transcript stay in the assistant pane. Chats has search, archive and export. |
| [ChatGPT Projects documentation](https://help.openai.com/en/articles/10169521-projects-in-chatgpt) | Durable work groups conversations with files and context. | An approved course owns the outline, materials and course conversations. Standalone chat is separate. |
| [MIT OpenCourseWare lecture notes](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/pages/lecture-notes/), public index | AVL has a dedicated lecture and paired recitation material. | The original AVL lesson presents the invariant, a worked repair and a reasoned self-check with references. |
| [NPTEL / IIT Delhi Data Structures and Algorithms](https://nptel.ac.in/courses/106102064), public course page | A syllabus, timed lecture sequence and two dedicated AVL lessons are visible. | An optional lecture reference is available in the AVL reader. No video is embedded. The requested www hostname was inaccessible in the research tool and the canonical non-www page worked. |
| [OpenStax University Physics Vol. 2](https://openstax.org/books/university-physics-volume-2/pages/3-introduction), public text | Systems and boundaries precede energy accounting and process analysis. | The introductory thermodynamics sequence uses distinct sourced lessons and original examples. |
| [JCodesMore reference workflow](https://github.com/JCodesMore/ai-website-cloner-template), public repository | Inspect reference structures and compare them with output. | Observations above informed the interaction map. Native screenshots show the before and after from running Electron. |

Authenticated Coursera and ChatGPT study interfaces were outside this inspection. The interface uses StudyPilot's own components, light paper and forest colors, Georgia heading typography, restrained orange states and the existing 3D Pip.

## Native layout and evidence

At normal desktop widths the content columns use 14%, 56% and 30% after two 6px gutters. The header is 60px. The index, article and transcript scroll independently. The composer, reading actions and header stay in place. At 1120px the assistant becomes a drawer. At 850px the index becomes a drawer too. Pip occupies a reserved gutter in the reader, with a clamped position based on visible paragraphs.

The sibling `Desktop-redesign-evidence` folder contains native screenshots produced by the smoke. Compare `baseline-1440.png` with `03-course-1440.png`. The latter replaces the developer task, model and inspector layout with module navigation, a lesson, and Pip. `05-checkpoint.png` shows answer feedback, `06-dark-pip.png` shows retained appearance and accessories, and `07-restored.png` shows the lesson, scroll position and thread after process restart. `08-online-follow-up.png` records a synthetic hosted multi-turn exchange.

## Acceptance evidence and release gates

| Gate | Evidence and limitations |
|---|---|
| Native layout | Windows Electron development executable exercised at 1366×768, 1440×900, 1920×1080, and 800×675. Checked panel proportions, containment, resize handle keyboard control, drawers, focus, theme and composer placement. Screenshots were inspected. Full assistive-technology testing and review by ordinary students remain open. |
| Profiles and persistence | Passphrase-gated local profiles use scoped encrypted files, a recovery copy and explicit lock. The Electron smoke restores two courses, two chats, an answer, a note and lesson position. The controller test verifies material selection, restart, deletion and protection of the original file. OS-initiated hostile process isolation, cloud identity and multi-device sync are outside this preview. |
| Course authoring | Three test courses cover authored AVL and thermodynamics lessons and a learner-supplied ocean currents syllabus. Drafts are editable and require approval. Verified capped time blocks, checkpoints and prerequisites. Topics outside authored courses use local syllabus content or a manual draft. Automatic arbitrary-topic model authoring and its educational evaluation remain open. |
| Sources and accuracy | MIT OCW, NPTEL and OpenStax links were inspected. StudyPilot's original examples include LL/LR repair, first-law signs and constant-volume work. Curated lookup runs locally. Optional discovery sends only an approved query through configured Brave search and labels results unverified. It was tested using a simulated search response. The app does not download the discovered pages. |
| Conversations | Lesson help works offline. A synthetic public exchange streamed from the existing temporary Fly demo with explicit review and a follow-up. Unit tests cover quota, cancellation, connection loss, credential detection and truncated streams. The ocean-current trial produced an unreliable/unfinished list and an incomplete follow-up. Hosted advice remains unverified study guidance. |
| Pip | Reuses the original mesh, pointer-local gaze, reader anchors, motion preference, accessories, hide and pin. The native smoke checks collision bounds, narrow window and rendered accessory changes. Motion pauses offscreen and loss of WebGL shows a fallback. |
| Security | Renderer sandbox and isolation stay enabled. Student preload has a separate IPC surface. Tests cover locked and cross-profile access, encrypted recovery, bounded outbound text, explicit public-only consent, file traversal and filesystem links. Model and source text are rendered through text nodes; the assistant supports basic emphasis, lists and code. External source discovery delegates opening to the browser. No new caller-selected server fetch path was introduced. Independent security assessment, cloud authentication and distributed quota controls remain release gates. |
| Package | The Windows packager allowlist includes the student files. This is a source preview verified with the development executable. Signed packaging, packaged native acceptance and public deployment remain open. |

The Fly demo is restricted and temporary, with a configured end on December 31, 2026. Setup for a durable hosted route requires approved identity, quota and data handling. NVIDIA's developer endpoints do not establish production entitlement. The existing public catalog planner remains on its separate web route. [NVIDIA NIM FAQ](https://docs.api.nvidia.com/nim/docs/product) · [OpenRouter routing documentation](https://openrouter.ai/docs/guides/routing/provider-selection)

## Verification commands

- `npm run build:renderer` built both bundles. `npm start` opened the new native window.
- `npm test` passed 20 tests. `python -m unittest -q` passed 64 tests.
- `python desktop/smoke_student.py` passed the final Windows source checks. Set `PILOT_STUDENT_SCREENSHOTS` to an existing local directory to record screenshots.
- `PILOT_LIVE_STUDENT=1` enabled the optional synthetic hosted conversation in a separate smoke run. The default smoke makes no model requests.
- `python desktop/smoke_native.py` passed against the legacy window with `STUDYPILOT_PYTHON` pointing to the isolated Python environment. A concurrent run with the default interpreter failed while waiting for the DOCX preview. The isolated rerun passed the DOCX assertion.
- Checked the Windows packager's file allowlist against the built student renderer and native modules. No installer was created.
