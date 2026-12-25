# StudyPilot Desktop — research review and product requirements

December 25, 2026. The separate desktop branch preserves the existing Carryleaf
main branch, the PS08 portable-learning-memory implementation and all earlier
history. The desktop workbench is a product expansion, rather than a replacement
for its underlying local learning tools.

## Competitive and architecture review

| Reference | Relevant capability | What StudyPilot borrows as a design idea | Gap to address |
|---|---|---|---|
| [OpenCode agents](https://opencode.ai/docs/agents/), [permissions](https://opencode.ai/docs/permissions/), [skills](https://opencode.ai/docs/skills/), [instructions](https://opencode.ai/docs/instructions) | Configurable agents, read/search/edit tools, skill loading, workspace rules and permissions | Course-scoped tools, declarative skills and explicit instruction context | Educational actions require student privacy, source grounding and pedagogical feedback. No code-mode or arbitrary shell is exposed. |
| [Codex sandboxing](https://learn.chatgpt.com/docs/sandboxing), [agent approvals](https://learn.chatgpt.com/docs/agent-approvals-security), [workflow example](https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex) | Local agent workspaces, approval and iterative verification | Local file boundary, explicit write approval, path validation and tool results | Learning state and outcomes must survive changes to tutors while maintaining control over sharing. |
| [Claude Code architecture](https://code.claude.com/docs/en/how-claude-code-works), [extensions](https://code.claude.com/docs/en/features-overview) | Multi-step tools, project instructions, resumable sessions, skills | A local workbench, saved sessions and optional course-level guidance | Educational assistant should encourage recall and explain sources rather than automatically finish assignments. |
| [Obsidian local storage](https://obsidian.md/help/How%20Obsidian%20stores%20data) | Plain local Markdown vault, independently editable files | Native folder picker, student-owned documents and notes, no file upload | Contextual explanations, study timing and evidence-backed tutor handoffs. |
| [LM Studio desktop](https://lmstudio.ai/docs/app/basics/lmstudio-vs-llmster-vs-lms) | Document retrieval, model selection and tool integrations | Model choice and reviewable context | Hosted CPU inference for devices that cannot run weights, with local tools and clear transfer boundaries. |
| [Tauri asset scopes](https://v2.tauri.app/security/asset-protocol/) | Scoped native capabilities | Strict selected-folder boundary and explicit capability schema | A Python sidecar and existing browser console must work on Windows. Tauri remains a smaller future packaging option. |
| [Electron security](https://www.electronjs.org/docs/latest/tutorial/security/), [context isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation/), [dialog](https://www.electronjs.org/docs/latest/api/dialog), [shell](https://www.electronjs.org/docs/latest/api/shell/), [safe storage](https://www.electronjs.org/docs/latest/api/safe-storage/) | Native folder selection, isolated renderer, OS default app and encrypted local secrets | Chosen implementation for the existing JS/Python workbench. Custom scheme, sandbox, no Node in renderer, narrowly scoped preload, local-only storage | Electron has a relatively large distribution; full automation needs a hardened operating-system permission layer. |
| [Three.js rendering](https://threejs.org/docs/pages/WebGLRenderer), [scene animation](https://threejs.org/manual/pages/creating-a-scene) | Real-time 3D animation | Original articulated bookmark character, gaze, expressions, gestures, wardrobe | Feedback must be useful, age-appropriate and optional rather than score-driven engagement. |

## Learning research

- Roediger & Butler (2011): [retrieval practice review](https://pubmed.ncbi.nlm.nih.gov/20951630/).
  Retrieval exercises can strengthen retention; feedback can help. This motivates short recall prompts and review.
- Karpicke & Blunt (2011): [retrieval versus concept mapping](https://pubmed.ncbi.nlm.nih.gov/21252317/).
  The study finds benefits from recall-based learning in its tested material. StudyPilot keeps source mapping and practice complementary.
- [Practicing retrieval facilitates learning](https://pubmed.ncbi.nlm.nih.gov/33006925/) reviews retrieval-based learning. It supports testing independently rather than treating a confident chatbot conversation as evidence.
- Chung et al. (2026): [adaptive AI tutor preprint](https://arxiv.org/abs/2608.16907/) reports a randomized intervention on adaptive Python practice sequencing. The [Wharton research discussion](https://mackinstitute.wharton.upenn.edu/2026/research-spotlight-bastani-chung/) also discusses risks of over-reliance.
- [Course-integrated AI tutoring trial](https://www.iza.org/publications/dp/18989/the-effects-of-course-integrated-ai-tutoring-on-student-performance-and-engagement-a-randomized-university-trial) reports negative or mixed results in its setting. A chatbot alone is not evidence of better student outcomes.

The literature is motivating evidence, not evidence that StudyPilot improves
learning. The current planner is a weighted deterministic policy. A contextual
bandit or reinforcement learning extension requires consented data, a baseline,
reliable rewards from delayed unaided recall, and controlled evaluation.
Do not train on elapsed time or engagement alone.

## Product gaps and requirements

| Gap | Requirement | Current status |
|---|---|---|
| Chatbots lose course context | Read selected local files, search relevant passages, retain source labels | Implemented; lexical search, PDFs/DOCX read in disposable local process |
| Learner cannot inspect outgoing context | Exact editable request, separate raw source inspector, explicit send | Implemented |
| Cloud agent could overstep filesystem permissions | Native folder selection, deny traversal/links/hidden secrets, no arbitrary shell, guarded edits | Implemented; security review and OS-level sandbox testing still needed |
| AI answers can be confidently wrong | Small-model benchmark, schema validation, deterministic fallback, source labels | Implemented; generated explanations still require review |
| Students lose time planning and switching tutors | Focus timer, numeric difficulty-aware allocator, practice evidence and permission-led memory | Implemented; existing local console remains available from desktop |
| Model calls on low-powered machines | CPU-hosted PocketAI tiers, operator-configurable HTTPS backend | Implemented; demo time/cost limited |
| Skills need consistent updates | Hosted declarative catalog and AGENTS.md, explicit version/digest approval | Implemented; no remote code execution |
| Assistant should feel approachable | Animated original 3D mascot, hats/glasses, curated localized dialogue | Implemented; optional local speech depends on installed OS voices |
| Progress should trigger appropriate action | Local saved-practice summary, optional visible-tab nudges, deterministic dialogue selection | Implemented; no passive OS monitoring |
| Cross-device continuity | Export/import reviewed memory and course files | Memory export implemented; cloud synchronization intentionally deferred |
| Full agent autonomy | Bounded multi-step plan, tool proposals, approved read/search/write, broader app adapters | Initial one-step proposal and tools implemented; no unrestricted automation |

## System design

**Local desktop:** Electron main, custom scheme with exact asset allowlist,
sandboxed renderer, narrowly scoped IPC, native folder selection, local
search, bounded document extraction, history and note write approval.
The original Python learning console is launched in a separate local window.
The SQLite file and course documents never go to the hosted engine. Session
history is encrypted with available OS secret storage; if secure storage is
unavailable, persistent session history is disabled.

**Cloud inference:** PocketAI V3 Fly Sprites HTTPS service, tier selectable.
The desktop sends only the exact reviewed text plus a fixed guard instruction.
The public demo is temporary and may be unavailable; it accepts no persistent
student file store. Credentials stay in the local service environment. A
configured compatible HTTPS worker can replace the demo.

**Cloud deterministic engine:** [StudyPilot engine](https://studypilot-engine.vercel.app)
hosts the public catalog, AGENTS.md, and POST /api/plan. Its planner receives
only ratings 1–3 and total available minutes. File names, topic names, student
IDs and histories are not required. A local implementation verifies the
response and provides a labeled offline fallback. Remote skill updates are
validated and require explicit approval if changed; principles never grant
additional local privileges.

**Pip persona:** local dialogue dataset with 14 event categories, two utterance
variants each in English, Hindi and Marathi. The tone changes according to
observable actions or saved practice evidence (recall, difficulty, review due).
No model inference is needed for these utterances. This is a curated dataset,
not a fine-tuned language model. Wardrobe selections are stored locally.
Optional speech uses only an OS voice that reports itself as local.

## Security boundaries and remaining risk

The renderer has no Node integration, uses process sandboxing and context
isolation, and permits only approved app-scheme resources and loopback
learning-console traffic. It cannot send arbitrary requests to the internet.
The main process validates every IPC sender. Model tool proposals are
suggestions validated against an allowlist and require a user action.

Documents are selected through a native dialog. Relative paths are checked,
symbolic links rejected, hidden and recognized secret paths excluded, and
file sizes/counts bounded. A write requires a native confirmation; existing
notes require a matching content hash, and new notes use exclusive creation.
PDF/DOCX extraction is isolated in a child process with a timeout, plus
resource limits on supported systems. No shell or arbitrary external
app automation is provided; safe document types may open in their OS default
app. External links must be HTTPS.

Raw files stay local, but the user can review and send excerpts to cloud
inference or submit search terms to a chosen provider. Credential-pattern
blocking is a backstop, not complete DLP. The model provider, search provider
and hosting platform may process their respective requests. This is not
end-to-end encrypted inference. Ordinary course files and the legacy SQLite
database rely on local OS filesystem permissions and disk encryption. Only
saved desktop sessions use OS-backed encryption. Do not send sensitive data
to the public demo.

Remaining production tasks: formal threat model and adversarial audit,
cross-platform installer signing and runtime QA, OS-level broker isolation
for hostile files, persistent encrypted local learning database, semantic
retrieval, explicit per-tool permissions across sessions, app automation
adapters, long-lived inference with account-level rate and spend limits,
evaluation of learning outcomes and accessibility testing.

## Acceptance

- Native Electron launch renders Pip via WebGL and loads learning service.
- Actual folder read/search and source attachment over the narrow IPC bridge.
- Traversal, symbolic links, secrets and unsupported writes fail.
- Native note confirmation and atomic stale-content checks prevent accidental overwrite.
- Hosted planner returns exact budget and numeric-only request.
- Model tests cover structured output, coding, arithmetic, factual extraction,
  abstention, adversarial instructions, tutoring, Hindi and planning.
- Carryleaf main remains unchanged.
