# StudyPilot

StudyPilot is a local-first learning workspace for web and Windows. It helps learners turn a question or syllabus into a course, study from local material, and practise with checkpoints. Pip is the animated study companion.

[Try StudyPilot](https://ask-pip.vercel.app/) · [Windows releases](https://github.com/PrathamKapoor/StudyPilot/releases) · [PS08 capabilities and evidence](docs/PS08-COMPLIANCE.md)

![StudyPilot browser workspace showing a draft course](docs/preview/handoff-1440.jpg)

## Learner memory and PS08

- **Review before saving.** In a signed-in browser workspace, Pip can propose individual study preferences, prior knowledge and difficulties from a short learner statement. Review each fact and select the ones to save. The memory operation sends the selected structured facts. Hosted chat is a separate action with its own outbound review.
- **Use approved context.** The planner can suggest a daily study budget and guided practice from relevant, approved memories. The learner can request related memories explicitly. Roles such as Course Planner and Pip Tutor determine which tasks can use a record. The optional semantic worker runs on-device when the pinned assets are installed and falls back to lexical retrieval when unavailable.
- **Correct, withdraw or forget.** A learner can replace outdated information, remove a task's permission, or forget an individual memory. Corrections preserve existing role restrictions. Account synchronization depends on a configured Neon service and rejects stale revisions. Local study remains available when synchronization is unavailable.
- **Study locally.** Courses, notes, recall practice and checkpoint feedback are available without hosted inference. Windows stores local profiles encrypted using the learner's passphrase. Browser autosave is optional. The desktop encrypted profile and optional browser account sync are separate.

![StudyPilot Memory Center showing memory-review controls](docs/preview/memory-1440.jpg)

## Architecture

| Layer | Responsibility |
| --- | --- |
| Browser | Local planning, course reader, evidence review, approved-context ranking, and optional on-device semantic worker |
| Windows desktop | Electron course and chat workspace, encrypted profiles, and a bundled local Python service for document study |
| Optional hosted services | Neon Auth and Google OAuth, Neon learner sync, and a quota-limited inference gateway with server-side provider configuration |

The public source implements the workflows described here. Internal Edition 3 experiments and private evaluation assets are outside this distribution. Hosted configuration and credentials are operated separately.

## Run locally

Use Node.js 24 and Python 3.13 x64. From a clean checkout:

```powershell
npm ci
npm ci --prefix webchat
npm --prefix webchat run build
python -m http.server 8080 --bind 127.0.0.1 --directory webchat/public
```

Open http://127.0.0.1:8080/study.html for offline browser study. To run the desktop development build, install `pypdf==6.21.4`, run `npm run build:renderer`, then `npm start`. See [the Windows release instructions](docs/RELEASE-1.2.2.md) and [hosted configuration](webchat/README.md).

Run `npm test`, `npm --prefix webchat test`, and `python -m unittest -q`. Browser acceptance tests use synthetic fixtures where indicated. Hosted deployment requires authorized service settings. See [the environment variable reference](webchat/.env.example).

## Limitations and AI development disclosure

Retrieval and personalization operate within the documented scopes. The public evidence does not establish independent cross-agent identity grants, long-term learning outcomes, or measured token savings. Real account persistence requires a configured authenticated store. User review governs what is sent online. Preview services can differ from production.

OpenAI ChatGPT and Codex assisted with development, documentation, tests, and release preparation. The narrated demo uses generated speech and original instrumental music. The app's optional hosted inference is a separate user-facing feature. Human maintainers control publication and external service configuration.
