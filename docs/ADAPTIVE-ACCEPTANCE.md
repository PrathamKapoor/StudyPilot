# Adaptive learning acceptance

The baseline revision is `ad2e4e1ddc03b168957fc9a55b7e2c42e87a8714`. The candidate is the commit containing this report.

## Learning behavior

- An exact, unambiguous syllabus or textbook section can provide a local reading with its original prose, source locator and ungraded self-check. The planner abstains when two sources claim the same section. Optional readings do not count toward graded completion.
- Hosted curriculum validation rejects outline-only lesson bodies. Generated prose still requires review for educational quality. Unsupported offline subjects offer source attachment and, where available, a reviewed hosted generation path.
- Local study chat can surface evidence from the current lesson, including its worked example. The tutor puts a worked example first when the learner approves that specific preference for tutor use. The course switches back to the default order when the preference is revoked or the reviewer loses access.
- Chromium exercised a real AVL course from planning through consent, lesson, a contextual question, incorrect checkpoint, approved timetable revision, second miss, worked-example remediation, correct retry and reload. The same smoke ran six other curated paths and an imported networking reading. The memory smoke used simulated authentication to test approval and cross-tab invalidation in the rendered course.
- A correct retry demonstrates correction on that checkpoint. Transfer to a fresh problem and a subsequent scheduled reassessment still require verification.

## Evaluation

The separate 22-case development holdout was recorded before scoring, with unfamiliar learning requests and negative controls. It was authored within the implementation workstream. Run `python webchat/test/evaluate-adaptive-browser.py` after building with the pinned semantic assets. To repeat the baseline, pass a checkout's `webchat/src` to the same evaluator. The evaluator runs the real local routing and planner modules with the browser WASM worker. Full rendered workflows are tested by the smoke suites.

| Mode | Baseline accuracy | Candidate accuracy | Baseline macro F1 | Candidate macro F1 |
| --- | ---: | ---: | ---: | ---: |
| Lexical | 72.7% | 77.3% | 84.1% | 88.1% |
| Semantic alone | 22.7% | 22.7% | 33.1% | 33.1% |
| Hybrid | 68.2% | 72.7% | 81.9% | 86.0% |

Five candidate responses matched both expected course intent and topic. Tensor products resolved to a curated first lesson. Photosynthesis, database isolation levels, oral history, and budgeting and cash flow remained honest outlines. Indirect curriculum requests and a conversational negative control still misroute. The frozen lexical suite remained at 27% intent accuracy, 96.8% memory retrieval precision and 25.9% recall. These numbers leave the generalization acceptance target open.

## Open release gates

- The development hosted gateway held all 100 rolling-window reservations at the check. Its earliest observed expiry was 2026-12-28 11:28:11 UTC. Live generation, streaming, educational quality review and provider recovery remain open for this revision.
- The documented web sign-in paths are Google and email. GitHub learner authentication, authenticated follow-through on the new deployment, cross-device learning progress and independent agent identities remain open.
- The 22-case evaluator records path and output, with persistence verified separately in rendered smokes. Twenty full unseen-topic journeys, an independently sealed holdout, and longitudinal reassessment across devices remain open.

## Review follow-through

On candidate `a52dc794`, Sol reproduced bullet-only readings and truncated chapters at page breaks. Terra reproduced missing course scope in tutor personalization and a course-help request misrouted to doubt chat. The follow-up adds an imported PDF browser regression, course-specific preference checks, and focused unit tests for both routing and reading.

The next scoped review on `0e7d1d82` found that short, complete sentences and a lengthy second page could still hide valid source material. The reading now keeps complete sentences within its excerpt limit and accepts explanatory paragraphs made up of shorter sentences.
