# StudyPilot v1.0.0

First versioned portable desktop preview of StudyPilot. Carryleaf main remains unchanged.

- Native local course workspace, scoped file discovery, PDF/DOCX extraction, note drafts and approved edits.
- Original animated 3D Pip, customizable accessories, multilingual progress-guided dialogue and optional local speech.
- Explicitly reviewed hosted AI requests, tool proposals requiring student approval, and local or hosted numeric study planning.
- Hardened folder identity, hardlink rejection, secret backstops for both desktop and legacy console, request lifecycle and local service startup.

## Installation
Extract the entire Windows x64 ZIP and open StudyPilot.exe. The portable app bundles Python and PDF extraction. No model weights are installed. This is an unsigned preview; verify the SHA-256 before running it.

## Known limits
The temporary shared model worker expires December 31, 2026; configure a compatible HTTPS worker to continue AI inference. Local study tools still work independently. Provider-side prompt handling is outside this app's control; avoid sending personal data. This has not undergone independent security review. Local file checks are defense-in-depth, not a hardened filesystem sandbox against hostile concurrent local processes. Full web search needs a Brave API key. Windows release builds from the CI workflow are published only after the packaged native smoke test passes.

A dedicated Fly Sprite is configured separately from the portable desktop package.
See [the inference worker](../hosted/sprite-worker/README.md) for deployment,
budget and access configuration. Never bundle the service access token.
