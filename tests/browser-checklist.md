# Browser / Device Checklist

Items in this file require a human tester on a real device (or identified emulator).
They cannot be verified by Node tests alone. Record results in `tests/RELEASE.md`.

**Format:** `[ ] ITEM-ID — description — tester — date — pass/fail/pending`

---

## Audio unlock (F06)

- [ ] AUD-01 — After an explicit user gesture (tap "Play"), audio plays without
  error on the target device.
- [ ] AUD-02 — Microphone permission dialog appears on first START_LISTEN if the
  browser has not previously granted access.
- [ ] AUD-03 — Denying microphone still allows touch-based play and shows
  "Audio unavailable" label correctly.

## Five physical-device speech turns (F06)

Each turn must be performed by a human speaker, not injected via automation.

- [ ] SPK-01 — Ordinary answer (correct choice, spoken naturally).
- [ ] SPK-02 — Supported paraphrase (alias not in aliases list but semantically
  equivalent; system should request clarification, not force advance).
- [ ] SPK-03 — Repeat command ("say that again") re-plays prompt without
  advancing roundIndex.
- [ ] SPK-04 — Unclear response — system stays on the same round and shows
  the clarify prompt.
- [ ] SPK-05 — Stop command ends the session and transitions to summary.

## Invitation flow (F07)

- [ ] INV-01 — At the scheduled time, the invitation card appears (not replayed
  if the app reloads within the same minute).
- [ ] INV-02 — "Later" defers the card by 10 minutes; it reappears.
- [ ] INV-03 — "Not today" dismisses the card; it does not reappear for the
  rest of the day.
- [ ] INV-04 — Opening the app after a missed scheduled time shows the silent
  missed-invitation message.
- [ ] INV-05 — Invitation is deferred while a round is active; it reappears
  after the session ends.

## Offline and persistence (F09)

- [ ] OFF-01 — After first online load, switch to airplane mode. Reload the app.
  Content and stored clips are available without network.
- [ ] OFF-02 — Play one round offline (touch input, stored audio plays, captions
  shown).
- [ ] OFF-03 — After offline session, finish round. Summary is shown with correct
  counts.
- [ ] OFF-04 — Delete profile offline. Reload confirms deletion.

## Caregiver setup flow (F01, F02)

- [ ] CAR-01 — An uncoached caregiver creates a routine, records a clip and
  schedules an invitation without assistance. Record time and hesitations.
- [ ] CAR-02 — Caregiver changes the second choice wording. Preview reflects the
  new wording. Next session uses updated wording.
- [ ] CAR-03 — Caregiver replaces a recording. The old clip is removed; new clip
  plays on the next invite.
- [ ] CAR-04 — Caregiver deletes the voice profile. All audio links clear,
  including scheduled playback.
- [ ] CAR-05 — Caregiver clears all personal content via the confirmation dialog.
  Reload shows no routines or clips.

## Accessibility at 360 CSS px and 200% zoom (F11)

- [ ] A11Y-01 — At 360 CSS px wide, every player action is reachable without
  horizontal scrolling.
- [ ] A11Y-02 — At 200% browser zoom, primary actions are not clipped.
- [ ] A11Y-03 — Keyboard-only navigation: tab order covers all player controls;
  Enter/Space activates focused button.
- [ ] A11Y-04 — Focus moves to the new prompt after navigation and stays stable
  on REPEAT.
- [ ] A11Y-05 — Captions are visible alongside audio by default (not hidden
  behind a toggle).
- [ ] A11Y-06 — All player touch targets are at least 48 CSS px.

## Privacy (F12)

- [ ] PRV-01 — Default local demo operates with zero external API credentials.
- [ ] PRV-02 — External transcription consent prompt appears before any speech
  is sent to the cloud. Denying still allows full gameplay.
- [ ] PRV-03 — Session summary does not contain audio files or transcripts.

## Locale selector (F10)

- [ ] LOC-01 — Assamese locale does not appear in the demo selector while
  `reviewed.text` is false.
- [ ] LOC-02 — English locale is selectable and launches a full round.
- [ ] LOC-03 — Disclosed support matches actual device capabilities (text ✓,
  recorded playback: requires recording, live recognition: requires testing).
