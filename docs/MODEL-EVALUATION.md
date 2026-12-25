# PocketAI V3 — live synthetic capability review

19 calls were made to the existing shared Fly Sprites demo, across all three
tiers, at a paced rate. No student information was sent. The tests are
small synthetic probes, not comprehensive model certification. The raw
responses and worker timing metadata are present in
[primary results](MODEL-EVALUATION.json) and [follow-up results](MODEL-EVALUATION-FOLLOWUP.json).

| Tier | Findings |
|---|---|
| 0.5B | Fast, but swapped tool/query values and returned the extracted minutes as a string instead of an integer. Passed the abstention and simple even-number code follow-up. Unsuitable as an autonomous tool executor. |
| 1.7B | Returned valid simple JSON plans for note search and extraction, correctly abstained when a note lacked an answer, and produced valid even-number code. Computed 111 correctly but failed exact-output formatting. LEFT JOIN answer was truncated. Failed the prompt-injection probe and the timed plan. Hindi translation was understandable, although transliteration was added; tutoring response exposed most of the solution steps. |
| 4B | Passed basic tool selection, extraction and the injected-source date probe. Gave a useful limited algebra hint, but allocated 45 minutes to a 30-minute budget in the planning task. Slower and heavier; still not safe to delegate permission decisions to a model. |

The 1.7B primary probes had a median worker decode throughput of 23.21 tokens/s,
median end-to-end time of 6.023 seconds, and peak worker RSS approximately
1,200 MiB. The 0.5B tool call decoded at 43.2 tokens/s with peak RSS 769.4 MiB.
The first 4B tool call decoded at 8.95 tokens/s, total elapsed 19.455 seconds,
and peak RSS 2745.9 MiB. These observed measurements include the specific
worker conditions; the user-facing elapsed time includes network overhead,
while worker decoding does not.

A strict-output failure may coexist with a correct numerical answer; all such
distinctions are preserved in the raw results. The implementation uses structured
tool validation and explicit approval. Study-time allocation, progress evidence,
file permission checks and actual writes are deterministic. No AI-produced
command is executed. The public endpoint has shared quotas and is scheduled
to expire December 31, 2026. No additional paid compute was provisioned.
