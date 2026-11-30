# Release checklist and evidence log

## Verified Codex integration run

29 November 2026, Windows, Node 24.21.0 and headless Chrome. Every browser run used a fresh temporary profile, synthetic microphone input and the local demo server.

### Automated checks

All 120 Node tests passed with zero skips. The content validator passed all 145 checks. Fake recognition turns exercised a pause within an answer, an accepted paraphrase, repeat, uncertainty, silence, stop and stale callbacks. Use `npm test` and `npm run validate` to repeat these checks.

### Browser checks

A caregiver-flow simulation shortened the gardening activity to one round, previewed it and saved a new activity. It recorded, previewed and approved two synthetic clips and configured a daily reminder. After Chrome disabled the network, the app reopened into the due invitation. Repeat played the stored invitation, Hint played the stored cue, both object pictures loaded at a 360 CSS pixel viewport, and choosing the highlighted object finished the activity. The summary survived reload exactly once. Voice-profile deletion survived a second offline reload, and confirmed clear returned the player home.

A second browser database exercised an actual aborted replacement write, reopened the prior blob, detached a recording after its caption changed, raced two invitation claims and snoozed across midnight and reload. Only one claim won.

With the server running, use `node contracts/browser-check.mjs http://127.0.0.1:8000` to repeat the browser walkthrough on Node 24. On other installations set `CHROME_PATH` to a Chromium executable.

### Human checks still pending

Physical-device voice spike: **0 of 5 actual turns recorded**. English text is enabled. Microphone permissions, local recognition, pause tolerance, speaker audibility and family-voice preference need verification on the intended device. Assamese remains a draft outside the selector. A caregiver has yet to try setup uncoached or say whether they would make another activity. The checklist below is for those human observations.

## Physical-device run environment

| Field | Value |
|---|---|
| Date | _(fill in)_ |
| Tester | _(fill in)_ |
| OS | _(fill in)_ |
| Browser | _(fill in)_ |
| Device | _(fill in — physical / emulator / name / model)_ |
| Node version | _(fill in: `node --version`)_ |
| App served from | _(localhost:8000 / HTTPS)_ |
| Network during test | _(online / airplane mode)_ |

---

## How to run all automated tests

\`\`\`powershell
npm test
\`\`\`

Expected output format: Node built-in test runner with TAP-compatible output.
The integration run above records the latest executed checks.

---

## Automated test results

| Suite | Pass | Fail | Pending | Notes |
|---|---|---|---|---|
| `tests/content.test.mjs` | — | — | — | _(fill in)_ |
| `tests/session.test.mjs` | — | — | — | _(fill in)_ |
| `tests/schedule.test.mjs` | — | — | — | _(fill in)_ |
| `tests/clips.test.mjs` | — | — | — | _(fill in)_ |

---

## Browser / device checklist results

Copy items from `tests/browser-checklist.md` and mark each one below once
tested. Only mark **pass** when a human tester performed the check on the
identified device.

| ID | Description | Tester | Date | Result | Notes |
|---|---|---|---|---|---|
| AUD-01 | Audio plays after user gesture | | | pending | |
| AUD-02 | Mic permission dialog on first listen | | | pending | |
| AUD-03 | Mic denied → touch play still works | | | pending | |
| SPK-01 | Ordinary spoken answer | | | pending | |
| SPK-02 | Paraphrase triggers clarify prompt | | | pending | |
| SPK-03 | Repeat command re-plays prompt | | | pending | |
| SPK-04 | Unclear response stays on round | | | pending | |
| SPK-05 | Stop ends session | | | pending | |
| INV-01 | Invitation appears at scheduled time | | | pending | |
| INV-02 | Later snoozes 10 minutes | | | pending | |
| INV-03 | Not today dismisses for day | | | pending | |
| INV-04 | Missed time shows silent message | | | pending | |
| INV-05 | Deferred during active round | | | pending | |
| OFF-01 | Reload in airplane mode succeeds | | | pending | |
| OFF-02 | Full round offline (touch + audio) | | | pending | |
| OFF-03 | Summary correct after offline round | | | pending | |
| OFF-04 | Delete offline; reload confirms | | | pending | |
| CAR-01 | Uncoached caregiver completes setup | | | pending | |
| CAR-02 | Choice wording update reflected | | | pending | |
| CAR-03 | Clip replacement works | | | pending | |
| CAR-04 | Profile delete clears all links | | | pending | |
| CAR-05 | Clear all personal content | | | pending | |
| A11Y-01 | 360 px: no horizontal scroll | | | pending | |
| A11Y-02 | 200% zoom: actions not clipped | | | pending | |
| A11Y-03 | Keyboard-only navigation | | | pending | |
| A11Y-04 | Focus stable on REPEAT | | | pending | |
| A11Y-05 | Captions visible by default | | | pending | |
| A11Y-06 | 48 px minimum touch targets | | | pending | |
| PRV-01 | Zero-credentials local demo | | | pending | |
| PRV-02 | External consent before cloud speech | | | pending | |
| PRV-03 | Summary has no recordings/transcripts | | | pending | |
| LOC-01 | Assamese absent from selector | | | pending | |
| LOC-02 | English locale full round | | | pending | |
| LOC-03 | Disclosed support accurate | | | pending | |

---

## Evidence standard

A synthetic event injected by a test script does **not** count as device
verification. Checklist items require the tester's name, device identifier and
the date of the test.

---

## Demo walkthrough (Step 17)

Walk through the following path and record each step as pass / fail / not-tested.

1. **Setup** — Caregiver creates the gardening routine and records a voice clip.
2. **Schedule** — Caregiver sets the daily invitation time.
3. **Invite** — Invitation appears at the scheduled time; player chooses Play.
4. **Play** — Player completes a round with recorded clip.
5. **Hint** — Player requests a hint; recorded cue plays.
6. **End** — Player finishes; summary shows correct counts.
7. **Reload** — App is reloaded; completed summary is shown exactly once.
8. **Delete** — Caregiver deletes the profile; reload confirms deletion.
9. **Offline** — Repeat steps 3–7 in airplane mode after prior online load.

| Step | Result | Notes |
|---|---|---|
| 1. Setup | pending | |
| 2. Schedule | pending | |
| 3. Invite | pending | |
| 4. Play | pending | |
| 5. Hint | pending | |
| 6. End | pending | |
| 7. Reload | pending | |
| 8. Delete | pending | |
| 9. Offline | pending | |

---

## Known failures and gaps

_(List any failing tests, unsupported features or unverified items here before
freezing the demo.)_

| ID | Description | Severity | Reproduction |
|---|---|---|---|
| — | _(none recorded yet)_ | — | — |

---

## Supported locales

| Locale | Text | Recorded voice | Live recognition | Status |
|---|---|---|---|---|
| en | ✓ reviewed | ✗ no clips yet | ✗ not tested | available for demo |
| as | ✗ draft | ✗ no clips | ✗ not tested | blocked from selector |
