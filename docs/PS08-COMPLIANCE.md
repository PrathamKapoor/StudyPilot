
# PS08 compliance

StudyPilot’s repository and handoffs identify PS08 as the portable learning-memory target. They do not establish that an organizer accepted a later change. The independent Carryleaf prototype remains separate. This repair applies PS05 safeguards through explicit outbound review, server-verified ownership and controls that do not let a model write account data.

| Capability | Delivered workflow and implementation | Remaining acceptance |
| --- | --- | --- |
| Conversational fact extraction | The account panel accepts a learner-reviewed difficulty with a topic. Nothing from chat is automatically stored. | Proposals from free-form conversation, provenance and confidence. |
| Temporary and long-term memory | Original questions and drafts stay in the current session or the existing opted-in local stores. Explicitly approved account data is separate. | Course and semester scopes and expiry. |
| Evolving knowledge | Account identity resolves an optional synchronized profile and approved memories under a server-owned Neon key. Optimistic revisions detect stale writes. | Desktop sync, progress, sessions and recovery queues. |
| Task-relevant retrieval | The web planner adds a local practice section from matching, approved difficulty memories. The relevance helper filters by task before returning up to four memories. | Independent holdouts and authenticated multi-agent retrieval. |
| Contradictions | An explicitly approved correction to a matching topic replaces the prior difficulty. A simultaneous edit from another device returns a conflict. | Revision history, ambiguous corrections and mastery updates. |
| User-controlled memory | Inspect, update, uncheck or clear synchronized memories from Account. Clearing writes an empty revision so stale writes cannot revive older values. | Export, per-agent permissions, account deletion, other-device cache invalidation and backup policy. |
| Portable multi-agent memory | The server storage contract is provider-independent. Student data remains outside the developer harness. | Authorized desktop and independent agent access. |
| Compact context | The planner uses bounded local, structured context. No raw transcript or file data is sent with profile sync. | An actual token comparison against full-history personalization. |

The account endpoint uses the existing Neon session identity and same-origin POST validation. See [store](../webchat/server/learner-sync.js), [migration](../webchat/server/learner-sync.sql), [context selection](../webchat/src/learner-context.js) and [focused tests](../webchat/test/learner-sync.test.mjs). The additive migration ran on the development database. Its transaction fixture checked duplicate suppression, isolation, stale-write rejection and rollback. Personal Google consent and a second device are still needed for live product acceptance.

| Evaluation dimension | Current evidence |
| --- | --- |
| Retrieval precision and recall | Focused positive and negative scope checks passed. No independent precision or recall result. |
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
