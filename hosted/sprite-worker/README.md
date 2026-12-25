# Dedicated StudyPilot inference worker

This directory contains an inference-only adaptation of the author's PocketAI_v3
backend at commit a9edada79720335bcc863f4b050a0a2897934143. Original models and
runtime versions are retained, and the model files are downloaded and verified
on the worker, not distributed with the desktop installer.

A token scoped to this service is required for generation. It is generated
only on the Sprite and kept out of source control, archives and public release
assets. Rate limits are six starts/minute, 36 starts/rolling day, two pending
requests, one resident model and a 192-token output cap. No prompts are stored
in the quota ledger. No course files or student database are installed.

## Budget and deployment

The intended Sprite is `studypilot-v1` (4 vCPUs, 8 GiB RAM, 12 GiB maximum disk,
30-second idle timeout). Verify the actual Fly free balance and expiry before
provisioning, check the $0.40 active spend cap, and do not create duplicate
workers. Cold storage costs are excluded from the Sprite cap. A cap is not
a promise of free service. No payment method is needed for the current
welcome-credit allocation; do not add one without explicit approval.

Use the authenticated Fly CLI to check status or configure the existing
worker. The app-level bearer is different from an organization token.

For a Windows desktop, run these commands in PowerShell from the extracted
StudyPilot folder (requires a Fly CLI authenticated to the owning account):

~~~powershell
$env:STUDYPILOT_MODEL_URL = "https://studypilot-v1-cakmy.sprites.app"
$env:STUDYPILOT_MODEL_TOKEN = (flyctl sprites exec -o personal -s studypilot-v1 --no-stdin --no-port-forward -- cat /home/sprite/studypilot/backend/state/access.token).Trim()
.\StudyPilot.exe
~~~

The token is loaded into the environment of the launched desktop process.
Do not print it, commit it, or include it in shared screenshots. Only token
holders can run inference when the route is published. Health metadata is
public. For a public hackathon demo, the portable app can fall back to the
previous approved public PocketAI demo while it remains available. This
does not make the private service publicly available.

Run offline unit checks from backend: `python -m unittest -v test_api` after
installing requirements.txt. Run smoke.py only on the deployed worker with
its service token accessible. A service is registered on port 8080 to wake
after idle. Setup installs the pinned upstream weights and llama.cpp runtime.
