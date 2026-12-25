# Carryleaf
## PS08  /  Decision brief
A learner should be able to change tutors without starting over, and change their mind without being followed by an old mistake.

### The product
Carryleaf is a student-controlled memory service for learning apps. A tutor can see the misconception a learner wants help with. A planner may only need to schedule a practice problem. When a learner moves on, the next session should change with them.

### The moment to demonstrate
A student says, "I struggle with AVL rotations. I prefer Hindi explanations. I am preparing for GATE CS." A tutor can use the language and difficulty. A planner gets one instruction to practise rotations. It gets neither the language nor the original statement. After a correction, the planner offers a challenge instead. A final withdrawal leaves it with no personal context.

### Why this merits building
Memory transport is already available. What is harder to see is whether yesterday's mistake still influences today's treatment. The product makes a falsifiable promise about a new request. The user can see the exact data each app gets, which capabilities change the answer, and whether a withdrawal worked.

### Scope and decision
Build a reusable service first, with a tutor and revision planner as independent clients. Use synthetic data, local models and constrained facts. Keep commercial chat integrations and real student records outside the first demonstration. A safe empty response beats an impressive but unauthorized one.

### Basis
LearningPanda National AI Agent Hackathon 2026, Track 2, PS08, organizer PDF page 7. The detailed brief requests a two-minute video and GitHub link. The team should demonstrate all eight capabilities and report the five evaluation dimensions individually. Working name only. No trademark clearance is implied.

## Research  /  What already exists
The comparison describes documented behaviours, not a hands-on ranking. The third column is our design decision, not a claim that a competitor lacks the feature.

| Existing approach | Useful capability | Decision for Carryleaf |
| --- | --- | --- |
| ChatGPT [1] | Users manage memory, inspect sources and choose a temporary conversation. | Show whether a statement will last before it is saved. Separate deletion of facts from clearing a screen. |
| Claude [2] | Import and export move context between providers. | Offer a live request with current permissions. Explain why an exported copy cannot be recalled. |
| Mem0 and OpenMemory [3,8] | Extract, consolidate and retrieve durable facts. MCP connects multiple clients to local memory. | Treat cross-app recall as the starting line. Test corrections across clients, including denial. |
| Letta [4] | Agents can attach the same editable memory block. | A consumer should not rewrite a learner's profile simply because it can read it. |
| Zep / Graphiti [5] | Temporal facts, invalidation and hybrid retrieval preserve change over time. | Keep current values separate from history. Old values must never win on similarity. |
| Supermemory [6] | Profiles distinguish stable facts, changing context and topics. | Select only the fields needed by this task. A profile is too broad for a calendar entry. |
| LangGraph [7] | Thread checkpoints and cross-thread stores address different persistence needs. | Isolate session overrides from long-lived knowledge. Test a cold process restart. |
| DeepTutor [16] | Research on adaptive tutoring joins knowledge and a changing learner profile. | Carry a next action across tools. Never convert a weak self-report into a grade. |

### Nearest substitutes
For one app, built-in memory is simpler. For a developer, a managed store saves infrastructure work. For a learner, a manually edited handoff note is cheap, inspectable and portable. Compare against all three patterns before claiming value.

## Research  /  What memory tests miss
### Recall, change and refusal
LoCoMo [9] tests reasoning across long histories, including events and summaries. LongMemEval [10] uses 500 questions and separates information extraction, cross-session reasoning, temporal inference, updating and abstention. MemoryAgentBench [11] adds incremental interaction and selective forgetting. Together they motivate testing edits as a sequence rather than searching a static pile of facts.

### Deleting evidence is different from changing a flag
MemCut [12] traces indirect evidence across messages. A model might still reconstruct a deleted fact from a neighbouring fact. Shen and colleagues [13] tested five systems for the influence of revoked policies. A record marked obsolete can still reach a model. We need to inspect both the payload and resulting behaviour. Do not use a prompt asking a model to ignore an old value as the access control.

### Sharing has prior art
AIM [14] and Collaborative Memory [15] examine interoperability and changing access between agents and users. Privacy-aware memory research [20] jointly assesses usefulness and disclosure. A permission switch, a graph or a new protocol alone would be weak novelty claims. Our question is whether a smaller representation changes the next educational action correctly under a changing permission.

### Learning is a moving target
Retrieval practice has classroom evidence [24]. Research on distributed practice shows that spacing depends on the desired retention interval [23]. These support offering an independent check and later review. They do not justify a universal mastery threshold or an automatic inference that a student has forgotten something.

### Proposed experiment
Hold the learning task fixed. Vary only the recipient, the evidence version or permission. Measure whether the action changes when it should and stays invariant when a hidden attribute changes. This separates privacy from answer quality.

## Research  /  What people actually ask for
### Evidence quality
This is a targeted narrative review as of 22 December 2026. Searches covered agent memory, user controls, learning, forgetting, benchmarks and cross-tool handoffs. Product claims come from primary documentation. Research includes preprints. Forum reports illustrate friction, not population estimates. No interviews with LearningPanda participants have been conducted.

| Signal | Product response | How to tell if it helps |
| --- | --- | --- |
| Interviews with 18 users found incomplete mental models and demand for fine control [17]. | Preview the fields that leave the service in plain language, with optional JSON. | Ask learners to predict which app receives each fact before sending it. |
| Interviews with 40 people identified a need for proactive privacy controls [18]. | Keep new facts private. Prompt at the first disclosure or meaningful change, not every turn. | Count accidental decisions and permission prompts per session. |
| MemCtrl studies requests to forget or disregard selected information [19]. | Separate temporary, correct, revoke and delete. Never silently guess which was intended. | Ask a learner to stop one app while retaining the fact for another. |
| A user describes irrelevant old topics intruding on new answers [21]. | A different subject or unsupported task receives no matching learning history. | Compare irrelevant inserts on unrelated questions. |
| A project handoff thread describes manual summary files [22]. | Save one reusable, revocable task view. Compare with a user-written summary. | Measure repeated facts, time to the first useful response and perceived effort. |

### Who may not want this
A learner using one trusted notebook may have no switching problem. A shared family device raises a different account-isolation problem. A teacher may want evidence the learner has no reason to disclose. The first cohort should use two tools weekly and explicitly want continuity. No staff monitoring.

## Gaps  /  Priorities beyond the brief
| Gap and hypothesis | Intervention | Failure that would change the plan |
| --- | --- | --- |
| G1. Repetition costs time [2,22]. | A cold planner starts from one approved action. | Manual notes are just as fast and easier to understand. |
| G2. Relevance alone overshares [14,20]. | Give the planner an action instead of a personal profile. | Users can infer information they expected to withhold from the action itself. |
| G3. Misconceptions can become labels [10,16,24]. | A learner can mark progress and later attempt an independent check. | The product calls a self-report mastery or keeps assigning remedial work. |
| G4. Old facts reappear [11-13,19]. | Bind updates to a revision. Recheck current access before every read. Forget active data and associated grants. | A stale client can restore a removed fact or a derived summary survives. |
| G5. Approval fatigue [17,18]. | Let users inspect changes as a batch and share by purpose. | Users approve blindly, or consent takes longer than retyping. |
| G6. Token counts hide quality loss [8,10]. | Give topic actions priority. Show omissions and abstain when no required item fits. | A smaller packet changes a correct recommendation to a wrong one. |

### Defensible differentiation
The demonstration should show a counterexample. Change Hindi to Marathi while the planner is open. Its next packet must be byte-for-byte identical. Then change the rotation status and request the same task. The action must change. That pair is much stronger evidence than a screen that says private.

### Adjacent problems worth solving later
A career coach could receive a requested exercise without grades. A writing assistant could receive tone without private drafts. An accessibility tool could receive a format request without a diagnosis. Each needs its own permission vocabulary, misuse review and independent pilot.
