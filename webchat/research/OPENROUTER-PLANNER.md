# Optional OpenRouter planner — 25 December 2026
This first vertical slice does not replace the Fly model, chat, or local scheduling. In Study plan → OpenRouter smart plan, prepare and review exact JSON with title, goal, time budget, unfinished lesson IDs/titles/minutes and weak flags. An access-controlled Vercel route only calls NVIDIA Nemotron 3.5 Super VL free with a strict JSON schema. The provider suggests a permutation of known IDs and concise advice; server validates exact coverage, uniqueness, and lengths; client formats a preview deterministically. No plan is automatically applied, no notes or raw files are uploaded. A lesson exceeding the daily budget is explicitly flagged; future split scheduling is separate work.

## Configuration
Production Vercel project askpip:
- OPENROUTER_PLANNER_ENABLED=false until secrets configured and pilot tested.
- OPENROUTER_PLANNER_MODEL=nvidia/nemotron-3.5-super-vl:free (allowlisted exactly).
- OPENROUTER_API_KEY: sensitive, create a dedicated low/no-spend key at https://openrouter.ai/settings/keys, enter directly in Vercel; do not share in chat, logs or Git.
- STUDYPILOT_PLANNER_ACCESS_CODE: independent random 32+ character sensitive value (not the API key); enter in course UI for restricted pilots. Generate locally. Never store in browser.
Redeploy after environment changes. Set enabled true only when ready. Never use a public or VITE_ prefix. No extra paid infra. No anonymous OpenRouter route. Shared free model limits are typically 20 RPM/50 requests per day on an account without purchased credits, subject to provider limits. Access-code protection is a pilot gate, not distributed quotas or identity. OpenRouter key account limit is the final guard; implement real per-user distributed quota/auth before public access.

## Provider and security
https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free, https://openrouter.ai/docs/api-reference/limits, https://openrouter.ai/docs/guides/routing/provider-selection, https://openrouter.ai/docs/guides/features/structured-outputs. Provider config max token and request prices zero, collection denied, ZDR required, require parameters, fallback disabled. If no eligible private free route exists, request fails closed. No real provider test until key supplied; no assurance a suitable ZDR free endpoint is available. Review provider privacy terms; never submit personal/sensitive material. No automatic paid fallback or retry.

## Future phases
1. Live synthetic schema probes after key, verify zero usage charge, provider eligibility, quota/outage, latency.
2. Structured syllabus-to-course draft (source-linked objectives, prerequisites, quizzes and teacher approval); use local extraction and selected excerpts, strict text bounds, no raw upload.
3. Day splitting and dependency validation, approval/apply with undo, durable local planner drafts, consented evaluation.
4. Auth and distributed rate limit across serverless instances before public pilot; desktop provider adapter, optional user-supplied key in OS keychain, not browser localStorage. Compare other free candidates (Nemotron 3 Ultra, Lightning, Nano Omni, GLM 5.3) with quality/latency/free/privacy requirements. Stay on local/Fly fallback when unavailable.
