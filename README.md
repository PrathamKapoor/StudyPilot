<p align="center">
  <a href="https://ask-pip.vercel.app/"><img src="docs/media/studypilot.svg" width="100%" alt="StudyPilot and Pip, the orange bookmark"></a>
</p>

<h1 align="center">What should I study next?</h1>

<p align="center">
  <strong>StudyPilot turns a syllabus into a plan that changes as you learn.</strong><br>
  Study with Pip, your AI tutor. Check your understanding and fit the next review around your classes.
</p>

<p align="center">
  <a href="https://ask-pip.vercel.app/auth.html"><strong>Try StudyPilot</strong></a> &nbsp; · &nbsp;
  <a href="https://ask-pip.vercel.app/assets/studypilot-demo.mp4"><strong>Watch the 25-second tour</strong></a> &nbsp; · &nbsp;
  <a href="https://github.com/PrathamKapoor/StudyPilot/releases/latest"><strong>Download for Windows</strong></a>
</p>

<p align="center">
  <a href="https://github.com/PrathamKapoor/StudyPilot/actions/workflows/web.yml"><img alt="Web verification" src="https://github.com/PrathamKapoor/StudyPilot/actions/workflows/web.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/PrathamKapoor/StudyPilot/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/PrathamKapoor/StudyPilot?label=Windows%20x64&amp;color=ff7300"></a>
</p>

[![StudyPilot showing a Python lesson, the course outline, a worked example and Pip beside the reading](webchat/assets/demo-poster.jpg)](https://ask-pip.vercel.app/assets/studypilot-demo.mp4)

<p align="center">
  <a href="#try-a-lesson">Try a lesson</a> ·
  <a href="#product-tour">Screenshots</a> ·
  <a href="#learner-memory">Learner memory</a> ·
  <a href="#privacy-and-access">Privacy</a> ·
  <a href="#run-locally">Quickstart</a> ·
  <a href="#built-with">Tech stack</a>
</p>

## The exam moved. What changes tonight?

Your exam is a week earlier than expected. You have 30 minutes after class, two subjects to revise, and one question you keep getting wrong.

Check the new date against the exam notice and try a checkpoint. If you miss it, StudyPilot can suggest a 15-minute review while keeping your fixed classes in place. **You decide whether to apply it, decline it, or undo it later.**

| When you need to… | What you can do in StudyPilot |
| --- | --- |
| Make sense of a semester | Bring in a timetable, check the imported classes, and keep course policies and textbook references with the right subject. |
| Start a course | Give Pip a topic or syllabus, set a daily time budget, and edit the outline before approving it. |
| Get unstuck | Ask for a worked example beside the lesson or find a passage in your own PDF, document, or notes. |
| Check what stuck | Try a question, read the feedback, and retry. Reading a lesson and passing a checkpoint are separate milestones. |
| Revise between classes | Start a one-off focus session or review a proposed change to your weekly schedule. |

**Meet Pip.** The little orange bookmark beside your lesson is your study companion. Ask for a simpler example, search your notes, or dress Pip up with a hat and glasses.

## Try a lesson

1. [Open the web workspace](https://ask-pip.vercel.app/auth.html) and choose **Continue as guest** for a two-hour preview.
2. Select **Plan a course**, enter **Python programming**, choose **Starting out**, and set **30 minutes** per day.
3. Select **Review course draft**, make any edits, then **Approve course**.
4. Open **Values and variables** and select **Check understanding**. What does Python return for `"2" + "3"`?

<details>
<summary><strong>Check your prediction</strong></summary>

Python returns the string `"23"`. The quotes make both values strings, so `+` joins them. Remove the quotes and `2 + 3` gives the number `5`. Try explaining the difference before moving on to **Branching and loops**.

</details>

## Product tour

These screens follow one course through the [recorded web walkthrough](webchat/assets/studypilot-demo.mp4). Select a screenshot to see it at full size.

| **01 · Choose a topic** | **02 · Set a pace** |
| :--- | :--- |
| [![Ask Pip home with Plan a course and Explore an idea](docs/media/start.jpg)](docs/media/start.jpg) | [![Python planning preferences with 30 minutes per day](docs/media/plan.jpg)](docs/media/plan.jpg) |
| **03 · Edit the curriculum** | **04 · See the week ahead** |
| [![Editable Python course draft with modules and lesson titles](docs/media/draft.jpg)](docs/media/draft.jpg) | [![Personal study plan with daily topics and estimated times](docs/media/week.jpg)](docs/media/week.jpg) |
| **05 · Get feedback on an answer** | **06 · Pick up the next lesson** |
| [![Checkpoint explaining why adding strings joins them](docs/media/quiz.jpg)](docs/media/quiz.jpg) | [![Branching and loops with a worked example and lesson chat](docs/media/next.jpg)](docs/media/next.jpg) |

## Learner memory

> “I can insert a node into an AVL tree, but I lose track of the rotations after deletion.”

That one sentence is more useful for planning tomorrow’s practice than an entire chat transcript. In **Account → Learning profile and memory**, you can save the difficulty, choose whether the planner may use it, and set your usual study time. The planner can then suggest extra practice when you study data structures.

Open **Memory Center** to correct a detail, withdraw access, or remove it when it no longer applies.

That is the idea behind StudyPilot’s work on **LearningPanda PS08**. Learners should be able to carry useful context between sessions and decide when it stops being relevant.

## Privacy and access

| Where you study | What to expect |
| --- | --- |
| **On your device** | Imported course files stay local. You can search your materials and practise recall without a hosted AI request. The Windows app keeps saved work in an encrypted local profile. |
| **Online with Pip** | Review the question and selected context before sending. Hosted answers depend on sign-in, availability, and shared usage limits. Check important answers against the original source. |
| **Optional account sync** | Choose which profile details and learning memories to sync on the web. Account sync does not back up your entire course library or desktop profile. |

> **Windows x64** · Download the portable ZIP from [GitHub Releases](https://github.com/PrathamKapoor/StudyPilot/releases/latest), verify its checksum, extract it, and open `StudyPilot.exe`. The published v1.2.0 build is unsigned and supports offline study. Online AI in that build requires developer configuration. For hosted help, use the [web app](https://ask-pip.vercel.app/).

## Run locally

Use Node.js 24, npm, and Python 3. From a fresh checkout, build the web client and serve it on your machine.

```sh
git clone https://github.com/PrathamKapoor/StudyPilot.git
cd StudyPilot/webchat
npm ci
npm run build
python -m http.server 8080 --bind 127.0.0.1 --directory public
```

Open [localhost:8080](http://127.0.0.1:8080/). This starts a static preview. Hosted sign-in, account sync, and online tutoring need the server endpoints.

<details>
<summary><strong>Windows development and verification</strong></summary>

Follow the [Windows prerequisites](docs/DESKTOP-STUDENT-PREVIEW.md#run-on-windows) for Python and PDF support. From the repository root, run the following commands.

```sh
npm ci
npm run build:renderer
npm start
```

After closing the app, run the checks from the repository root with the dependencies installed for both clients.

```sh
npm test
python -m unittest -q
cd webchat
npm run check:workspace
npm test
```

</details>

## Built with

| Area | Technologies |
| --- | --- |
| Web and desktop interfaces | TypeScript, JavaScript, HTML, CSS |
| Desktop runtime and local tools | Node.js, Python, Windows x64 |
| Web hosting and online tutoring | Vercel, Cloudflare Workers AI |
| Accounts and optional sync | Neon Auth, PostgreSQL |
| Builds and verification | GitHub Actions |

**Development tools** · Kilo Code, OpenAI Codex, and Google Antigravity assisted with implementation, debugging, and tests. Visual Studio Code and Chrome extensions supported editing and browser checks.

## Project links

[Web guide](webchat/README.md) · [Semester workspace](docs/SEMESTER-WORKSPACE.md) · [Windows guide](docs/DESKTOP-STUDENT-PREVIEW.md) · [Release history](https://github.com/PrathamKapoor/StudyPilot/releases)

[Report an issue](https://github.com/PrathamKapoor/StudyPilot/issues) with the screen, steps to reproduce, and what you expected. Use sample material and leave personal notes, account details, and credentials out of public reports.

---

Built by [Pratham Kapoor](https://github.com/PrathamKapoor) for the LearningPanda National AI Agents Hackathon. StudyPilot grew out of [Carryleaf](https://github.com/PrathamKapoor/Carryleaf), which remains a separate project.
