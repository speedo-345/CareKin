# Familiar Play — Architecture, Docker & Deployment Guide

## 1. Tech Stack (Not React Native)

Familiar Play is a **dependency-free Vanilla JavaScript ES Modules Progressive Web App (PWA)** — not React Native, Expo, or React.

- **UI & Markup**: Native DOM manipulation (`src/ui/render.mjs`, `src/ui/*.mjs`), `index.html`, and CSS (`src/ui/styles.css`).
- **Offline Storage**: Browser **IndexedDB** (`src/data/database.mjs`, schema v3) storing routines, recorded clips, caregiver onboarding profile, activity summaries, and clinician follow-up notes locally on the device.
- **Voice & Audio**: Browser **Web Speech API** (`SpeechRecognition` / `speechSynthesis`), **MediaDevices / MediaRecorder**, and **Web Audio** (`src/audio/turns.mjs`).
- **Offline App Shell**: **Service Worker** (`sw.mjs` -> `src/offline/shell.mjs`) + **Web App Manifest** (`manifest.webmanifest`) so the app installs on Android/desktop Home Screens and works offline.
- **Runtime Server**: Built-in Node.js static HTTP server (`scripts/serve.mjs`) with zero third-party npm packages (`dependencies: {}`).

If an Android Play Store / sideloadable `.apk` wrapper is needed later, wrap the deployed HTTPS URL using **Trusted Web Activity (TWA / Bubblewrap)** or wrap the static files with **Capacitor** — no React Native rewrite is required.

## 2. Why HTTPS Matters for Deployment

Browsers restrict the following APIs to **secure contexts (`https://` or `http://localhost`)**:

- `navigator.mediaDevices.getUserMedia` (family voice recording)
- `SpeechRecognition` / live voice turns
- `ServiceWorker` registration (offline mode & PWA installation)

Deploying over plain `http://<server-ip>:8000` will load the screens, but browsers will block recording and offline installation. Always terminate **TLS (HTTPS)** in front of the container (e.g., via the included Caddy profile, Cloudflare, Nginx, Render, Railway, or Fly.io).

## 3. Running with Docker

### Local / PaaS Single Container (HTTP on port 8000)

\`\`\`bash
docker build -t familiar-play .
docker run -d --name familiar-play -p 8000:8000 familiar-play
\`\`\`

Or with Docker Compose:

\`\`\`bash
docker compose up -d --build
\`\`\`

Verify container health:

\`\`\`bash
curl http://localhost:8000/healthz
# {"ok":true}
\`\`\`

### Production VM with Automatic HTTPS (Let's Encrypt via Caddy)

Point your domain's DNS `A` record at the server and run:

\`\`\`bash
DOMAIN=play.yourdomain.com docker compose --profile tls up -d --build
\`\`\`

Caddy automatically obtains TLS certificates on ports `80` / `443` and proxies HTTPS traffic to `familiar-play:8000`.
