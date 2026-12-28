# StudyPilot inference API v1

The existing web planner and desktop lesson help remain available. The gateway is opt-in and accepts only explicitly reviewed public questions, drafts and educational-source URLs. Student profiles, notes, progress and conversations stay on the device. Validation accepts bounded public drafts for coverage checks.

The [TypeScript contract](../webchat/server/gateway/contract.d.ts) defines request and event discriminants and local approval inputs.

## Transport and identity

Send `POST /api/v1/inference` with `Content-Type: application/json` and `Authorization: Bearer <Neon session JWT>`. The desktop keeps the JWT and short-lived session cookies in the Electron main process. Hosted identity returns an opaque account identifier based on the verified issuer and subject. An explicit link binds it to the unlocked local profile. The passphrase and profile storage stay local.

```json
{"version":1,"requestId":"78e777cd-d087-417d-aba9-db28fce1950e","type":"research","publicOnly":true,"input":{"topic":"thermodynamics","urls":[]}}
```

Generate a fresh UUID for every operation and retry. Reuse of a request ID for the same identity during its retention window returns 409. Abort the HTTP request with an `AbortController` to stop generation. Disconnect cancels active retrieval and provider calls. Retrying is explicit after partial output has appeared.

| Type | Input |
|---|---|
| `identity` | Empty object. |
| `chat` | `question`, optional `sourceUrls` and `topic`, and optional `conversation: { version: 1, turns: [{ role, text }] }`. Use at most two alternating user and assistant pairs. Each turn is limited to 480 characters. Review the exact public context on each send. |
| `research` | `topic` and optional `urls`. Returns checked excerpts and retrieval failures, with no model call. |
| `intent` | `topic` and `level` of `beginner`, `intermediate` or `review`. This deterministic step sends nothing to inference. |
| `outline` | `topic`, `level` and optional `sourceUrls`. Returns a proposed dependency-ordered outline. |
| `module` | `topic`, `level`, `outline`, `moduleId` and optional `sourceUrls`. Generates one module. Save approved results locally. |
| `questions` | `topic`, `level` and optional `sourceUrls`. Returns a small public practice draft. |
| `validate` | `outline` and `modules`. Validates consistency and summarizes coverage, with no model call. |

Each source URL is a public canonical HTTPS URL. No signed URLs or private attachments. Chat and curriculum operations re-resolve and re-check the selected public sources on the server. Model-produced URLs never enlarge the allowed set. Source failures are independent and never turn unverified search snippets into evidence.

## Streaming

The response is `text/event-stream`. Each frame has a named SSE event and a JSON object with `version`, `requestId`, monotonically increasing `sequence`, `type` and `data`. Data is untrusted plain text or JSON.

| Event | Meaning |
|---|---|
| `start` | Request accepted, with operation type. |
| `identity` | Hosted identity verified. |
| `source` | Verified source metadata, excerpt and source ID. |
| `research_warning` | A selected public resource could not be verified. |
| `intent` | Normalized topic and level. |
| `chat_delta` | Provisional answer text. Ignore citations until terminal validation. |
| `outline`, `module`, `questions` | Schema-validated draft. It still requires learner review. |
| `validation` | Coverage and consistency result. Claim verification remains bounded by the available evidence. |
| `complete` | Successful terminal event. Client may retain the result as a draft. |
| `failure` | Terminal event with a stable code and `recoverable`. Any streamed text remains partial. |

Authentication, invalid requests, duplicate IDs and rate limits detected before stream start return an HTTP error JSON body. A dropped connection without a terminal event is incomplete. The gateway may switch to the eligible free fallback only before publishing provider text. It never turns a token-limit stop or provider error into a successful completion.

## Local approval and scheduling contract

The Electron student backend owns approved course state. Frontend integration should pass validated module content through the local IPC approval action before persistence and display structural validation separately from human educational approval. Session timing is recorded only when the frontend sends an explicit lesson timing action while its window is focused.

| Student preload API | Use |
|---|---|
| `study.action('status')` | Read `gatewayAvailable`, `hostedEmailAvailable` and `gatewayAuthenticated`. |
| `study.action('gateway-check')` | Probe transport and authentication without sending student data. |
| `study.action('gateway-email', { email, password, link: true })` | Sign in to configured Neon Auth, verify the JWT through the gateway and link to the unlocked profile. |
| `study.action('gateway-google', { link: true })` | Open the system browser for Google and verify the resulting Neon identity in the desktop main process. |
| `study.action('gateway-google-cancel')` | Cancel the current Google sign-in attempt for the unlocked profile. |
| `study.action('gateway-session', { token })` | Verify a loopback development credential in an unpackaged checkout. Packaged builds use managed sign-in. Pass `null` to sign out in either build. Local profile lock clears the session. |
| `study.onGatewayEvent(listener)` | Subscribe to v1 events for the active request. The return value unsubscribes. |
| `study.gateway(envelope, { threadId }?)` | Begin one reviewed v1 request. For chat, pass a local `threadId` to persist a verified completed reply. The gateway never receives the thread ID. Transport exceptions are incomplete responses. |
| `study.stopGateway()` | Abort the active request. |
| `study.action('gateway-approve-module', { approve: true, courseId?, minutes, outline, module, sources })` | Namespace a generated module into the open profile. The first approval creates the course; subsequent approvals specify the local course ID. Prerequisites must already be approved. Lesson IDs and progress remain stable. |
| `study.action('gateway-open-source', { courseId, lessonId, sourceId })` | Opens an approved lesson citation in the default browser. |
| `study.action('study-timing', { courseId, lessonId, event })` | Use `start` on entry, `heartbeat` about every 15 seconds during reading, and `stop` on exit. The main process ignores long gaps and inactive windows. |
| `study.action('progress', { courseId, lessonId, field: 'timing-feedback', value })` | Accepts `more-time`, `less-time`, or `about-right`. |

An approved course may contain `gatewayOutline`, `gatewayModules`, and `gatewayEvidence`. Evidence is keyed by the local lesson ID. The source label and exact excerpt accompany each citation. Keep the draft and evidence on the device between operations.

## Local development

Packaged StudyPilot uses the production gateway at `https://ask-pip.vercel.app/api/v1/inference` and the public Neon Auth endpoints bundled with the app. Connect to online study through StudyPilot sign-in. Downloaded lessons and local learner profiles work offline.

For unpackaged development, set `STUDYPILOT_GATEWAY_MODE=development` and run `node --env-file-if-exists=.env.local server/gateway/dev.mjs` under `webchat`. Launch Electron with `STUDYPILOT_GATEWAY_URL=http://127.0.0.1:3015/api/v1/inference` and `STUDYPILOT_NEON_AUTH_URL` set to the separate development Auth base URL. `STUDYPILOT_AUTH_ORIGIN` defaults to `http://localhost:3000`. Desktop development requests are restricted to loopback and production learner tokens are rejected on this path. Keep provider keys in the gateway process. The development gateway accepts a verified development Neon JWT or a separate high-entropy development token.

### Google desktop sign-in

Open an encrypted local profile, select **Connect AI**, approve linking the hosted account, and select **Continue with Google**. Use a Google account authorized by the configured consent screen. Electron listens on an ephemeral `127.0.0.1` port for up to three minutes. The development Neon Auth branch needs **Allow Localhost** enabled for this loopback origin. The Google OAuth app uses the provider callback URI shown by Neon for that branch. The loopback URL is the application return address. [Neon trusted-domain guide](https://neon.com/docs/auth/guides/configure-domains)

The system browser returns a Neon one-time verifier and the attempt's random state. The main process validates both the callback and its lifetime, then exchanges the verifier over HTTPS with the Neon challenge cookie kept in memory. The resulting session is used for gateway authentication. Profile linking uses the gateway's verified account identifier, with a different linked account rejected. Lock or restart clears the main-process session. The local profile keeps its original passphrase and learning data.

The Preview gateway uses the existing `NEON_AUTH_URL`, `NEON_AUTH_JWKS_URL`, `NEON_DATABASE_URL`, and `STUDYPILOT_QUOTA_SUBJECT_KEY` configuration and access policy. Google requires no Preview callback route or Google secret in the app. For a desktop development smoke, use the loopback gateway. Preview deployment protection remains a separate access boundary.

### Browser session transport

The browser posts the same public-only envelope to /api/web-auth?action=inference. This keeps the existing scoped HttpOnly session cookie on its auth path. The server validates the exact request origin and checks the current Neon session. Its verified issuer and subject use the same reservation identity as the desktop JWT route. The browser receives a gateway event stream. It does not receive the session token, provider key or desktop JWT. Guests can import, search, practice recall and draft courses locally.

The web chat and suggested study approach send only the question shown in review. An online outline sends the reviewed topic and experience level, then fills the local syllabus editor. The existing draft approval and source selection still apply. Imported notes and prior dialogue are excluded from these public requests. Hosted module and assessment generation are still available through the existing desktop gateway flow.
