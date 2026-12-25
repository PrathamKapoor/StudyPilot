# StudyPilot: product architecture and next milestones

## Product thesis

A student can lose hours trying to reconstruct context after missing a class,
switching tutors, encountering a difficult concept or losing track of an exam
plan. The product brings those workflows together as an agent-supported learning
workspace. Pip is an original animated guide that helps the student move between
the tools and explains what the student chooses to send to a language model.

## Implemented learning loop

1. The student enters their topics, deadline and daily available time. The planner
   produces a bounded schedule with a checklist.
2. A focus session records visible-tab time and voluntary difficulty. The
   workspace can count distinct practice responses during a session.
3. Pip proposes an actionable next step using explicit events or a session
   summary. Guidance works without inference. The student can rebuild the plan
   using observed difficulty to allocate more time to harder topics.
4. The student searches their own explicitly selected notes and course files,
   finds cited passages, and can search external learning resources.
5. The learner reviews the question and any selected passage before sending it to
   a bounded local or hosted small model. Provider links and checked course notes
   are shown separately from generated explanations.
6. The learner can save independent practice evidence and review proposed memory
   changes before sharing them with other agents. This is the PS08 portability
   and control component.

## Why a model alone would not implement this

The timer, schedule, evidence, grant ledger, file ranking and search integrations
are independent services or deterministic tools. Their results have a stable
schema. The small model is responsible for explaining or suggesting a next
study action from the user's reviewed context. It does not issue database
writes, access arbitrary filesystem paths, fetch arbitrary URLs or grade
practice questions. Course-file excerpts stay in the tab until explicitly sent.

## Hosting tiers

- Current: loopback-only workspace for a single learner with SQLite and
  owner/recipient credentials. Model inference can use the existing temporary
  Fly Sprites endpoint, another operator-configured HTTPS PocketAI backend or
  a loopback worker. A Brave API integration is optional.
- Public beta: a hosted application shell with a trusted API gateway, a real
  authentication/session system, per-user database authorization, encrypted
  transport/storage and tenant-isolated file storage. Move large extraction
  workloads to bounded workers, protect API credentials, add quotas and audit
  access. Do not expose the existing loopback server as the production service.
- Production: durable GPU/CPU inference pool with explicit budget controls,
  retrieval across private course files with per-source permission checks,
  web retrieval and citations, a tool schema/approval layer, evaluation
  and monitoring, export/delete flows and consent-aware analytics.

## Learning research and evaluation plan

The current difficulty weighting and revision intervals are heuristic. For a
future contextual bandit, use an explicit context and action schema (topic,
available time, difficulty and observed practice history; choose a worked
example, retrieval practice or review). Start with a baseline and evaluate
against held-out tasks. Reward delayed unaided recall and completion, with a
penalty for excess study time; never reward addictive engagement. Learn only
with consent and with enough evidence. Do not claim improved learning or use
reinforcement learning language for the present rules without measured results.

Evaluate the model separately on factual accuracy, calibrated uncertainty,
passage relevance and citation integrity, latency and cost. Assess retrieval
on source passage relevance and quote fidelity. Measure task completion and
time saved for missed lecture recovery, planning and tutor handoff. A/B tests
require participant consent and a defined protocol. Current smoke tests verify
workflows, not learning efficacy.

## Remaining capabilities

PDF OCR, larger files, embeddings or semantic retrieval, reading and writing
approved workspace documents, user accounts, persistent cloud history, a
cross-device memory system, verified model citations, long-lived hosting,
multilingual teaching and independently evaluated adaptive learning remain
future work. The current course-file tool is read/search only. The free Fly
demo is temporary and its availability and billing depend on the account.

## Desktop academic architecture

The student renderer sends scoped actions through `student-preload.cjs`. The main process owns native file picking, the v1 hosted session and writes to the encrypted profile. The profile's optional versioned academic record stores semester facts separately from hosted identity. Academic retrieval evaluates approved local records, extracted textbook text and learner memories on the device. Main-process workspace checks prevent traversal and preserve the selected file identity. Imported text has no ability to grant permissions or execute instructions.

The public gateway accepts a bounded request that the learner has reviewed. Recent public chat turns are eligible only when the review shows them. Local files, notes, calendars, private study history and the resource index remain outside that contract. Hosted educational drafts are attached to a local subject through a profile-only identifier. Module approval stores the exact verified evidence and checkpoint locally.
