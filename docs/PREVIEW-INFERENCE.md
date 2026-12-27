# Preview inference commissioning

## Current decision

NVIDIA API Catalog trial access is limited to internal testing and evaluation. Serving real students requires an applicable production entitlement. Keep the campaign's NVIDIA developer credentials in the existing private store until NVIDIA confirms a separate entitlement for this use. [NVIDIA API Trial Terms](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf) · [NVIDIA NIM FAQ](https://docs.api.nvidia.com/nim/docs/product)

Cloudflare Workers AI is a candidate because its Free plan has a daily allocation and refuses further operations after its limit. The candidate account must be confirmed to be on that plan, without Workers Paid or AI Gateway unified billing, with a model in the daily allocation. Confirm the model license and separate privacy terms, then test OpenAI-compatible stream termination, JSON lesson output, token limits and cancellation using synthetic questions. This project has no verified Cloudflare account or token for this use. [Pricing and plan limits](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/) · [API contract](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)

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

Keep the gateway unavailable until a student provider is qualified. The preview preparation does not require enabling a provider or modifying the current trusted-domain list.

## Acceptance sequence

1. Confirm the Preview origin and deployment metadata independently of the rendered app.
2. Complete Google and email sign-in with a dedicated test learner. Verify cancellation, expiry, restoration, logout and guest migration. Use a second authorized learner for isolation. Use a packaged Windows build for system-browser return and sign-out.
3. Confirm the actual provider's account plan, model, spending hard stop and privacy conditions first. Test a public question with synthetic inputs, then a source-backed module with wrong-answer and timetable checks.
4. Exercise 401, 429, 503, mid-stream cancellation and cross-account quota tests. Ensure unapproved private material and incomplete replies never reach storage or logs.

A generated Git branch URL is a durable option on a Git-connected project. Prefer a separate Preview project with protection and a stable branch URL if Git linking the existing project would affect production. Verify the generated URL redirects anonymously before considering exact Neon trust. The current CLI deployment has no stable branch alias. [Vercel generated URLs](https://vercel.com/docs/deployments/generated-urls) · [Deployment Protection](https://vercel.com/docs/deployment-protection)
