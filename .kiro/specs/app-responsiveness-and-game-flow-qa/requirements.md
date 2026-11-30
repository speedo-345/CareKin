# Requirements Document

## Introduction

This document captures the QA and testing requirements for Familiar Play's app responsiveness and game flow. The scope covers: full routine completion and summary correctness; session-reducer edge cases; render correctness of `makeView`; the Who's This? family game; scheduler integration; error and degradation paths; bug cataloguing; and the evidence standard distinguishing simulated (Node) from physical-device verification.

The goal is to produce new test suites and an updated bug catalogue — not to fix any production defect in this phase. All bugs found during testing are recorded in `tests/RELEASE.md` only. No production code is changed. All new tests run in Node 24 (`npm test`) with no browser environment except where noted.

**Spec:** `app-responsiveness-and-game-flow-qa`
**Date:** 29 November 2026
**Node:** 24.21.0 · Windows
**Baseline:** 144/144 Node tests pass; content validator: 205 checks pass.
**Scope boundary:** Kiro owns `content/**`, `tests/**`, `scripts/**`. Codex owns `src/core`, `src/audio`, `src/data`, `src/app.mjs`. Antigravity owns `src/ui/**`.

---

## Goal

Add targeted Node test suites and browser-checklist entries that verify (a) full game completion and summary correctness, (b) session-reducer edge cases, (c) render correctness of `makeView`, (d) the Who's This? family game, (e) scheduler integration, and (f) error and degradation paths. Any defect found during this work is recorded in `tests/RELEASE.md` with ID, severity, reproduction steps, and owning team, **without applying any fix**. All new tests run in Node 24 (`npm test`) with no browser environment except where noted.

---

## Requirements

### 1. Game Completion Flow (SRS F03, F08)

**1.1** WHEN a session is created with a three-round routine and all three rounds are completed with correct CHOOSE events THEN the resulting state SHALL have `phase === 'summary'`, `outcome === 'finished'`, `attemptedRounds === 3`, and `hintsRequested` equal to the number of HINT events dispatched.

> Acceptance example: `THREE_ROUND_ROUTINE` played with one HINT in round 1 and clean choices in rounds 2–3 yields `{phase:'summary', outcome:'finished', attemptedRounds:3, hintsRequested:1}`.

**1.2** WHEN `app.mjs` saves a summary at session end THEN the saved object SHALL contain exactly the fields routineTitle (string matching the routine's title), localDate (YYYY-MM-DD string from `localDay`), attemptedRounds (number), hintsRequested (number), and outcome ('finished' or 'stopped').

> Acceptance example: a stub repository captures the object passed to `saveSummary`; assertion confirms all five fields are present and correctly typed.

**1.3** WHEN a summary is saved and the database is queried again THEN the summaries list SHALL contain exactly one entry with that session `id`; a second `saveSummary` call with the same `id` SHALL NOT create a duplicate.

> Acceptance example: call `saveSummary` twice with identical `{id:'s1', …}`; `snapshot().summaries` has length 1.

**1.4** WHEN the app is in `summary` screen and PLAY is dispatched THEN a fresh session SHALL be created (new session object, roundIndex 0) and `model.screen` SHALL become `'round'`; the prior summary SHALL remain in the snapshots list.

> Acceptance example (browser checklist CAR-02): tap Play Again on the summary screen; the round prompt reappears; the original summary still appears in the history tab.

**1.5** WHEN END is dispatched from `round`, `paused`, or `offerHints` state THEN the session SHALL reach `summary` with `outcome === 'stopped'`, verified by one Node test for each originating state.

> Acceptance example: `transition(offerHintsState, {type:'END'})` → `{phase:'summary', outcome:'stopped'}`.

**1.6** WHEN SKIP is dispatched on the last round of a routine THEN the session SHALL reach `summary` with `outcome === 'finished'`.

> Acceptance example: `transition(createSession(ONE_ROUND_ROUTINE), {type:'SKIP'})` → `{phase:'summary', outcome:'finished'}`.

---

### 2. Session-Reducer Edge Cases (SRS F03, F04, F05, F06)

**2.1** WHEN CHOOSE is dispatched twice in rapid succession with the same choiceId that matches the current round's target THEN `roundIndex` SHALL advance exactly once; the second dispatch SHALL be a no-op because the round has already changed.

> Acceptance example: `s = transition(transition(s0, CHOOSE_CAN), CHOOSE_CAN)` where CHOOSE_CAN is correct for round 0; `s.roundIndex === 1`, not 2.

**2.2** WHEN CHOOSE carries a choiceId not present in the current round's `choices` array THEN `transition` SHALL return the same state object (by reference or value-equivalent), leaving roundIndex, phase, assist, hintsRequested, and attemptedRounds unchanged.

> Acceptance example: `transition(s0, {type:'CHOOSE', choiceId:'nonexistent'}) === s0` (or deep-equal).

**2.3** WHEN UNKNOWN, SILENCE, or MIC_ERROR is dispatched in any non-summary phase THEN `transition` SHALL leave `phase`, `assist`, `roundIndex`, `hintsRequested`, and `attemptedRounds` all unchanged.

> Acceptance example: after four UNKNOWN events on a fresh session, `hintsRequested === 0` and `attemptedRounds === 0`.

**2.4** WHEN PAUSE is dispatched and then RESUME is dispatched THEN `roundIndex` SHALL be the same value before PAUSE and after RESUME.

> Acceptance example: advance to roundIndex 1, PAUSE, RESUME; `s.roundIndex === 1`.

**2.5** WHEN SHOW is dispatched THEN `assist` SHALL become `'shown'`; subsequent events other than CONTINUE and END SHALL leave state unchanged; CONTINUE SHALL advance `roundIndex`.

> Acceptance example: `transition(shownState, {type:'REPEAT'})` returns unchanged state; `transition(shownState, {type:'CONTINUE'}).roundIndex === 1`.

**2.6** WHEN the session is in `offerHints` state THEN all events except ACCEPT_HINTS, DECLINE_HINTS, and END SHALL leave state unchanged (the interstitial blocks all other events).

> Acceptance example: `transition(offerHintsState, {type:'SKIP'})` returns state with `offerHints === true` and unchanged `roundIndex`.

**2.7** WHEN ACCEPT_HINTS is dispatched in `offerHints` state THEN `assist` SHALL become `'hint'` and `autoHints` SHALL be `true`; a subsequent SKIP SHALL still work (SKIP is not gated by assist).

> Acceptance example: `transition(acceptedState, {type:'SKIP'}).roundIndex` advances.

**2.8** WHEN DECLINE_HINTS is dispatched in `offerHints` state THEN `offerHints` SHALL become `false`, `assist` SHALL remain `'none'`, and the ordinary round prompt SHALL be presented on the next render cycle.

> Acceptance example: `transition(offerHintsState, {type:'DECLINE_HINTS'})` → `{offerHints:false, assist:'none', phase:'round'}`.

---

### 3. Render Correctness (SRS F03, F04, F11)

**3.1** WHEN `makeView` is called with a `round` screen and `session.assist === 'none'` THEN `view.highlightedChoiceId` SHALL be `null` and `view.choices` SHALL contain all round choices, each with `image` prefixed `'content/'` only when the source choice has a truthy `image` field.

> Acceptance example: `makeView` on a round with `choices[0].image = 'assets/images/watering-can.svg'` produces `choices[0].image === 'content/assets/images/watering-can.svg'`.

**3.2** WHEN `makeView` is called with a `round` screen and `session.assist === 'hint'` THEN `view.highlightedChoiceId` SHALL equal `round.targetId`; `view.hint` and `view.caption` SHALL be populated from the approved clip for that round's slot when one exists and `voiceEnabled` is true.

> Acceptance example: stub clip with speakerLabel 'Meera' and `voiceEnabled:true`; `view.speakerLabel === 'Meera'` and `view.highlightedChoiceId === 'choice-watering-can'`.

**3.3** WHEN `makeView` is called with a `round` screen and `session.offerHints === true` THEN `view.choices` SHALL be `[]`, `view.actions` SHALL include `'ACCEPT_HINTS'` and `'DECLINE_HINTS'`, and SHALL NOT include `'CHOOSE'`.

> Acceptance example: direct assertion on the `actions` and `choices` arrays.

**3.4** WHEN `makeView` is called with a `round` screen and `session.assist === 'shown'` THEN `view.highlightedChoiceId` SHALL equal `round.targetId` and `view.actions` SHALL include `'CONTINUE'` but not `'CHOOSE'`.

> Acceptance example: `view.actions.includes('CONTINUE') && !view.actions.includes('CHOOSE')`.

**3.5** WHEN `makeView` is called with a `home` screen and `snapshot.people.length < 2` THEN `view.actions` SHALL NOT include `'PLAY_FAMILY'`; when `people.length >= 2` it SHALL include it.

> Acceptance example: model with `people:[]` → no PLAY_FAMILY; model with `people:[p1,p2]` → PLAY_FAMILY present.

**3.6** WHEN `makeView` is called with a `familySetup` screen and `people.length < 2` THEN `view.actions` SHALL NOT include `'PLAY_FAMILY'` and `view.prompt` SHALL explain the two-person requirement.

> Acceptance example: `view.prompt` contains text from the prompt field set in view.mjs and `!view.actions.includes('PLAY_FAMILY')`.

**3.7** WHEN `makeView` is called in a state where `audioState === 'speaking'` and `view.speakerLabel` is falsy and `screen !== 'caregiver'` THEN `view.data.usingDeviceVoice` SHALL be `true`.

> Acceptance example: model with no clips, `audioState:'speaking'`, screen `'round'`; `view.data.usingDeviceVoice === true`.

**3.8** WHEN `makeView` is called with `audioState === 'listening'` THEN `view.actions` SHALL contain `'FINISH_SPEAKING'` and SHALL NOT contain `'START_LISTEN'`.

> Acceptance example: for every screen that normally contains `START_LISTEN`, after setting `audioState:'listening'` the swap is confirmed.

**3.9 (Browser check A11Y-01)** WHEN the app is viewed at 360 CSS pixels wide THEN no player screen SHALL produce horizontal scroll; every primary action SHALL be reachable by touch without scrolling. Record in `tests/RELEASE.md` with tester name, device, and date.

**3.10 (Browser check A11Y-02)** WHEN the browser zoom is set to 200% THEN no primary action SHALL be clipped or unreachable. Record in `tests/RELEASE.md` as per the evidence standard.

---

### 4. Who's This? Game (SRS F03, F04, F05 — family extension)

**4.1** WHEN `familyRound` is called with an array of two or more people THEN the returned object SHALL pass `validateRoutine` without throwing.

> Acceptance example: `assert.doesNotThrow(() => validateRoutine(familyRound([p1, p2])))`.

**4.2** WHEN `familyRound` is called THEN the single round SHALL have `photo` set to the target person's photo data URL, `targetId` matching one of the choice IDs, and at least two choices each with a `label` matching a person's name.

> Acceptance example: `round.choices.some(c => c.id === round.targetId)` is true; `round.photo === targetPerson.photo`.

**4.3** WHEN a family-game session ends via a correct CHOOSE THEN `app.mjs` SHALL save a summary containing `gameId === 'family-photos'`, `result === 'independent'`, and `personId` equal to the target person's id.

> Acceptance example: stub repository captures `saveSummary` argument; assert `summary.gameId`, `summary.result`, and `summary.personId`.

**4.4** WHEN a family-game session ends via END THEN `result` SHALL be `'stopped'`; via SKIP THEN `result` SHALL be `'skipped'`; via a correct CHOOSE after a HINT THEN `result` SHALL be `'assisted'`.

> Acceptance example: each path tested with a minimal stub in a Node test.

**4.5** WHEN `familyRound` is called with `progress.lastPerson` set to a person's id THEN the returned round's `targetId` SHOULD NOT equal `progress.lastPerson` (variety preference), unless no alternative exists.

> Acceptance example: with two people and `lastPerson` = person A's id, repeat `familyRound` calls across a large sample; at least some return person B as target (non-deterministic; test via multiple draws).

**4.6** WHEN a person is removed via `REMOVE_PERSON` and fewer than two people remain THEN `makeView` for `home` SHALL no longer include `PLAY_FAMILY` in `actions`.

> Acceptance example: start with two people, remove one, snapshot reflects one person; `makeView` home actions do not include PLAY_FAMILY.

---

### 5. Scheduler Integration (SRS F07)

**5.1** WHEN the schedule is enabled, the app is at the `home` screen, and the clock reaches the exact scheduled minute with `unlocked: true` THEN `dueInvitation` SHALL return an offer with `audible === true`.

> Acceptance example: existing schedule tests (schedule.test.mjs audible-flag group) cover this; new tests extend coverage to the `app.mjs` tick path using a stub db.

**5.2** WHEN LATER is dispatched on an invitation THEN the system SHALL snooze for ten minutes and the invitation SHALL not reappear within that window; after ten minutes it SHALL be offered again.

> Acceptance example: existing snooze tests in schedule.test.mjs; new test verifies that `app.mjs` calls `db.respond(offer, true, clock())` and sets `model.notice` to the snoozed message.

**5.3** WHEN the app opens after the scheduled time has passed THEN `dueInvitation` SHALL return a non-null offer with `audible === false` (missed-time silent offer).

> Acceptance example: existing schedule test `'audible is false when time is past the scheduled minute'` covers this; new test confirms the app-level flow shows the invitation screen.

**5.4** WHEN a game session is active (`model.session` is non-null and phase is not `summary`) THEN `tick()` SHALL skip offering the invitation; after the session reaches `summary`, the next tick MAY offer it.

> Acceptance example: `tick()` called with a stub that returns a valid claim; model.screen stays non-invitation while `model.session` is active; after session ends, next tick proceeds normally.

**5.5** WHEN `SAVE_SCHEDULE` or `SAVE_PROFILE` is dispatched and an offer is in-flight with a stale `version` or `epoch` THEN `app.mjs` SHALL release the stale claim and return to home without displaying the stale invitation.

> Acceptance example: stub db returns a claim; `SAVE_PROFILE` dispatched; claim's `version` no longer matches `snapshot.settings.scheduleVersion`; app navigates to home and `offer` is set to null.

**5.6** WHEN the same day's invitation has already been offered (ledger status `'offered'`) THEN reloading the app within the same day SHALL NOT replay the invitation.

> Acceptance example: existing deduplication tests in schedule.test.mjs cover `dueInvitation`; a new integration-level test confirms the app-level tick honours the stored ledger.

---

### 6. Error and Degradation Paths (SRS F02, F06, F09, F12)

**6.1** WHEN a choice in a round has no `image` field (or `image` is falsy) THEN `makeView` SHALL return that choice without an `image` property, with no crash.

> Acceptance example: `makeView` called with a round whose choices have `image: undefined`; `view.choices[0].image` is undefined and no exception is thrown.

**6.2** WHEN microphone permission is denied THEN the audio adapter SHALL transition to `audioState === 'unavailable'`, emit exactly one issue message, and leave `snapshot.clips` unchanged.

> Acceptance example: existing audio-turns test `'denying microphone access leaves playback storage untouched'` covers this. New test asserts the notice is propagated to `model.notice` via the `onIssue` callback.

**6.3** WHEN `db.saveClip` rejects (simulated write failure) THEN `app.mjs` SHALL catch the error, retain the prior approved clip blob in `snapshot.clips`, and set `model.notice` to a non-empty error message.

> Acceptance example: stub db with `saveClip: () => Promise.reject(new Error('disk full'))`; after SAVE_CLIP dispatch, `model.notice !== ''` and no prior clip is overwritten.

**6.4** WHEN no approved clip exists for a slot and `audioState === 'speaking'` THEN `view.data.usingDeviceVoice` SHALL be `true` and `view.speakerLabel` SHALL be `''`, indicating device TTS is in use; this SHALL be reflected as visible wording by the renderer (browser checklist item, not a Node assertion).

> Acceptance example: `view.data.usingDeviceVoice === true` asserted in Node; browser checklist entry CAR-02 notes the visible label.

**6.5** WHEN `START_LISTEN` is dispatched and the recognizer fires UNKNOWN or SILENCE THEN `model.notice` SHALL be set to the localized `pack.strings.clarify` string and no session state change SHALL occur.

> Acceptance example: stub recognizer calls back with `{type:'UNKNOWN'}`; `model.notice === pack.strings.clarify` and `model.session` unchanged.

---

### 7. Bug Cataloguing (Process Requirement)

**7.1** WHEN any new Node test fails or any browser-checklist observation identifies incorrect behavior THEN the defect SHALL be recorded in `tests/RELEASE.md` Known failures and gaps before the test suite is considered complete; the entry SHALL include: ID (e.g., BUG-01), description, severity (critical / major / minor), reproduction steps, and owning team (Codex for `src/core`, `src/audio`, `src/data`, `src/app.mjs`; Antigravity for `src/ui`).

> Acceptance example: a test exposing an edge case in `transition` that returns unexpected state produces an entry `BUG-01 | session reducer: … | major | steps | Codex`.

**7.2** WHEN a bug is recorded in `tests/RELEASE.md` THEN no production code fix SHALL be applied within this spec phase; the Known failures and gaps table is append-only during this phase.

> Acceptance example: `git diff src/` is empty after running the new test suite.

---

### 8. Separation of Simulated vs Physical Evidence (SRS F06, F12)

**8.1** WHEN a test result is obtained by running `npm test` THEN it SHALL be classified as simulated evidence; it SHALL NOT be recorded in the Physical-device run environment table or the browser checklist results table as a human observation.

> Acceptance example: automated test results go into the Automated test results table; no row in the browser checklist is marked pass unless a human tester performed it.

**8.2** WHEN a physical-device browser checklist item is marked pass THEN the entry SHALL include the tester's full name, the device identifier (make, model, OS version), and the date of the test.

> Acceptance example: `A11Y-01 | 360 px: no horizontal scroll | Priya Sharma | Pixel 7 · Android 14 | 2026-12-01 | pass`.

**8.3** WHEN a new test file uses a fake clock, stub repository, or synthetic recognizer THEN its file header SHALL state `// Evidence: simulated (Node)` so reviewers can distinguish it from physical verification.

> Acceptance example: `tests/game-flow.test.mjs` opens with `// Evidence: simulated (Node)`.

---

## Coverage Mapping

| Requirement group | New test file(s) | Existing suite(s) extended | SRS refs |
|---|---|---|---|
| 1. Game completion flow | `tests/game-flow.test.mjs` | `tests/session.test.mjs` | F03, F08 |
| 2. Session-reducer edge cases | `tests/game-flow.test.mjs` | `tests/session.test.mjs` | F03, F04, F05, F06 |
| 3. Render correctness (Node) | `tests/view.test.mjs` | — | F03, F04, F11 |
| 3. Render correctness (browser) | `tests/browser-checklist.md` entries A11Y-01, A11Y-02 | `tests/RELEASE.md` | F11 |
| 4. Who's This? game | `tests/family.test.mjs` | `tests/clips.test.mjs` | F03, F04, F05 |
| 5. Scheduler integration | `tests/scheduler-integration.test.mjs` | `tests/schedule.test.mjs` | F07 |
| 6. Error and degradation | `tests/degradation.test.mjs` | `tests/audio-turns.test.mjs` | F02, F06, F09, F12 |
| 7. Bug cataloguing | `tests/RELEASE.md` Known failures table | — | — |
| 8. Evidence standard | All new test file headers | `tests/RELEASE.md` evidence section | F06, F12 |

---

## Glossary

| Term | Definition |
|---|---|
| **routine** | A named activity with 1–3 rounds, as defined in `src/core/routine.mjs` and `contracts/README.md`. |
| **round** | One question within a routine: a prompt, two or more choices, a target, and a hint. |
| **session** | The runtime state of a played routine, managed by `createSession` / `transition` in `src/core/session.mjs`. |
| **assist** | The session's current help level: `'none'`, `'hint'`, or `'shown'`. |
| **offerHints** | A session flag indicating the interstitial "Start with a hint?" screen is active. |
| **summary** | The record saved after a session ends: routineTitle, localDate, attemptedRounds, hintsRequested, outcome. |
| **makeView** | Pure function in `src/core/view.mjs` that maps the application model to a view object consumed by the renderer. |
| **familyGame** | The Who's This? game constant (`'family-photos'`), built by `familyRound` in `src/core/family.mjs`. |
| **ledger** | The scheduler record tracking whether today's invitation was offered, snoozed, or dismissed. |
| **simulated evidence** | Test results produced by `npm test` (Node, fake clocks, stubs). Does not substitute for physical-device observation. |
| **Codex** | The team owning production game, audio, scheduler, and storage code (`src/core`, `src/audio`, `src/data`, `src/app.mjs`). |
| **Antigravity** | The team owning the UI layer (`src/ui/**`). |
| **Kiro** | The team owning content, tests, and scripts (`content/**`, `tests/**`, `scripts/**`). |

---

## Non-Goals

- Fixing any production bug identified during this phase (all fixes are deferred).
- Changing the integration contract (contracts/README.md v1).
- Adding new games beyond Who's This? testing.
- Docker or deployment configuration.
- Second-language (Assamese) live recognition.
- IndexedDB integration testing in Node (database.mjs requires a browser; covered by browser checklist only).
- Performance benchmarking or memory profiling.
- Accessibility conformance certification (WCAG full audit requires manual assistive-technology review outside this spec).
