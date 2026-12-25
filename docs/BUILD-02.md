# Build 02 — working learning-memory product
22 December 2026

## Delivered
This release extends the recovered PS08 prototype without rewriting its original commit history. It remains a single-owner, loopback-only local research product. It has actual task execution from scoped memory rather than merely displaying a packet.

| Capability | Release behavior |
| --- | --- |
| Practice and feedback | 28 original multiple-choice questions across seven topics, explanations and optional hints. |
| Consent-based evidence | A signed, expiring, owner-scoped result receipt can be saved exactly once; stale field revisions reject it. |
| Progress update | Latest self-reported unaided result per distinct question contributes to recommendation. Owner approves before shared topic status changes. |
| Review queue | One-, three- or seven-day suggested intervals, overdue indication, no inference of failure from inactivity. |
| Independent agents | Tutor produces an exercise; planner produces a revision plan. Both use a recipient-specific packet; clients can run in separate processes. |
| One-use authorization | Scoped to field, role and task topic. Ten-minute expiry, atomic spend, no spend on preview or budget refusal. Correction, withdrawal and forgetting cancel it. |
| Counterfactual preview | Show each recipient packet with one field withheld, without modifying actual permissions. |
| Private practice | Grade without reading the profile or recording an event/result. |
| Portable JSON | Owner-only current facts export. Import validates format and produces review candidates; no permissions, raw history or evidence transferred. |

## Reproduce the demonstration
1. Run `python server.py` and open the printed owner URL.
2. Load the example note in Memory and approve the three proposals.
3. In Handoffs, compare the tutor and planner before granting permission.
4. Give a one-use topic grant to a planner. Run twice: the first authorized request has topic context; the second has none.
5. Grant the planner the topic permanently. Open Practice, answer three distinct AVL questions correctly without hints, and save each result.
6. Confirm the suggested update to ready. The planner now produces a challenge-oriented revision plan. Withhold the field in the counterfactual preview; the real permission is unchanged.
7. Try private practice. No result is saved. Forget the topic in Memory; associated evidence and grants are removed.
8. Export a snapshot or import an earlier export, then inspect proposals before approving.

## Verified
- 40 unit and integration tests passed, including the 21 earlier tests.
- 12/12 original separate-process handoff fixtures matched expected packets.
- New independent tutor/planner execution test uses two fresh CLI processes and verifies role isolation.
- Eight simultaneous one-use grant requests yield exactly one authorized disclosure.
- Import tests reject duplicate fields and embedded permissions. Forgetting a topic removes linked evidence. Receipt tampering, replay and stale edits are rejected.
- Python compilation and JavaScript syntax passed.
- A new Playwright journey is included for 390 px and 1440 px. **Execution is blocked in this environment:** system Chromium is a broken symlink; downloading the browser was denied. The prior build's two viewport results do not verify the new UI.

## Remaining development and constraints
- The exercise bank is curated, not LLM-generated. The deterministic agent policy is the operational path; optional local GGUF model probing remains experimental. No fresh two-model generation benchmark was completed.
- This release does not implement real reinforcement learning. Review intervals are transparent, fixed heuristics informed by distinct practice results. Evidence of assisted/unaided attempts depends on learner honesty and is not secure assessment.
- Exercise body text is English. Hindi/Marathi labels and language preference portability are supported; full localized instructional content and unrestricted language extraction are not yet present.
- User approval is required to change topic memory. Existing grants remain after approval of an update, and are shown in the memory console. Imports do not create new grants.
- A one-use token is only valid with the intended agent credential and task topic. Already-returned copies cannot be recalled. Old SQLite pages and backups are outside the deletion guarantee. Metadata and revision tombstones may remain.
- Public hosting, managed authentication, durable multi-user database and real provider integrations require separate hardening. No public repository or deployment was created in this build.
