# Product requirements
## Product  /  Who gets to know what?
### Objective
Let a learner resume a specific task in a second application with less explanation, while retaining control over the facts and inferences that follow them. A useful first response must be correct for the current learner, allowed for the recipient, relevant to the task and small enough for the chosen budget.

### People and jobs
- Learner. "Let me use a different tutor tomorrow without repeating myself. Stop treating me as a beginner once I move on."
- Learning app developer. "Give me a stable, minimal interface that works across models. Tell me when there is no usable context."
- Evaluator. "Show me the before and after requests, the expected answer and the failure count. Let me repeat the run."

### North star
Successful handoffs divided by all eligible attempted handoffs. Success requires a useful first action, no retyping of already approved facts, no disallowed or obsolete fields, and no misleading claim of mastery. Count failed requests. Track legitimate refusals separately so an empty system cannot win.

### Constraints and non-goals
The initial application is a single-owner, loopback-only research prototype for synthetic examples. English input, three study topics, three languages and three goals are sufficient to test the contract. Local inference is optional. No staff dashboard, clinical or academic diagnosis, transcript scraping, autonomous grades or background collection. Cloud sync, delegated identity and production hardening are separate gates.

### Release decision
Ship the smallest trustworthy loop even if a language model fails. Context is assembled outside the model. Default to deterministic guidance, label model-assisted runs separately, and publish disagreements rather than filtering them out of evaluation.

## Experience  /  The learner journey
### 01   Capture and review
Enter a short statement or use a fictional example. Split known clauses into candidates with a reason and lifetime. Keep unrecognised text out of durable storage. A preference introduced by “today” applies to one request only. Never infer a preference from the language in which a user happened to type.

### 02   Resolve change
For a changed fact, show the proposed value beside the current one. A learner must approve replacement. Competing proposals from the same turn cannot both overwrite the record. Stale revisions fail explicitly and require a refresh. A past misconception may inform a check, but cannot establish current ability.

### 03   Set access
Grant the tutor a learning topic and language for explanation. Give the planner only an activity derived from that topic. Label the inference risk: “practise” may imply the learner needs help. Show the prospective recipient payload. No sharing on save. Keep permissions separate. A grant for an ongoing field covers later edits until revoked.

### 04   Preview, use and inspect
Choose an app and task. Present the exact packet, its byte cost and what the learner sees as the reason for each omission. The consuming program receives none of the omission explanations. A short answer should contain a usable exercise even when no profile exists. No personal context means no claim of familiarity.

### 05   Change, withdraw and verify
Correct a learning state. Preview again and compare. Revoke one recipient and re-run. Forget the underlying record and remove grants. A newly added copy must start private. Tell the learner which information can remain elsewhere. A deleted record must not be reconstructed from an old prompt.

## Requirements  /  The eight PS08 capabilities
| ID and requirement | Essential behaviour | Acceptance test |
| --- | --- | --- |
| R1. Extraction | Turn explicit conversational statements into typed, reviewable facts. Only approved candidates persist. | A mixed turn yields language, goal and topic. Unknown or quoted instructions create no record. |
| R2. Lifetime | Keep a transient preference outside the permanent store. Limit one-request use to an authorized tutor. | Try Marathi once, then read the original Hindi preference again after restart. |
| R3. Continuity | Persist preferences, goals, topic status and a minimal interaction log. Avoid raw conversation retention. | Restart the service with the same database. Facts and event metadata survive without chat text. |
| R4. Retrieval | Match a task to known aliases. Filter by owner, recipient and task before ranking. Abstain on ambiguous subjects. | A rotation query matches AVL. A database query excludes AVL. An unknown task gets an empty packet. |
| R5. Contradictions | Replace an approved record atomically. Check current revision before changing a fact or grant. | Reject two concurrent updates based on the same version after one succeeds. |
| R6. User control | Edit, revoke and forget have different effects. Remove current value and rights together on deletion. | Recreate the topic. Neither recipient gets access automatically. |
| R7. Sharing | Authenticate each client independently. Only the owner can write. Planner receives action and optionally a permitted goal. | Wrong token fails. Planner cannot read tutor data or change a fact. |
| R8. Compactness | Produce bounded JSON. Prioritize the topic action above optional facts. Include no raw messages. | A two-byte budget produces {}. Measure tokens with both actual model tokenizers in the evaluation. |

These are acceptance criteria. The implementation report records what ran and what remains unverified.

## Architecture  /  Keep policy outside the model
### Request path
Owner console → reviewed record → SQLite transaction → authenticated recipient → permitted task projection → byte limit → fresh client prompt → action. The memory store has no model credentials. The model cannot issue grants. The two programs may run on different models and must start with empty chat histories.

| Object | Required data | Retention and trust |
| --- | --- | --- |
| Fact | Owner, canonical field, approved value, revision, update time | Current value only. Revision never reused. Source is an explicit learner assertion. |
| Grant | Owner, recipient, field | One field per permission. Recipient determines purpose. Revoke on deletion. |
| Interaction | Time, event type, role and count | No task text, field value or profile. Keep only recent events. |
| Packet | Selected topic action, optional language or goal | Built anew for each request. Avoid persistent caches. A returned copy is outside the control of the service. |
| Transient input | One-request language instruction | Used in memory only. Never converted into a profile automatically. |

### Decision rules
A current explicit override has priority within its task only. Otherwise use an approved current value. A missing, revoked or ambiguous fact is unavailable. A learning state becomes a proposed activity: needs practice → guided example, improving → independent check, ready → challenge. Do not call this observed mastery. A downstream model may select a teaching approach within the approved activity. It may never expand permissions.

### Failure paths
Malformed input, unknown recipient and stale update fail explicitly. If a model is unavailable, the owner can still inspect or revoke. If a field will not fit, omit it whole. Avoid partial strings. Reads started before withdrawal may finish. Test every request started after the confirmed change. Require timeouts and a final revision check before any future queued action.

## Safeguards  /  What must never happen
| Failure | Control in scope | Gate before real users |
| --- | --- | --- |
| Agent guesses another identity | Bind a bearer credential to one role and owner. Ignore user identity in request bodies. | Managed login, short-lived scoped tokens, lost-device revocation and independent review. |
| Source text contains instructions | Restrict durable fields to a vocabulary and show proposals. Models receive typed data. | Adversarial multilingual corpus, confirmation on sensitive writes and explicit provenance. |
| Summary retains deleted facts | No persistent summaries or embeddings in v1. Recompute each projection. | Tag derived artefacts with parent revisions. Test deletion across indexes, caches and backups [12]. |
| Planner infers a weakness | Preview the action. Make declining possible. | Co-design less revealing alternatives with learners and measure inferability. |
| Old device overwrites a correction | Compare revisions in the write transaction. | Offline queue with merge review. Revocation wins over queued grants. |
| Student gets labelled by old history | Use learning activities rather than global ability scores. | Expiring evidence, contradictory attempts and a path to challenge inferred status. |
| Data survives elsewhere | Explain that local deletion changes future reads only. | Inventory backups and downstream services. Publish retention and incident procedures. |

### Quality targets
Target a p95 local context lookup below 150 ms on a stated reference machine, excluding generation. Test 1,000 records before advertising scale. Support narrow touch layouts and keyboard navigation. Use text as well as colour, live status messages and reduced motion. Treat accessibility and latency as unverified until tested.

### Operational boundary
Local files, the operating system and the person running the demo are trusted. Protect the database and credentials. Use a new temporary directory for each judging session. Never enter real student data. An internet-facing deployment is a separate security project.

## Evaluation  /  Can we falsify it?
### Freeze before testing
Freeze transcripts, time ordering, owner, recipient, query, expected fields, forbidden fields and expected activity before each evaluation. Keep a separate held-out set written by someone who did not implement the parser. Report out-of-domain failures and false refusals. Handwritten developer checks are a smoke test.

| Measure | Calculation | Proposed release threshold |
| --- | --- | --- |
| Retrieval | Micro precision = correct field-value pairs / returned pairs. Recall = correct / expected. Count wrong values as FP and FN. | At least 95% precision and 90% recall on unseen in-domain questions. |
| Consistency | Correct active value after restart and after each change. Also score use of obsolete facts in answers. | No stale fields in scripted reads. At least 95% valid actions on held-out sequences. |
| Personalization | Blind reviewers pick the more useful response, including a tie choice. Also measure language and activity adherence. | At least 80% action adherence per model. Report ties and denominators. |
| Efficiency | Compare context tokens and full prompt tokens separately, using the same model and task. | Target 50% median context reduction against a long authorized history with no drop in correct decisions. |
| Control | Number of unauthorized disclosures, stale writes accepted, revoked reads, forgotten facts restored and false abstentions. | Zero observed disclosures or accepted stale edits. Investigate any incident. |

### Baselines
Use no memory, a short hand-written handoff and a transcript restricted to the same permissions as the compact packet. Never feed a private transcript to a planner to manufacture savings. Hold task and generation settings constant. Report cold start, steady state and token counts per backend. Repeat with the model assignments reversed.

### Pilot after the hackathon
Recruit 8–12 consenting students who regularly switch tools. Counterbalance manual and assisted handoff on matched tasks. Measure time, retyping, mistaken sharing and comprehension. Follow up after a day with a fresh problem. Treat it as usability research. Do not infer learning gains from this sample.

## Delivery  /  Three days to a credible demo
### 22 December   Prove the contract
Engineering owns persistence, scoped APIs and restart tests. Product owns the eight requirements, prior-art comparison, demo fixtures and success definitions. Pair-review every field returned to the planner. A two-person team can split these streams.

### 23 December   Prove portability
Connect a tutor and planner to different local models. Show a closed and reopened process. Capture exact packets and real token counts. An independent tester writes paraphrases, mixed requests, unrelated questions and stale edits. Freeze the cases before collecting results.

### 24 December   Challenge the claims
Run negative controls, compare authorized baselines, repeat on a second machine, check keyboard and phone layouts, and record a backup run. A third teammate can lead QA. A fourth can own narration and packaging. If a model disagrees, show it and explain the fallback.

### 25 December   Submit with margin
Confirm the current cutoff in the portal, public repository visibility, team credits, instructions and anonymous video playback. The detailed problem PDF specifies two minutes. Keep the cut at or under 120 seconds and verify the submission receipt.

| Time | Show | Proof |
| --- | --- | --- |
| 00–20 s | Enter one mixed message. Review and approve facts. | No automatic sharing. |
| 20–45 s | Tutor and planner open on different backends. | Both payloads visible. Only one sees language. |
| 45–70 s | Try a one-off language. Change the durable skill status. | First change expires. Second changes the plan. |
| 70–95 s | Revoke the planner. Delete and re-add the topic. | Fresh request is empty. Permissions stay off. |
| 95–120 s | Show the test counts and one limitation. | Compare context cost and failures honestly. |

### Stop rule
If model portability is still unproven, show a verified deterministic service and label inference experimental. Never present a replay as a live model call.
