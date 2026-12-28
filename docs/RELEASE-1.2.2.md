# StudyPilot 1.2.2

This release packages the established public StudyPilot implementation for Windows x64. The repository contains the source for offline course creation, study planning, local document study, learner-controlled memory, encrypted desktop profiles, and Pip customization.

## Reproduce the offline builds

Use Git for Windows, Node.js 24 x64, and Python 3.13 x64. From a clean checkout, run:

```powershell
npm ci
npm ci --prefix webchat
npm run build:renderer
npm --prefix webchat run build
npm test
npm --prefix webchat test
python -m unittest -q
```

Serve the built website on loopback with `python -m http.server 8080 --bind 127.0.0.1 --directory webchat/public`. Install `pypdf==6.21.4` in the Python environment used for Windows packaging. The Windows workflow and `desktop/package_windows.py` specify the pinned Electron and embedded Python archives, hashes, exact commit and matching tag. The portable ZIP contains an unsigned executable. Extract the entire folder before launching.

## Hosted service dependencies

Offline learning runs without an account or provider credentials. Hosted Google sign-in uses Neon Auth and Google's OAuth service. Optional account synchronization uses Neon, and hosted inference requires the configured gateway, provider credentials and quota controls. Cloudflare AI Gateway and provider settings are server-side. The deployed service operator manages those credentials and spending limits. Use `webchat/.env.example` for configuration names and the documented local fixtures for reproducible checks. User review and approval govern what the hosted service receives.
