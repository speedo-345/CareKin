# Familiar Play QA results

Date: 2026-11-30  
Environment: Windows (`v24.21.0` Node.js, headless Google Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe` served by `scripts/serve.mjs`)  
Audio & speech note: Automated browser walkthroughs ran with headless Chrome synthetic media (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`), a generated 16 kHz noisy speech+noise WAV capture (`--use-file-for-fake-audio-capture`), Web Audio / speech-synthesis stubs, and injected `SpeechRecognition` mocks. Live human microphone recognition, acoustic speaker playback, and OS handoff targets (`tel:`, `sms:`, `https://wa.me/`) remain outstanding on physical target devices.

## Find It or Do It

Result: **PASS (automated headless Chrome + Node integration & unit checks)**  
Verified via automated browser walkthrough (`qa_browser.mjs`, `full_browser_integration.mjs`, `contracts/browser-check.mjs --games`) and unit/integration suites (`tests/sos-report.test.mjs`, `tests/full-integration.test.mjs`):

- **Elder activity picker & primary launch**: `#fp-home-activity` on `home` lists `Find It or Do It` (`zz-find-or-do`). Selecting it and activating `PLAY` opens `Find It or Do It` (`taskGame`).
- **Caregiver schedule picker & live rollover**: `#fp-schedule-routine` lists `Find It or Do It` (`zz-find-or-do`). Scheduling `localTime` for the next local minute, returning to `home`, unlocking audio via `START_LISTEN`, and keeping the page visible caused `tick()` to automatically open the `invitation` screen at the scheduled minute (`01:25`), naming `Find It or Do It`.
- **Later, Help, Skip, and Done (self-reported)**:
  - `LATER` at the scheduled `invitation` defers playback cleanly back to `home`.
  - `HELP` / `choice:task-help` displays the inline clue (`.fp-hint-box`) without offering `SHOW` (`Show me` is omitted on `zz-find-or-do`), and completing via `choice:task-done` records `selfReported: true`, `result: 'assisted'`.
  - `SKIP` records `selfReported: true`, `result: 'skipped'`.
  - Completing directly via `choice:task-done` records `selfReported: true`, `result: 'independent'`.
- **Microphone denial**: Blocking `SpeechRecognition.start()` with `not-allowed` transitions `audioState` to `unavailable` (`Audio unavailable`), while touch controls (`choice:task-done`) still finish the round cleanly.
- **Persistence & independent difficulty**: After `Page.reload`, saved summaries and `settings.taskProgress` persist in IndexedDB. Two independent completions move `settings.taskProgress.level` from `0 -> 1`, and two assisted completions move it back from `1 -> 0`, leaving `settings.familyProgress.level` unchanged (`0`).

### Defects found and resolved during QA

1. **Elder activity picker and primary `PLAY` missing from `home` (fixed)**:
   - *Before fix*: `makeView` (`src/core/view.mjs`) omitted `'PLAY'`, `'LATER'`, and `'SELECT_ROUTINE'` from `home` actions.
   - *Fix*: Restored `'PLAY'`, `'LATER'`, and `'SELECT_ROUTINE'` on `home` in `src/core/view.mjs` and wired `SELECT_ROUTINE` / `PLAY` on `home` in `src/ui/player-screens.mjs`.
2. **Unreviewed locale leaked into `view.locale` (fixed)**:
   - *Before fix*: `makeView` (`src/core/view.mjs`) read `snapshot.settings.profile?.locale` before `model.locale`, setting `lang="as"` / `'as-IN'` even though `app.mjs` gated out unreviewed `as` strings to `'en'`.
   - *Fix*: Changed `makeView` to prefer `model.locale || snapshot.settings.profile?.locale || routine.locale`.
3. **Caregiver Overview clip counter & draft slot staleness / routine dropdown refresh (fixed)**:
   - *Before fix*: `buildOverviewCards` in `src/ui/caregiver-screen.mjs` checked nonexistent `view.data.clips` instead of `view.data.clipSlots` (always displaying `0 voice clip(s)`); `deriveClipSlots` ignored unsaved draft wording edits when `view.data.clipSlots` existed; and `#fp-routine-select` / `#fp-schedule-routine` options were not refreshed in `updateInPlace`.
   - *Fix*: Updated `src/ui/caregiver-screen.mjs` (`buildOverviewCards`, `deriveClipSlots`, `buildRoundPreviewPanel`, and `updateInPlace`).

## Full features, all games & noisy voice QA

Result: **PASS for all 4 wired games; 1 pending module + 2 preference metadata gaps documented**

- **Working end-to-end (Chrome + Node integration)**:
  1. **Familiar Activity Rounds** (4 seed English activities + Caregiver-authored routines): choice/hint/repeat/show/skip/pause/resume/finish, 2 helped rounds -> `"Start this round with a hint?"`, 2 misses -> target reveal, Caregiver duplicate validation, live preview, clip recording/approval/stale-caption invalidation, scheduled snooze & reload.
  2. **Find It or Do It** (`zz-find-or-do`): verified end-to-end above.
  3. **Who’s This?** (`family-photos`): photo setup via both Caregiver Dashboard (`caregiver-whos-this.mjs`) and `familySetup` (`family-editor.mjs`), unlock at 2+ people, difficulty scaling (`2 -> 3 -> 4` choices and back down).
  4. **Whose Voice?** (`family-voices`): voice setup (`voiceSetup`) capturing noisy WAV recordings via `MediaRecorder` for 2 speakers with consent + preview + save, playing speaker clips in-round, difficulty & summary persistence.
- **Voice detection under noise (`tests/voice-noise.test.mjs`)**:
  - Multi-pause fragmented speech (`onresult -> onend -> onresult -> finish()`), punctuation/casing jitter, spoken framing (`"I would use ..."`, `"I think it is ..."`), confidence threshold (`0.65` passes, `< 0.65` rejected), dual-choice room chatter / negation (`"not the watering can"`, `"watering can or basket"`), interim-only noise bursts (`UNKNOWN`), stale post-navigation callbacks (ignored), and Game 2 `"help me"` vs. SOS separation all work safely.
  - Strict/framed noisy utterances benchmarked **3/8** matched directly; natural hesitation fillers (`"um watering can"`, `"uh the little watering can"`), conversational prefixes (`"yes the watering can please"`), hedging (`"maybe my basket"`), and trailing room chatter (`"the watering can is on the shelf"`) safely resolved to **`UNKNOWN`** (`5/8`) without mis-selecting the wrong option.
- **Known pending / partial scope (non-crashing, left per ownership)**:
  - **Pending Game (`zz-next-step` / *What Comes Next?*)**: `src/core/sequence-game.mjs` runs in isolation (`sequenceRound`), and `src/data/database.mjs` intentionally filters it from `snapshot().routines`; it is not yet wired into `src/app.mjs` or the UI.
  - **Onboarding accommodations**: `visionSupport` (`extra_large`, `high_contrast`) and `hearingSupport` (`captions_first`) actively apply CSS classes in `src/ui/render.mjs`, and `startingLevel` maps to progress levels `0–2` in `src/data/database.mjs`. `hearingSupport: 'loud_clear'` and `promptingLevel: 'start_with_hint'` are stored in the caregiver profile but not yet consumed by `src/audio/turns.mjs` or `src/app.mjs`.
  - **Locale selector**: `content/as.json` has `reviewed.text: false` and remains gated out per F10.

## SOS & Doctor report QA

- **SOS**: Large SOS strip across `home`, `invitation`, `round`, `paused`, `summary`; missing-contact guidance focuses `#fp-ob-sos-phone`; `saveProfile` & `normalizeSosPhone` block invalid numbers; `tel:`, `sms:?body=`, and `https://wa.me/...` expose honest disclosures (including offline WhatsApp warning); `CANCEL_SOS` restores an active round without loss.
- **Doctor Report**: Connected via `buildDoctorReportData` (`isPreview: false`, `caregiverAuthorized: true`), filtering cleanly across `7d`/`14d`/`30d` and custom date range, tracking `independent`, `assisted`, `skipped`, `stopped`, and `selfReported` counts, persisting clinician-authored follow-up notes in IndexedDB v3 (`notes` store) across offline reloads, with `src/ui/preview.html` clearly labeled `Sample report preview`.

## Regression & Docker readiness checks

Latest post-edit runs:

- **Syntax check** (`node --check` on modified `.mjs` modules & `scripts/serve.mjs`): **passed** (exit `0`).
- **Node test suite** (`node --test tests/*.test.mjs`): **157 passed, 0 failed** (29 suites, including `tests/voice-noise.test.mjs`, `tests/full-integration.test.mjs`, and `tests/sos-report.test.mjs`).
- **Content validation** (`node scripts/validate-content.mjs`): **205 passed, 0 failed**.
- **Core & games Chrome contracts**: `contracts/browser-check.mjs` (**7/7 passed**) and `contracts/browser-check.mjs --games` (**4/4 passed**).
- **Full Chrome integration & QA walkthroughs**: `full_browser_integration.mjs` (with noisy WAV `MediaRecorder` capture, all 4 games, Caregiver tabs, adaptation, History, Report, Clear Data) **passed**; `qa_browser.mjs` (SOS, Game 2 live minute rollover at `01:25`, Doctor Report, offline SW reload v13, `360x740` zero horizontal overflow with `>= 48px` targets, `preview.html`) **passed**.
- **Docker/Deployment server probe** (`scripts/serve.mjs --host 0.0.0.0 --port 8126`): `/healthz` (`200` `{"ok":true}`), `/manifest.webmanifest` (`200`), `/sw.mjs` (`200`, `Cache-Control: no-cache`), traversal & dotfile blocking (`403`) **passed**. *(Docker CLI was not installed on this Windows host, so `Dockerfile` / `docker-compose.yml` image build needs execution on the target Docker host.)*

### Kiro localization handoff notes

New SOS and Doctor Report UI strings and voice command fallbacks include English defaults in `src/ui/strings.mjs` and `src/app.mjs` (`SOS_COMMAND_FALLBACKS`: `SOS`, `CANCEL_SOS`, `SOS_CALL`, `SOS_SMS`, `SOS_WHATSAPP`) without overlapping `HINT` (`"help"`, `"help me"`).

### Outstanding physical-device & deployment checks

- Run `docker compose up -d --build` (with TLS / `DOMAIN=... docker compose --profile tls up -d --build` on a domain) on a host with Docker installed.
- Verify live `SpeechRecognition` and `speechSynthesis` pacing on target Android/iOS browsers over HTTPS.
- Verify native `tel:`, `sms:?body=`, and `https://wa.me/...` handoff on a physical phone with SIM and WhatsApp installed.

---

## P0/P1 UI, Keyboard, Zoom & End-to-End QA Pass (2026-11-30)

Scope: UI audit, P0 keyboard/focus/validation/recording/responsive fixes (`src/ui/**`), natural-language & accessibility regressions (`tests/intent.test.mjs`, `tests/ui-qa-regressions.test.mjs`), live server/auth/doctor portal verification (`scripts/serve.mjs`, `server/*`, `doctor.html`), and Codex handoff preparation.

### Defects found and fixed in UI (`src/ui/**`)

1. **Focus dropped on `Speak answer` (`START_LISTEN` <-> `FINISH_SPEAKING`) toggle**:
   - *Fix*: Added `FOCUS_SWAP_FALLBACKS` in `src/ui/render.mjs` so keyboard focus tracks across `action:START_LISTEN` <-> `action:FINISH_SPEAKING` <-> `action:ENABLE_SPEECH` and `action:CLEAR_DATA` <-> `action:CONFIRM_CLEAR` rerenders instead of falling back to `<body>`.
2. **`voiceSetup` wiped typed speaker name, consent checkbox, and focus during rerender**:
   - *Fix*: Updated `buildPlayerScreen` (`case 'voiceSetup'`) in `src/ui/player-screens.mjs` to persist `voiceSetupDraft`, validate blanks/unchecked consent inline (`aria-invalid` + focus), show an empty-state message when 0 samples exist, include `createAudioPanel`, and assign `focusId` to all buttons.
3. **768 px tablet horizontal overflow at 200% zoom**:
   - *Fix*: In `src/ui/styles.css`, updated `.fp-dashboard-sidebar` (`min-width: 0; max-width: 100%`) and `@media (max-width: 900px)` (`grid-template-columns: minmax(0, 1fr)`, wrapping `.fp-side-nav`, wrapping `.fp-nav-link span`) so 360 px, 768 px, and 1280 px viewports fit at 200% zoom with zero horizontal overflow.
4. **Password Caps Lock warning, `Enter` form submit & Caregiver/Family keyboard focus**:
   - *Fix*: Added `attachCapsLockHint` (`getModifierState('CapsLock')`) and `el(..., { hidden: true })` boolean handling in `src/ui/components.mjs`; attached Caps Lock alerts + `Enter` submit to Caregiver Auth (`src/ui/caregiver-access.mjs`) and Doctor Portal (`src/ui/doctor-portal.mjs`); added `Home`/`End` keyboard navigation to Caregiver tabs, inline `HH:MM` validation on Schedule & Tasks, `draftTasks`/`draftReport` reset on `CONFIRM_CLEAR`, focus restoration on Add/Remove medication/task/clip buttons, `#fp-games-heading`/`#fp-recent-heading` destination focus on Home nav clicks, `familySetup` loading/empty/validation states, and removed all-caps eyebrow/hint text (`src/ui/player-screens.mjs`, `src/ui/caregiver-onboarding.mjs`, `src/ui/caregiver-screen.mjs`, `src/ui/family-editor.mjs`, `src/ui/styles.css`).
5. **Audio UI refinements (`P1`)**:
   - *Fix*: Exposed browser microphone permission status pills (`Mic allowed` / `Mic blocked` / `Mic ready (asks once)`) and spoken-unavailable reassurance copy in `src/ui/components.mjs`, `data.liveTranscript` caption slot readiness, silent missed-reminder badge in `renderInvitation`, and F12 Wake-phrase disclosure in `src/ui/caregiver-screen.mjs`.

### Verification summary (post-edit runs)

| Category | Check | Result |
|---|---|---|
| Automated (Node) | `npm.cmd test` (`node --test tests/*.test.mjs`) | **173 passed, 0 failed** across 32 suites |
| Automated (Node) | `npm.cmd run validate` (`scripts/validate-content.mjs`) | **205 passed, 0 failed** |
| Automated (Node) | `node scripts/validate-fixtures.mjs` | **FAIL on Windows**: `ERR_UNSUPPORTED_ESM_URL_SCHEME` at line 48 (`await import(join(root, ...))` needs `pathToFileURL`) |
| Simulated Audio + Chrome | `node contracts/browser-check.mjs` (`--games`, `--report-print`) | **15/15 PASS** (8 core + 5 games + 2 report-print) against local `scripts/serve.mjs` |
| Simulated Audio + Chrome | Custom QA walkthrough (`360px`, `768px`, `1280px`, 200% zoom, Caps Lock, mic denial, tabs, `voiceSetup`) | **PASS** (0 horizontal overflow, >= 48 px targets, 0 runtime exceptions) |
| Simulated Live Server + Chrome | Auth bypass off (`403`), prod `503` without `MONGODB_URI`, Caregiver sync -> specific-doctor invite -> `/doctor.html` -> revoke (`403`), `Audio unavailable` -> `Enable browser speech` | **6/6 PASS** |
| Physical Device / Hardware | Live human microphone (`SPK-01`..`05`), hardware Caps Lock LED/IME, mobile iOS/Android speaker/push, Assamese native review, live MongoDB Atlas cluster | **PENDING** |

### Codex handoff blockers (shared files untouched in UI/QA pass)

| ID | Severity | Component / File | Summary & Required Action |
|---|---|---|---|
| `CDX-01` | Major | `src/audio/turns.mjs` (131–136), `src/app.mjs` (229–247), `src/core/view.mjs` | `listen()` sets `interimResults = true` but never emits interim/final heard text to `app.mjs`/`view.data.liveTranscript`. Forward interim + unrecognized text so `components.mjs` renders live heard captions. |
| `CDX-02` | Major | `src/core/activity-task.mjs` (105–119), `src/app.mjs` (154–170), `src/core/view.mjs` | `dueTaskReminder()` hardcodes `audible: true` even past `scheduledTime` and `app.mjs` calls `say()` unconditionally; match `reminders.mjs` silent missed-time rule (`audible` true only on scheduled minute / active snooze) and expose `taskLedger` in `view.data`. |
| `CDX-03` | Major | `src/app.mjs` (15–45), `src/audio/turns.mjs` (3–20), `content/en.json` | Add agreed natural-language aliases for `"today's schedule"`, `"next task"`, and `"go back"` / `"back home"` where destinations exist; document unsupported destinations like `"relaxation"`. |
| `CDX-04` | Minor | `src/app.mjs` (113–124), `src/audio/turns.mjs` (86–105) | `hearingSupport: 'loud_clear'` and `promptingLevel: 'start_with_hint'` are stored in profile but not yet consumed by `deviceSpeech()` rate/volume or `createSession()`. |
| `CDX-05` | Minor | `scripts/validate-fixtures.mjs` (line 48) | Wrap `join(root, "src/core/routine.mjs")` with `pathToFileURL(...)` (or use static import) so fixture validation runs on Windows. |
| `CDX-06` | Info | `server/db.mjs`, `.env`, `Dockerfile`, `docs/SRS.md` | Live MongoDB Atlas requires `.env` (`MONGODB_URI`, `AUTH_SESSION_SECRET`); `Dockerfile` needs `node_modules`, `doctor.html`, and `server/`; closed-app alarms & P2 feelings journal require Push/native wrapper + dedicated privacy/consent gate. |
