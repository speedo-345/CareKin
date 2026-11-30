# Bugfix Requirements Document

## Introduction

This document captures the QA and testing requirements for Familiar Play's app responsiveness and game flow. The scope covers: full routine completion and summary correctness; session-reducer edge cases; render correctness and accessibility; the Who's This? family game; scheduler integration; error and degradation paths; bug cataloguing; and the evidence standard distinguishing simulated (Node) from physical-device verification.

The goal is to produce new test suites and an updated bug catalogue — not to fix any production defect in this phase. All bugs found during testing are recorded in `tests/RELEASE.md` only. No production code is changed.

Existing test suites (144 Node tests across 7 suites, 29 Nov 2026, Node 24.21.0) remain green. New suites are added alongside them.

---

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a full three-round routine is played to completion THEN the system does not have a dedicated Node test verifying that the summary carries all five required fields (routineTitle, localDate, attemptedRounds, hintsRequested, outcome).

1.2 WHEN END is dispatched from the `offerHints` interstitial state THEN it is unverified whether the reducer correctly transitions to `summary` with outcome `stopped`, because no test covers that specific path.

1.3 WHEN a rapid double CHOOSE of the same choiceId is dispatched in the same round THEN it is unverified whether the second event is a no-op once the first has already advanced `roundIndex`.

1.4 WHEN CHOOSE carries a choiceId not belonging to the current round's choices array THEN it is unverified whether the reducer ignores it.

1.5 WHEN UNKNOWN, SILENCE, or MIC_ERROR is dispatched THEN existing tests do not assert that `hintsRequested` and `attemptedRounds` are also unchanged (only `phase`, `assist`, `roundIndex` are covered).

1.6 WHEN `makeView` is called for the `round` screen with `assist` equal to `none` THEN it is unverified that `highlightedChoiceId` is `null`; the property is only tested indirectly.

1.7 WHEN `makeView` is called for the `round` screen with `offerHints` true THEN there is no test asserting that `choices` is empty and `actions` contains `ACCEPT_HINTS` and `DECLINE_HINTS` but not `CHOOSE`.

1.8 WHEN fewer than two people are saved THEN the system is expected to omit `PLAY_FAMILY` from home actions, but no Node test verifies the `makeView` home-screen action list under this condition.

1.9 WHEN `familyRound` is called with two or more people THEN `validateRoutine` is not called on the resulting object in any existing test, leaving structural correctness unverified for the family-game path.

1.10 WHEN the scheduler offer has a `scheduleVersion` or `epoch` mismatch after a `SAVE_SCHEDULE` or `SAVE_PROFILE` THEN it is unverified whether `app.mjs` releases the stale claim and returns to home.

1.11 WHEN a clip write fails (simulated rejected promise) THEN there is no test verifying that the prior approved blob is retained and the error notice is shown.

1.12 WHEN an image path is missing from a choice THEN no test verifies that `makeView` does not crash and that the view's choice object lacks an `image` field (or has it as `undefined`).

1.13 WHEN a completed summary is saved and the app is reloaded THEN the browser checklist items OFF-03 and the reload-once contract (F08) have zero automated Node coverage.

1.14 WHEN any bug is found through new tests or browser observation THEN the `Known failures and gaps` table in `tests/RELEASE.md` does not yet carry a bug ID, owning team, or reproduction steps for it.

### Expected Behavior (Correct)

2.1 WHEN a full three-round routine is played to completion THEN the system SHALL produce a summary object with exactly the fields routineTitle (string), localDate (string), attemptedRounds (number), hintsRequested (number), and outcome equal to `'finished'`, verified by a new Node test.

2.2 WHEN END is dispatched from the `offerHints` state THEN the system SHALL transition to `summary` with outcome `'stopped'`, verified by a Node test.

2.3 WHEN a rapid double CHOOSE of the same choiceId is dispatched in the same round THEN the system SHALL advance `roundIndex` exactly once (the second event is a no-op because the round has already changed), verified by a Node test.

2.4 WHEN CHOOSE carries a choiceId not in the current round's choices THEN the system SHALL return the same state object unchanged, verified by a Node test.

2.5 WHEN UNKNOWN, SILENCE, or MIC_ERROR is dispatched THEN the system SHALL leave phase, assist, roundIndex, hintsRequested, and attemptedRounds all unchanged, verified by Node tests covering each event type.

2.6 WHEN `makeView` is called for the `round` screen with `assist` equal to `none` or `hint` THEN the system SHALL set `highlightedChoiceId` to `null` only when `assist` is `none`, and to `round.targetId` when `assist` is `hint` or `shown`, verified by Node tests for each assist value.

2.7 WHEN `makeView` is called for the `round` screen with `offerHints` true THEN the system SHALL return an empty `choices` array and include `ACCEPT_HINTS` and `DECLINE_HINTS` in `actions` while omitting `CHOOSE`, verified by a Node test.

2.8 WHEN fewer than two people are saved THEN `makeView` for the `home` screen SHALL omit `PLAY_FAMILY` from `actions`, and when two or more people are saved it SHALL include it, verified by Node tests.

2.9 WHEN `familyRound` is called with two or more people THEN the system SHALL return a routine object that passes `validateRoutine` without throwing, that carries `photo` and at least two name choices, and whose first round has a `targetId` matching one of the choice IDs, verified by a Node test.

2.10 WHEN a `SAVE_SCHEDULE` or `SAVE_PROFILE` is processed and a stale claim remains in `offer` THEN the system SHALL detect the version mismatch and release the claim, verified by a snapshot-level Node test of the epoch/scheduleVersion guard logic in `app.mjs`.

2.11 WHEN a clip write fails THEN the system SHALL retain the prior approved blob unchanged and SHALL display an error notice, verified by a Node test using a repository stub that rejects `saveClip`.

2.12 WHEN a choice has no `image` field (or `image` is falsy) THEN `makeView` SHALL return that choice without an `image` property set, with no crash, verified by a Node test.

2.13 WHEN a session ends and a summary is saved with a given `id` THEN a second identical `id` encountered on reload SHALL be treated as the same summary (idempotent once) per F08; this is verified by a Node test asserting that saving the same summary twice leaves the summaries list with exactly one entry for that session id.

2.14 WHEN any new test fails or browser observation identifies a defect THEN the system SHALL have that bug recorded in `tests/RELEASE.md` Known failures and gaps with an ID, description, severity (critical / major / minor), reproduction steps, and owning team (Codex or Antigravity), before any fix is applied.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the existing 144 Node tests are run after adding new test files THEN the system SHALL CONTINUE TO report all 144 original tests as passing with zero failures or skips.

3.2 WHEN `createSession` and `transition` are called with a valid one-round routine THEN the system SHALL CONTINUE TO produce the initial state shape (roundIndex=0, phase='round', assist='none', hintsRequested=0, attemptedRounds=0) as verified by the existing session test suite.

3.3 WHEN `dueInvitation` is called with a disabled schedule THEN the system SHALL CONTINUE TO return null, as covered by the existing schedule test suite.

3.4 WHEN `matchIntent` receives empty or whitespace-only input THEN the system SHALL CONTINUE TO return type `SILENCE`, as covered by the existing intent test suite.

3.5 WHEN `matchIntent` receives a phrase matching one choice alias at confidence >= 0.5 THEN the system SHALL CONTINUE TO return a CHOOSE event with the correct choiceId, as covered by the existing intent and speech-cases test suites.

3.6 WHEN `slotsFor` is called on a routine with an invitation and two rounds THEN the system SHALL CONTINUE TO return exactly three slots (one invitation, two hints) with canonical IDs in the form routineId/invitation and routineId/roundId/hint, as covered by the existing clips test suite.

3.7 WHEN `validateRoutine` receives duplicate normalized choice labels or an invalid targetId THEN the system SHALL CONTINUE TO throw, as covered by the existing clips test suite.

3.8 WHEN PAUSE is dispatched during a round THEN the system SHALL CONTINUE TO transition to phase `paused`, and a subsequent RESUME SHALL CONTINUE TO return to phase `round` on the same roundIndex, as covered by the existing session test suite.

3.9 WHEN END is dispatched from round or paused phase THEN the system SHALL CONTINUE TO transition to summary with outcome `stopped`, as covered by the existing session test suite.

3.10 WHEN two successive rounds use help (hint or shown) and a third round begins THEN the system SHALL CONTINUE TO set `offerHints` to true; DECLINE_HINTS SHALL CONTINUE TO clear `offerHints` without changing roundIndex or phase, as covered by the existing session test suite.

3.11 WHEN Node tests are run for new view-correctness and family-game cases THEN the system SHALL CONTINUE TO require no browser environment (no DOM, no IndexedDB), keeping new tests runnable in Node 24 with `npm test`.

3.12 WHEN physical-device claims are recorded in `tests/RELEASE.md` THEN the system SHALL CONTINUE TO require a tester name, device identifier, and date; no automated script SHALL fabricate device verification entries.
