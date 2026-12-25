# Feature inventory
## Priority  /  What to build first
P0 is the demo contract. P1 is the next validation cycle. P2 needs adoption evidence. This is a scope list, not a list of shipped features.

| ID | Feature and research link | Observable outcome |
| --- | --- | --- |
| F01 P0 | Clause review and explicit save · G5 | Keep one proposed fact and reject another. |
| F02 P0 | Temporary preference · G4 | A one-off language choice disappears on the next read. |
| F03 P0 | Persistent current profile · G1 | Stop and restart without losing accepted values. |
| F04 P0 | Activity instead of diagnosis · G2 | Planner gets a next step without a weakness label. |
| F05 P0 | Per-app permissions · G2 | Each field starts private. Unsupported grants fail. |
| F06 P0 | Task aliases and refusal · G6 | Paraphrases match. Unknown and mixed subjects abstain. |
| F07 P0 | Revision checks · G4 | A stale update cannot reverse a correction. |
| F08 P0 | Correct, revoke and delete · G4 | Three distinct actions with verifiable results. |
| F09 P0 | Packet preview and size · G6 | Inspect the exact JSON and byte cost before use. |
| F10 P0 | Two client programs · G1 | Separate processes and credentials read the same service. |
| F11 P0 | Model comparison · G6 | Two real backends, token counts and visible disagreements. |
| F12 P0 | Minimal activity history · G5 | Review events without retaining original messages. |
| F13 P0 | Cross-agent replay · G2 | Hidden changes leave the planner packet unchanged. |
| F14 P0 | Progress-aware exercise · G3 | Replace a guided exercise with a fresh challenge. |

### Dependency order
Start with identity, transactions and the permitted projection. Add review and withdrawal before models. Test every capability at the HTTP boundary as well as in the interface. A model only sees the output of the service.

## Roadmap  /  What earns its place later
| ID | Proposal | Trigger and release test |
| --- | --- | --- |
| F15 P1 | Due review and evidence expiry | When status becomes stale, ask a short question. Never infer failure from inactivity. |
| F16 P1 | Evidence ladder | Separate self-report, assisted attempt and unaided transfer. Require learner approval before sharing a change. |
| F17 P1 | Context comparison | Show which action changes when a fact is withheld. Explain that generated wording can vary. |
| F18 P1 | One-use grant | Spend the grant once transactionally. Concurrent attempts cannot both consume it. |
| F19 P1 | Multilingual correction | Test Hindi, Marathi and code-switching with native reviewers before auto-suggesting changes. |
| F20 P1 | Two-device identity | Pair a second device. Reject a queued edit after another device revokes the grant. |
| F21 P1 | Deletion verification | Track summary dependencies and remove derived values. Report unresolved external copies. |
| F22 P1 | Private practice | Offer a session with no history or profile reads. Confirm zero stored events. |
| F23 P1 | Import review | Diff an existing handoff note against saved facts. Never import permissions. |
| F24 P2 | Read-only MCP tool [25] | Add after two independent clients need it. Keep grant editing owner-only. |
| F25 P2 | Adaptive scheduling | Compare fixed spacing to an adaptive policy only after collecting consented delayed outcomes. |
| F26 P2 | Cross-domain templates | Test career and writing tasks independently. No automatic sharing across domains. |

### Deliberately excluded
No generic chatbot marketplace, passive screen capture, student surveillance, competitive rankings, diagnoses or reinforcement learning from approval clicks. Optimizing acceptance could reward intrusive suggestions. Use later independent performance and learner-reported usefulness instead.
