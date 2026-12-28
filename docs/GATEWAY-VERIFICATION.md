# Gateway verification and release gates

## Native integration evidence on December 26, 2026

| Check | Result |
| --- | --- |
| Real identity and three-turn chat | Electron completed Neon email authentication and three live NVIDIA AVL responses. The native test checked balance, rotations for the input 30, 20, 10, the LR follow-up, citations and encrypted restart. An earlier response reached its token cap and was correctly rejected as incomplete. |
| Real course | The packaged Windows app accepted a natural-language course request and generated and approved all five modules with NVIDIA, two lessons per module. The learner journey covered BSTs, balance factors, LL, RR, LR and RL, insertion, deletion, complexity and exercises. The native test inspected citations, attempted a checkpoint, navigated with Alt+Left and Alt+Right, and opened the final exercise. A malformed draft receives one bounded repair attempt before it can reach review. |
| Real provider probes | NVIDIA completed arithmetic, structured outline and a checked example, citation and assessment. The exact OpenRouter free ZDR route returned quota error on this run. No paid or privacy-lowered route was used. |
| Semester Workspace | The packaged Windows app used the file picker for a timetable, policy and local textbook. It re-imported a timetable after restart and confirmed stable subjects and policy records. It completed a measured one-minute focus session, saved revision history and verified reference unlinking clears the local search result. |
| Local and simulated tests | 25 Node desktop tests, 35 gateway and web tests and 65 Python tests. The gateway suites use simulated providers for authorization, expiry, prompt and URL rejection, premature finish, cancellation, quota and switching behavior. Browser smoke covers desktop and mobile. |

The Windows package is an unsigned preview. The Student, legacy and semester smoke scripts passed against the extracted executable. The Windows ZIP SHA-256 is `c22e3d78bd89cc98689f41376efd1b7a9b1f51ab0f24e0995d06e6a31d621973`. It contains no environment files, databases or student profiles. Hosted NVIDIA testing used a loopback gateway with the existing Neon development project.

The [protected Vercel preview](https://askpip-qbpl26pvs-hex-sembly.vercel.app) was built from `d69ff29bbbe58785c5afe8ff12a03918487a7178` with deployment-scoped configuration and a dedicated Neon role that can execute quota functions but cannot read the underlying table. Its provider policy excludes NVIDIA developer access and paid inference. GitHub verified the [desktop workflow](https://github.com/PrathamKapoor/StudyPilot/actions/runs/51836220549) and [web workflow](https://github.com/PrathamKapoor/StudyPilot/actions/runs/51836220525) on that application revision.

The deployed perimeter returned HTTP 401 without Preview access. With temporary test access, `course.html` returned HTTP 200, the gateway rejected a request without Neon identity with HTTP 401, and a verified Neon test account completed the identity stream. A public Python documentation retrieval completed. A grounded AVL model request reached the approved OpenRouter route and returned the typed `provider_quota` failure. The temporary Vercel test credential was revoked and confirmed absent.

## Development configuration

Vercel provisioned `studypilot-gateway-dev` on Neon Free with Auth enabled, and connected it to the existing `askpip` project for **Development** only. The first connect rejected an invalid environment prefix. The existing resource was then connected with `STUDYPILOT_NEON`. The PostgreSQL quota migration ran on that development database. The passwordless command `psql -h pg.neon.tech` reached Neon's browser-approval step. Migration and quota verification used the development connection through the installed `psql` client and Neon serverless driver.

Only the development database and auth configuration were copied to the ignored local environment file, along with a locally generated subject-hashing key. The live Vercel deployment and its Production environment were outside this change. Use a separate least-privilege runtime role. When installing `reserve_detail`, mirror the non-public execute grants on `reserve(text,uuid)`. The runtime role also needs `release(text,uuid)` and, for approved Cloudflare inference, the two Cloudflare reserve and reconciliation functions. Keep ownership and migration access separate.

For local gateway development, see [the v1 contract](INFERENCE-API-v1.md). The root desktop application keeps personal material in the encrypted local profile. The gateway accepts only explicit public requests, and retains only HMAC-scoped quota metadata. Per-identity duplicate detection and active-request limits run in Postgres. Provider circuit breakers are scoped to a warm gateway process. Request disconnection cancels the upstream stream.

## Live verification on December 25, 2026

| Check | Evidence |
|---|---|
| Neon Auth | The Vercel-linked development JWKS returned HTTP 200 with an EdDSA key. A sign-up from the production hostname was correctly rejected as `INVALID_ORIGIN`. The documented localhost origin succeeded with a synthetic development account. A real JWT passed signature and issuer validation and completed the gateway identity operation. The probe signed out afterward. |
| Neon quota | A real SQL reservation succeeded. A second concurrent reservation for the same scoped identity was rejected. The development schema contains no student content. |
| NVIDIA Nemotron development | The pinned endpoint returned HTTP 200. Its observed internal serving name is accepted exactly. The live harness passed arithmetic with unit/sign, prerequisite-ordered outline structure, and one source-grounded module with a checked quotation and consistent assessment. An earlier module terminated at the token limit and was rejected. Smaller output instructions and an explicit structured stop made completion reliable for the repeated sample. This is a small synthetic benchmark, not a reliability estimate. |
| OpenRouter GLM free | The exact endpoint `decart/fp4` was listed for `z-ai/glm-5.3:free` in the zero-retention catalog, with zero prompt/completion prices and no safety retention. Live inference returned HTTP 429. No output or successful fallback is claimed. The request enforces the exact model, selected endpoint, zero maximum price, ZDR, no data collection and no provider fallback. |
| External retrieval | The loopback gateway rejected an unauthenticated call with 401. Authorized AVL research completed with verified MIT OCW PDF excerpts. OpenStax and official Python documentation returned live evidence separately. The tested NPTEL page was surfaced as unverified when it could not be retrieved usefully. SWAYAM and allowed university roots are supported as explicit sources. |
| Arbitrary topic and local approval | A live ocean-currents request retrieved two NOAA excerpts, completed an outline and generated one validated module. The approved module and citation survived an encrypted profile restart in a disposable local test. [NOAA source](https://oceanservice.noaa.gov/facts/current.html) |

Providers never receive student files, profile history or scheduling evidence from this path. The development probe permits only synthetic public prompts. NVIDIA documents its free hosted endpoints as prototyping access. OpenRouter's free endpoint remains optional until a live response is available under the configured privacy policy. [NVIDIA NIM FAQ](https://docs.api.nvidia.com/nim/docs/product) · [OpenRouter provider routing](https://openrouter.ai/docs/guides/routing/provider-selection) · [Neon trusted domains](https://neon.com/docs/auth/guides/configure-domains)

## Scope of validation

- Topics are no longer restricted to the web catalog. Outside curated discovery, provide a relevant public educational source URL. A failed retrieval blocks grounded generation. OpenWeb search and platform indexing remain separate work.
- Generate an outline, review it, then request one module at a time. Local approval checks order, exact source quotations and assessment shape, and caches the module in the encrypted profile. Previously approved lessons retain their IDs, notes, quizzes and progress. The gateway verifies arithmetic when the model supplies a supported calculation. A checked quotation shows traceable evidence, not automatic proof of every educational claim.
- Adaptive planning uses focused session heartbeats when the frontend sends them, quiz outcomes, difficulty, revision deadlines and learner time feedback. Longer assigned sessions continue to be split into capped days. Existing offline scheduling remains available with no hosted account.
- Frontend sign-in, source review, progress presentation and publish controls consume the contract separately. The gateway does not create local profiles on sign-in.

## Reproduce verification

- `cd webchat; npm test; npm run build; python test/smoke.py` passed 32 web tests, the build, and mobile and desktop browser smoke. Gateway tests include authorization, issuer, signature and expiration, scope, rate limiting, circuit/fallback behavior, cancellation, premature EOF, privacy routing, source URL validation, and curriculum consistency. `npm audit --omit=dev` reported zero production dependency advisories for this lockfile at verification time.
- `npm test; python -m unittest -q` from the root passed 23 desktop tests and 64 Python tests. Desktop tests include encrypted restart, module approval, prerequisites, material scope, scheduling inputs and incomplete streams.
- `node --env-file=.env.local server/gateway/evaluate-live.mjs --live` from `webchat` runs limited public benchmarks using the explicitly configured development providers. It prints only results and timings.
- `node --env-file=.env.local server/gateway/verify-neon-development.mjs --development-resource` is intended for the approved development branch. It can create a synthetic sign-up and writes test quota records that expire.
- Windows source assets were built, then the Python packager checked pinned Electron and Python archive hashes. The extracted executable passed `desktop/smoke_student.py` and `desktop/smoke_native.py` with `PILOT_PACKAGED=1`. Authenticode reported `NotSigned`. The local verification ZIP's SHA-256 is `0b62830463528e29e8c3f21dde1c29f9bd8f8f3708eb40a1da48c6dcd3a0ee50`.
