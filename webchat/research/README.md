# Product design and retrieval refinement

## Reference inspection

- Landing: [Dot by New Computer, Minimal Gallery](https://minimal.gallery/dot-by-new-computer/). Companion-led hierarchy, simple typography, animation and a clear action. The former product's gallery listing is the historical reference, not a source of copied assets or code. The StudyPilot hero is original 3D Pip, styled in dark graphite and orange.
- [JCodesMore/ai-website-cloner-template](https://github.com/JCodesMore/ai-website-cloner-template): used its research-first, separate-route and viewport-validation design workflow; did not replace the existing esbuild stack or reproduce its target website.
- Workspace: [Gemini Notebook](https://notebook.google/) source-first study and questions; [Khan Academy mastery](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery) as a behavioral reference for recall, retry and feedback. StudyPilot uses its own warm paper workspace and separate mobile panes. Self-rated recall is not a mastery assessment.

## Trained model

Run `node research/train-ranker.mjs` from webchat. Training uses 56 labeled pairs constructed from 28 original synthetic question/relevant/irrelevant triplets. A deterministic logistic model learns four lexical overlap features via batch gradient descent. The resulting weights are bundled client-side. The held-out 12 triplets never enter training; result counts appear in `rank-results.json`. These are small, largely lexical synthetic tests, not a representative student corpus or measured learning gains. The model may miss paraphrases, confuse overlapping topics, or rank an inaccurate document highly. The UI calls its suggestions passages, not verified truth. All references remain direct student-source extracts.

Prior live LLM evaluation identified hallucination, instruction-following, JSON and arithmetic/planning failures. The hosted base weights are unchanged. The revised prompt distinguishes supplied material from instructions, requires uncertainty on missing evidence and labels general knowledge. Student data never trains any model. Real weight fine-tuning (e.g. QLoRA) requires a properly licensed, disjoint tutoring dataset, a suitable free GPU allocation, offline evaluation and red-team review; it is not claimed here. No additional compute has been paid for.

## Production boundaries

Architecture and budget: Vercel Hobby for the noncommercial demo, existing capped Fly model host, local browser memory; local recall, ranking and import run independently of hosted inference. Fly's credits are time-limited, and Hobby terms prohibit commercial usage. A real commercial rollout needs consent and infrastructure review, no paid upgrades are authorized by this project.

Source text is untrusted; no generated commands are executed. Preview and consent still apply. No student corpus or secrets are persisted. Existing size/idle budgets remain, and recall state is also removed on expiry. Model text is not evidence of correctness; sources and independent verification are required. No independent security assessment is claimed.
