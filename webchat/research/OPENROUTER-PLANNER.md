# Optional dual-provider planner — 25 December 2026
In Study plan → Cloud smart plan, review the published starter-course outline. Only the fixed course ID and explicit consent leave the browser; server reconstructs the complete public outline from its own catalog. No user goal, progress, notes, quiz difficulty, schedule or custom course is sent. NVIDIA NIM Nemotron is primary; GLM-5.3 free over OpenRouter is fallback. Each provider gets only public content; output IDs must cover the complete outline exactly once, advice is capped. The browser filters completed lessons and schedules remaining lessons locally. No plan is automatically applied. Local planning works if both providers fail.

## Configuration
Vercel project askpip, production environment, restricted prototype:
- OPENROUTER_PLANNER_ENABLED=false until secrets and pilot verified (legacy feature flag controls both providers).
- NVIDIA_PLANNER_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
- NVIDIA_API_KEY: sensitive, create at https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b
- OPENROUTER_PLANNER_MODEL=z-ai/glm-5.3:free
- OPENROUTER_API_KEY: existing sensitive key.
- STUDYPILOT_PLANNER_ACCESS_CODE: existing separate random pilot code; do not store in browser.
Only exact allowlisted models and fixed API destinations. Each credential goes only to its provider. No app-facing reasoning content or raw response logs. Up to two attempts (one per provider), 24s each, 50s aggregate. OpenRouter uses zero price, deny data collection, ZDR, parameter support and no provider fallback. GLM may be unavailable under these filters; fail closed. NVIDIA free hosted catalog is for prototyping, not unrestricted real-user production: https://docs.api.nvidia.com/nim/docs/product. Verify licensing/usage terms and budget before launch and never add paid services implicitly. Both models are currently documented as free for their respective prototype/free routes; quota and availability can change.

## Verification
Run npm test, npm run build, python test/smoke.py with Playwright installed. For an explicitly authorized public-catalog inference probe in the secret-bearing environment, run node server/verify-openrouter.mjs. It logs status/provider only; no credentials, response or student records. Do not repeat on every deployment. Live validation requires NVIDIA key. Access-code gate is for restricted development, not distributed auth/quotas.

## Remaining
Live primary and fallback probes; authenticated quota enforcement before public access; syllabus-to-course generation with explicit public-content consent and source-linked validated drafts; prerequisite and time-splitting validation; teacher review/apply and undo; desktop integration; multilingual and learning-outcome evaluation. No provider access to local custom files.
