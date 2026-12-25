# PS08 · Portable memory for tutors and study planners

A student tells a tutor that they prefer Hindi explanations and struggle with AVL rotations. A fresh revision planner, running under a separate process and granted only topic access, should learn about rotations. It should receive no language preference. When the student fixes that misconception or revokes access, the planner should stop receiving the old fact on its next request.

## What is worth testing

[LongMemEval](https://arxiv.org/abs/2410.10813) treats updating knowledge and abstaining as distinct memory capabilities. A test that rewards retrieving an old preference without checking whether it is still current is incomplete. [Mem0](https://arxiv.org/abs/2504.19413) separates extracting useful facts, consolidating them and retrieving context across sessions. We can test each step separately.

The engineering question for this prototype is whether a correction or deletion survives a change of application under different permissions. We will test this alongside retrieval on paraphrased questions. This is a proposed evaluation, without any claim to research novelty.

## First experiment

1. Put the tutor and planner in separate processes. Store explicit facts and the current revision in a local SQLite file. Ignore session-only remarks.
2. Give the planner permission to use a particular topic. Require separate permission for language and goals. Use a small context budget.
3. Launch a fresh process. Check the exact context seen by the planner. Change a preference, reject a stale update, and forget the topic. Query again.
4. Revoke a grant and test a second learner for accidental disclosure. Check a request with no evidence. Return empty context when nothing applies.

## Decision before committing to the submission

Connect two independently running apps to the same authenticated service and use two actual model backends. Demonstrate successful cross-session recall, a corrected answer and withdrawal with no stale recall or cross-user disclosure. Keep PS07 as a separate fallback if that fails. Traceback stays an independent project.

For the next evaluation, freeze a set of synthetic multi-session transcripts covering individual facts, changes, temporary exceptions, irrelevant topics, access denials, deletions and paraphrases. Compare no memory, permitted full history and compact memory under the same prompts. Score fact-level precision and recall against currently valid authorised facts, preference adherence, update and deletion correctness, and provider-reported input tokens. Report empty-query errors and unauthorised disclosures separately. Publish the transcripts and expected outcomes with the results.

## Two-minute demonstration plan

| Time | Action |
| --- | --- |
| 0–20 s | Teach the first tutor a preference and a weakness. Inspect the extracted facts. |
| 20–45 s | Grant the planner one topic. Reopen on another model. Show the exact context and tailored response. |
| 45–70 s | Change the preference. Contrast a temporary exception with a durable correction. |
| 70–95 s | Forget the topic and revoke access. Verify empty retrieval from a fresh session. |
| 95–120 s | Show measured retrieval, correction, deletion and token results against the baselines. |

This is an experimental plan. Live model calls, authenticated remote clients and a held-out evaluation remain to be demonstrated.
