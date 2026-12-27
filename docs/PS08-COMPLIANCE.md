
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
