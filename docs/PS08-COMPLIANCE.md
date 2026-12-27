
# PS08 compliance

StudyPilot’s repository and handoffs identify PS08 as the portable learning-memory target. They do not establish that an organizer accepted a later change. The independent Carryleaf prototype remains separate. This repair applies PS05 safeguards through explicit outbound review, server-verified ownership and controls that do not let a model write account data.

| Capability | Delivered workflow and implementation | Remaining acceptance |
| --- | --- | --- |
| Conversational fact extraction | The browser proposes selected learning facts for review and records whether they were entered in the profile or approved from chat. | Broader conversation extraction, confidence, and temporal scope. |
| Temporary and long-term memory | Original questions and drafts stay in the current session or the existing opted-in local stores. Explicitly approved account data is separate. | Course and semester scopes and expiry. |
| Evolving knowledge | Account identity resolves an optional synchronized profile and approved memories under a server-owned Neon key. Optimistic revisions detect stale writes. | Desktop sync, progress, sessions and recovery queues. |
| Task-relevant retrieval | The web planner adds related approved difficulty practice and offers an on-device related-memory lookup. Relevance is evaluated after permissions. | A fresh sealed holdout and authenticated multi-agent retrieval. |
| Contradictions | An explicitly approved correction to a matching topic replaces the prior difficulty. A simultaneous edit from another device returns a conflict. | Revision history, ambiguous corrections and mastery updates. |
| User-controlled memory | Inspect, update, uncheck or clear synchronized memories from Account. Clearing writes an empty revision so stale writes cannot revive older values. | Export, independently authenticated recipient grants, account deletion, other-device cache invalidation and backup policy. |
| Portable multi-agent memory | The server storage contract is provider-independent. Student data remains outside the developer harness. | Authorized desktop and independent agent access. |
| Compact context | The planner uses bounded local, structured context. No raw transcript or file data is sent with profile sync. | An actual token comparison against full-history personalization. |

The account endpoint uses the existing Neon session identity and same-origin POST validation. See [store](../webchat/server/learner-sync.js), [migration](../webchat/server/learner-sync.sql), [context selection](../webchat/src/learner-context.js) and [focused tests](../webchat/test/learner-sync.test.mjs). The additive migration ran on the development database. Its transaction fixture checked duplicate suppression, isolation, stale-write rejection and rollback. Personal Google consent and a second device are still needed for live product acceptance.

| Evaluation dimension | Current evidence |
| --- | --- |
| Retrieval precision and recall | Focused positive and negative scope checks passed. See frozen comparison below. Runtime generalization remains below acceptance. |
| Long-term factual consistency | Development SQL rejected a stale revision after a change. Multi-device continuity has not been measured. |
| Personalization effectiveness | Approved difficulty can add a local course practice section. No learner outcome comparison. |
| Token efficiency | The helper selects up to four scoped records and the planner keeps them local. No token-consumption benchmark. |
| Update and deletion accuracy | Development rollback fixture proved stale writes cannot overwrite a newer revision. Full cache and account deletion acceptance remains open. |

## Relevance and planner verification

The reported AVL deletion, mixed AVL and Red-Black, and DSA cases now pass. [Academic memory ranking](../webchat/src/academic-memory.js) uses canonical concepts, discipline boundaries, prerequisite relationships, operation matching and conservative multiword matching for unfamiliar subjects. Tests also exercise scoped roles, owner separation, expiration, explicitly negated subjects, stale versions and corrections. The ranking tests use synthetic records. The role labels are task filters and do not establish authenticated independent agents.

The web planner uses an approved study-time preference as its opening time budget. Its structured context excludes the learner's name and institution and supplies at most four relevant records. A chat statement can propose selected learning facts for review. The authenticated save uses the current revision, replaces the reviewed difficulty or mastery for the same concept and excludes the original message. A newer account revision invalidates older cache entries on the same browser profile. The profile and approved memory remain opt-in. Course progress, private files, and raw transcripts remain local.

The course proposal offers a reviewed transition to hosted generation. Draft edits support a named topic removal, extra practice on a listed topic and a changed daily budget. Apply, Decline and Undo preserve the initial outline until the learner confirms an edit. The browser regression uses mocked authentication and sync to verify the selection and personalization steps. It is separate from live Google consent.

### Frozen independent benchmark

Gemini authored [100 intent and 100 retrieval cases](../webchat/test/fixtures/ps08-independent-v1.json) from a synthetic problem specification. Neither the implementation authors nor the evaluator edited the fixture after receipt. The independent judge labels are machine-authored and have not been adjudicated by a human.

Run node webchat/test/evaluate-ps08.mjs for the confusion matrix and failed examples. The first pass found 21 of 100 matching intents, 3 true retrieval positives, 0 false positives and 113 misses. After adding a generic phrase-order fallback, the same frozen set produced 15 positives, 0 false positives and 101 misses, or 12.9% recall. The 100% observed precision is based on just 15 returned results. This second check is a regression comparison, and the recall and intent accuracy targets remain unmet. No independent benchmark was completed for long history, deletion, permissions or device recovery. No model-token efficiency claim was measured.

### Local language and memory follow-up

The official LearningPanda problem statement attachment lists PS08 on page 7. It is the working statement for this branch. See the [official hackathon page](https://learningpanda.ai/hackathon) for the problem summary and submission context.

The frozen fixture remains unchanged at SHA-256 5c287c5b88f8678bb24c37fd069493c1a253167a8d20c8f304a6abda495175e9. These comparisons are successive measurements on the same holdout. The labels are independently machine-authored and have no human adjudication.

| Variant | Intent accuracy | Intent macro F1 | Retrieval precision | Retrieval recall | Retrieval F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Published baseline | 21% | — | 100% | 12.9% | 22.9% |
| Revised lexical path | 26% | 26.6% | 96.8% | 25.9% | 40.8% |
| Standalone MiniLM experiment | 72% | 70.7% | 98.6% | 59.5% | 74.2% |

Each variant used 100 intents and 100 retrieval queries. The revised lexical path returned 30 expected and one unrelated result and missed 86 expected records. The standalone model returned 69 expected and one unrelated result and missed 47. The 23 MB quantized model took 209 ms to start on the development CPU. The benchmark process used about 69 MiB more RSS after loading and scoring. The median and p95 were 15.6 and 24.1 ms for a query and its candidate topics. These measurements are for the standalone ONNX experiment using a conservative similarity rule. Model classification used an unconditional nearest centroid. The web runtime additionally preserves explicit commands and requires a confidence margin before proposing an inferred course. Its precision and recall have yet to be measured end to end. In Chromium the model ranked AVL deletion above three distractors, kept all computation on the device, and opened a course proposal for an unfamiliar sediment transport paraphrase after lexical abstention. The direct worker test measured about 801 ms cold and 55 ms warm for a query with four candidates.

The lexical evaluator prints the confusion matrix, misses and fixture hash. To reproduce the model comparison, prepare the [pinned model](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) under a directory with tokenizer.json and onnx/model_quantized.onnx, then run the commands below from the repository root. The optional Python dependencies are numpy, onnxruntime, tokenizers and psutil.

```sh
node webchat/test/evaluate-ps08.mjs
node --input-type=module -e "import {intentExamples} from './webchat/src/intent-language.js'; console.log(JSON.stringify(intentExamples));" > intent-examples.json
python webchat/test/evaluate-local-onnx.py model-directory webchat/test/fixtures/ps08-independent-v1.json intent-examples.json
```

The planner exposes a local related-memory lookup. The browser worker loads pinned public model assets from its own deployment. It receives candidate topic labels only after ownership, revision, role, expiry, contradiction and negative constraints are checked. It sends neither queries nor embeddings to a provider. The Memory Center records whether a fact was entered in the profile or approved from a conversation. Learners can remove individual records and revoke task access. Corrections preserve previously restricted recipients. These settings are verified for the web application’s role filters. Independently authenticated agent grants, token savings, the sealed follow-up holdout and real cross-device continuation remain open.

The frozen fixture has SHA-256 aee92685f699d48d801309b5ed940e33f65d82836e0600d495cf37fc5b053740 in its Git LF representation. Its CRLF representation hashes to 5c287c5b88f8678bb24c37fd069493c1a253167a8d20c8f304a6abda495175e9. The evaluator canonicalizes line endings to CRLF before checking integrity. The labels and content remain unchanged.

## Windows v1.2.0 candidate acceptance

This update starts from 03d4965e5ed7c2728d38ff3d68eea7ac2d5484e1. It records repeatable local evidence and the tests still needed for release acceptance. The browser account and inference fixtures use synthetic learner records and simulated service responses.

| Capability | Candidate evidence | Acceptance still open |
| --- | --- | --- |
| Conversational fact extraction | The Memory Center fixture exercises a proposed fact from conversation and the learner's decision before saving. The intent benchmark below measures routing separately from selecting facts. | Independent labeled evaluation of fact extraction, including uncertain biographical claims, multi-intent turns and changes over time. |
| Temporary and long-term memory | Account-isolation and guest-transfer fixtures give separate evidence for transient learner work, opted-in records and sign-out. | Longitudinal expiry and retention checks with clean browsers and the packaged desktop application. |
| Evolving knowledge | The local suite exercises scoped profiles, revised facts and version conflicts under one learner identity. | Restore a changed fact on a real second device and continue the next learning task there. |
| Task-relevant retrieval | Frozen lexical, semantic and hybrid measurements were repeated in Chrome. Role, owner, topic and preferred activity exercise independent retrieval controls. | Independent corpus, multilingual contradictions, and field evidence for authorized device and agent reuse. |
| Contradictions | Synthetic tests exercise corrected versions, ambiguous scopes, explicit negation, and stale writers. | Same-concept ambiguity through real synchronized devices, with concurrent correction and deletion. |
| User-controlled memory | Fixtures cover explicit opt-in, learner identity, removal, session reset and input filtering. | Production corrections, deletion and restoration across clean devices, including retained backups and account deletion policy. |
| Portable multi-agent memory | The storage and context contracts work with role-scoped local tasks. | Independently authenticated agent recipient grants and desktop-to-web continuation. |
| Compact context | The local planner applies the controlled record limits. Existing tests verify that raw questions and uploaded files are excluded from learner sync. | Actual token and learning outcome comparison with full-history personalization. |

| Evaluation dimension | Current conclusion |
| --- | --- |
| Retrieval precision and recall | Frozen retrieval F1 improved from 40.82% to 41.89% for lexical, with 82.41% semantic-only and 83.00% hybrid on the measured fixture. The baseline hybrid also scored 83.00%. |
| Long-term factual consistency | Version, scope and concurrency rules have fixture coverage. Real longitudinal sample and multi-device evidence remain open. |
| Personalization effectiveness | Approved facts affect pathway choices and practice recommendations. No controlled comparison measures gains in recall, skill or completion. |
| Token efficiency | Code constrains which records enter context. No measured end-to-end model token savings are available. |
| Update and deletion accuracy | Browser fixture and unit tests exercise stale updates, concurrent deletion and account isolation. Live clean-browser and cross-device checks remain open. |

### Frozen 100-intent comparison

| Path | Base accuracy | Candidate accuracy | Base macro F1 | Candidate macro F1 |
| --- | ---: | ---: | ---: | ---: |
| Lexical | 32% | 48% | 33.89% | 52.79% |
| Semantic-only browser worker | 33% | 33% | 36.08% | 36.08% |
| Hybrid | 48% | 54% | 53.35% | 58.53% |

These are routing outputs on the same frozen synthetic fixture. The confidence-gated browser worker and earlier standalone ONNX nearest-centroid experiment have different decision rules. Compare runs within the same method. Full student-workflow completion remains a separate measure.

### Separate 22-case development holdout

The holdout is evaluated separately from the frozen 100-case fixture. With the same Chrome WASM evaluation, the base and candidate produced identical route counts. Lexical matched 15 of 22 (68.18%, macro F1 79.63%), semantic-only matched 7 (31.82%, 39.09%), and hybrid matched 14 (63.64%, 77.44%). The lexical result was higher than the hybrid result on this holdout. The fixture was authored during development, and it cannot establish an independently sealed acceptance result.
