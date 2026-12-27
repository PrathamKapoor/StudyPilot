# Preview inference commissioning

## Current decision

NVIDIA API Catalog trial access is limited to internal testing and evaluation. Serving real students requires an applicable production entitlement. Keep the campaign's NVIDIA developer credentials in the existing private store until NVIDIA confirms a separate entitlement for this use. [NVIDIA API Trial Terms](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf) · [NVIDIA NIM FAQ](https://docs.api.nvidia.com/nim/docs/product)

Cloudflare Workers AI is a candidate because its Free plan has a daily allocation and refuses further operations after its limit. The candidate account must be confirmed to be on that plan, without Workers Paid or AI Gateway unified billing, with a model in the daily allocation. Confirm the model license and separate privacy terms, then test OpenAI-compatible stream termination, JSON lesson output, token limits and cancellation using synthetic questions. The account owner confirmed Free eligibility. The service credential verified as active and listed the exact model. The dedicated token cannot read billing settings. [Pricing and plan limits](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/) · [API contract](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)

The existing repository also includes a student-specific free endpoint integration. It requires a separately approved endpoint, exact zero pricing, zero data retention and explicit provider pinning, with fallback disabled at that service. This is independent of the development worker exclusions. Keep that path dormant until the owner confirms an eligible student endpoint and dedicated access.

## Preview settings to prepare

| Setting | Intended value or check |
| --- | --- |
| Deployment environment | Protected Preview project or exact Preview deployment. Confirm anonymous auth, workspace and API URLs redirect to the team sign-in. |
| Gateway mode | production. This disables memory quotas, development API tokens and NVIDIA developer dispatch. |
| Neon identity | Use the authorized development Auth issuer and JWKS. Check the production-equivalent audience if configured. Web cookies and desktop JWTs must map the same issuer and subject. |
| Neon quota database | Existing development database with the gateway schema. Confirm atomic reservation and release, deduplication, global cap, per-user limit and concurrent lease behavior. Retain subject hashing. |
| Provider secret | Server-only, scoped to the approved route. Use a dedicated token from the owner-approved credential store. |
| Preview origin | Use the already authorized origin for the current deployment. For future deployments use a covered stable alias after confirming protection and binding the exact origin. |

Activate the qualified provider only for the dedicated protected Preview. Confirm protection and deploy provenance before binding a new exact Neon origin.

## Acceptance sequence

1. Confirm the Preview origin and deployment metadata independently of the rendered app.
2. Complete Google and email sign-in with a dedicated test learner. Verify cancellation, expiry, restoration, logout and guest migration. Use a second authorized learner for isolation. Use a packaged Windows build for system-browser return and sign-out.
3. Confirm the actual provider's account plan, model, spending hard stop and privacy conditions first. Test a public question with synthetic inputs, then a source-backed module with wrong-answer and timetable checks.
4. Exercise 401, 429, 503, mid-stream cancellation and cross-account quota tests. Ensure unapproved private material and incomplete replies never reach storage or logs.

A generated Git branch URL is a durable option on a Git-connected project. Prefer a separate Preview project with protection and a stable branch URL if Git linking the existing project would affect production. Verify the generated URL redirects anonymously before considering exact Neon trust. The current CLI deployment has no stable branch alias. [Vercel generated URLs](https://vercel.com/docs/deployments/generated-urls) · [Deployment Protection](https://vercel.com/docs/deployment-protection)

## Cloudflare adapter and allocation

The candidate route is direct Workers AI Chat Completions with pinned @cf/openai/gpt-oss-20b. The model weights use Apache 2.0 subject to the gpt-oss usage policy. Cloudflare identifies this hosted model as zero data retention. The service documentation provides a Free-plan daily 10,000 Neuron allocation and rejects additional Free-plan requests. Those published conditions do not establish this account's entitlement. [Model card](https://openai.com/index/gpt-oss-model-card/) · [Cloudflare model](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/) · [Free-plan limits](https://developers.cloudflare.com/workers-ai/platform/pricing/)

After owner confirmation of Free status and exclusion of paid and prepaid plans, apply the existing quota.sql and the additive cloudflare-quota.sql to the approved Preview Neon development database using its migration identity. Keep role grants limited to the intended service identity. Use the private student configuration outside Git. Set STUDYPILOT_STUDENT_PROVIDER=cloudflare and STUDYPILOT_CLOUDFLARE_FREE_CONFIRMED=1 for the dedicated Preview only after verification. The second setting records an external account check. It cannot change or prove the provider's billing plan. Cloudflare mode is exclusive, so a missing setting or invalid pin cannot activate another provider. The new route declines Vercel production.

An authenticated operation reserves its normal request lease. The database also atomically holds estimated Neurons for each upstream call, including permitted structured regeneration. It enforces 900 Neurons per student per UTC day and 9,000 globally, leaving headroom below the provider's 10,000 limit. Near-midnight requests wait for the next window. When the stream completes and supplies valid token counts, the reservation is reconciled using the published 18,182 input and 27,273 output Neurons per million tokens. Interrupted requests and missing measurements retain the full estimate. The meter persists only a hashed learner identity, UTC day, operation, reserved amount and settled estimate. It does not record prompts, answers or provider headers.

The pinned rate card gives illustrative estimates of 38 Neurons for a chat with 1,000 input and 700 output tokens, 66 for an outline with 1,500 input and 1,400 output, and 146 for a module with 3,000 input and 3,300 output. A three-module course plus five such chats costs about 694 Neurons, or up to 12 similar sessions within the 9,000 internal budget. These estimates leave out failed attempts and quota consumption by other workloads. Actual capacity depends on observed reasoning and response lengths. Prefer a dedicated Free account and compare the dashboard's billed daily Neurons before and after each synthetic operation.

Run the bounded qualification from webchat with node --env-file followed by the path to the private student file, plus server-side Free confirmation. Invoke server/gateway/qualify-cloudflare.mjs --run-synthetic. It attempts two small synthetic calls at most and prints only model identity, operation, chunk count and capacity numbers. A null estimate means the service did not supply usable token counts. Do not treat an estimate as the authoritative bill. Complete authenticated course, assessment, citation and exhaustion tests only after the account and adapter pass qualification.

A first deployment on a new Vercel project uses Production environment variables even if submitted without the production flag. For a durable Preview project, first confirm the team has suitable protection and free or included capacity. Use a harmless seed deployment without StudyPilot code, secrets or Neon configuration. Enable and test protection before linking the application. Then configure Preview-only builds on the dedicated project and connect the repository with least privilege. Verify the generated branch hostname points to the exact repair SHA and redirects anonymously for the auth endpoint, workspace and APIs. Bind that single origin once after those checks. This sequencing avoids using the existing production project or exposing the candidate during bootstrap. No new project or stable alias has been commissioned. [First deployment behavior](https://vercel.com/docs/deployments) · [Preview-only build setting](https://vercel.com/docs/project-configuration/project-settings)

For a dashboard comparison, run the qualification script with one of --operation=chat, --operation=outline, --operation=module, or --operation=questions. Each option submits one synthetic request and applies the relevant curriculum validator for structured output. Allow the provider dashboard to catch up between samples. Record reported token-based estimates separately from the account's billed Neuron delta. Run cloudflare-quota-check.sql only against an empty, disposable database with the Cloudflare migration applied. Its fixture writes roll back.

## Synthetic live results

With the pinned model and a synthetic learner identity, the local production-mode gateway verified live streaming with 22 text fragments, two retrieved passages and one validated citation. First text arrived in 3.5 seconds and the final result in 5.2 seconds. The outline settled at 13 estimated Neurons, the module at 62 across two attempts, the checkpoint at 15 and the accepted chat at 20. These are token-derived estimates. At the sampled sizes, a three-module course, five chats and one checkpoint would cost about 314 Neurons. Allow for other account usage, failed attempts, prompt sizes and the 900-Neuron per-learner cap.

The additive migration and a rolled-back fixture exercised the actual development database, including per-learner and shared caps. A generic model client cannot independently read account billing with the dedicated service token. The estimates need reconciliation against the authorized account dashboard before promising a daily student count. Live OAuth and a learner completing the protected Preview workflow remain separate acceptance requirements.
