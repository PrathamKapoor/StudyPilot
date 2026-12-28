# StudyPilot

StudyPilot is a local-first student learning companion developed by Pratham Kapoor. Pip, an original animated 3D bookmark, accompanies the student through reading, source-grounded questions and active recall.

**Live:** https://ask-pip.vercel.app
**Desktop:** Windows portable builds are published as GitHub releases when the native verification workflow passes. Windows v1.2.0 supports offline study. Its online AI requires developer configuration. Use the [web workspace](https://ask-pip.vercel.app/study.html) for online study.

## What you can do

- Import local notes, PDF, DOCX and public syllabus URLs, then search and link relevant excerpts.
- Study in a focused browser workspace with an animated, customizable Pip.
- Practice recall without model inference; mark difficult passages for another attempt.
- Use source suggestions from a locally trained passage ranker, with explicit review before remote inference.
- Build and approve a course in the native desktop app, study its lessons with Pip, and resume through an encrypted local profile.
- Choose a local-first workflow that does not upload raw course files, uses lossless extract compression, and erases volatile web sessions after inactivity.

StudyPilot evolved from the LearningPanda PS08 prototype. The original [Carryleaf](https://github.com/PrathamKapoor/Carryleaf) project remains separate and unchanged. This repository preserves shared learning engine modules because the desktop application depends on them. It does not contain student materials or private model credentials.

## Run

Web client: `cd webchat && npm ci && npm run build && npm test`. Deploy this directory to Vercel with build output `public` and the included functions. See [web documentation](webchat/README.md).

Desktop: Node.js 24 and Python, install `pypdf==6.21.4`, then `npm ci && npm run build:renderer && npm start`. See the [desktop student preview and acceptance evidence](docs/DESKTOP-STUDENT-PREVIEW.md) or the [original v1.0.0 release instructions](docs/RELEASE-1.0.0.md).

## Quality and privacy

[Model evaluation](docs/MODEL-EVALUATION.md) documents live synthetic model tests and their failures. [Retrieval research](webchat/research/README.md) documents trained ranker metrics, limitations and reproduction. The hosted GGUF weights are unchanged; training only the small ranker avoids exposing student data and requiring paid accelerators.

The public shared inference demo is temporary and quota limited. A dedicated Fly worker requires a scoped token. No paid subscriptions are required by the local functionality. Vercel Hobby is for personal/noncommercial use; Fly credits are finite. Production commercial deployment requires separate review of hosting terms and funding. No independent security audit or uptime guarantee is claimed.

Run the Python and Node regression suites with `python -m unittest -q` and `npm test`; browser tests are in `smoke*.py` and `webchat/test/smoke.py`. See [inference worker deployment and access](hosted/sprite-worker/README.md).
