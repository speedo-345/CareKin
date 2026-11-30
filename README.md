# Familiar Play

Working title for SIH26003. A person living with dementia can choose a short game about
something they enjoy and hear an invitation or hint recorded by someone they know. A
caregiver can schedule that same invitation. The two-day deliverable is one complete
game on one device.

Read [the SRS](docs/SRS.md) first, then the [18-step build plan](docs/BUILD.md).
The integration contract lives in [contracts/README.md](contracts/README.md).
Owner briefs: [Antigravity](docs/ANTIGRAVITY.md), [Kiro](docs/KIRO.md).

## Ownership

| Area | Owner | Path |
|---|---|---|
| Contract, state, audio, storage, integration | Codex | `contracts/`, `src/core/`, `src/data/`, `src/audio/`, `src/offline/`, `src/app.mjs`, `sw.mjs` |
| Interface | Antigravity | `index.html`, `src/ui/` |
| Content, tests, packaging | Kiro | `content/`, `tests/`, `scripts/` |

## Quick start

\`\`\`powershell
npm test          # run the Node regression suite
npm run serve     # serve the app at http://localhost:8000
\`\`\`

Serve from localhost or HTTPS only; browsers require a secure context for the
microphone. See `tests/RELEASE.md` for the demo runbook and current evidence status.

## Start with Docker Compose

Run `docker compose up --build` and open [CareKin](http://localhost:8000). The local demo starts without an environment file or API keys and uses a local development data store. The hosted Render deployment uses its separate production MongoDB configuration.
