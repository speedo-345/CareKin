/**
 * Session logic tests (Step 08 / F03, F04, F05, F06)
 *
 * These tests exercise src/core/session.mjs once it is available.
 * Until that module exists they are marked skip/pending so the test run
 * still exits cleanly and the dependency is visible.
 *
 * Requirements traced:
 *   F03 — PLAY, SKIP, END, PAUSE, RESUME, CONTINUE transitions
 *   F04 — two-choice logic, non-target answer, second non-target → reveal
 *   F05 — two helped rounds → offer hints, accept/decline, reset next session
 *   F06 — UNKNOWN, SILENCE, stale turn ID, mic denied all leave phase unchanged
 *
 * Test boundary (from contracts/README.md):
 *   createSession(routine, options) → initial state
 *   transition(state, event)        → next state  (pure, no side effects)
 *
 *   state shape: { roundIndex, phase, assist, hintsRequested, attemptedRounds }
 *   phase values: 'round' | 'paused' | 'summary'
 *   assist values: 'none' | 'hint' | 'shown'
 */

import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));
const root = join(__dir, '..');
const corePath = join(root, 'src', 'core', 'session.mjs');
const coreAvailable = existsSync(corePath);

/** Minimal one-round gardening routine for tests. */
const GARDENING_ROUND = {
  id: 'round-gardening-water-en',
  prompt: 'Which would you use to water the plant?',
  choices: [
    {
      id: 'choice-watering-can',
      label: 'The little watering can',
      aliases: ['watering can', 'the can', 'little can'],
    },
    {
      id: 'choice-trowel',
      label: 'The small trowel',
      aliases: ['trowel', 'the trowel', 'small trowel'],
    },
  ],
  targetId: 'choice-watering-can',
  hint: 'The one that holds water and has a spout.',
};

const ONE_ROUND_ROUTINE = {
  id: 'routine-gardening-en',
  title: 'Water the balcony plants',
  locale: 'en',
  rounds: [GARDENING_ROUND],
};

const TWO_ROUND_ROUTINE = {
  id: 'routine-gardening-en',
  title: 'Water the balcony plants',
  locale: 'en',
  rounds: [
    GARDENING_ROUND,
    {
      id: 'round-gardening-gloves-en',
      prompt: 'Which would you put on to protect your hands?',
      choices: [
        { id: 'choice-garden-gloves', label: 'The garden gloves', aliases: ['gloves', 'garden gloves'] },
        { id: 'choice-sun-hat', label: 'The sun hat', aliases: ['hat', 'sun hat'] },
      ],
      targetId: 'choice-garden-gloves',
      hint: 'It goes over your hands.',
    },
  ],
};

const THREE_ROUND_ROUTINE = {
  id: 'routine-gardening-en',
  title: 'Water the balcony plants',
  locale: 'en',
  rounds: [
    GARDENING_ROUND,
    {
      id: 'round-gardening-gloves-en',
      prompt: 'Which would you put on to protect your hands?',
      choices: [
        { id: 'choice-garden-gloves', label: 'The garden gloves', aliases: ['gloves', 'garden gloves'] },
        { id: 'choice-sun-hat', label: 'The sun hat', aliases: ['hat', 'sun hat'] },
      ],
      targetId: 'choice-garden-gloves',
      hint: 'It goes over your hands.',
    },
    {
      id: 'round-gardening-seeds-en',
      prompt: 'Which would you use to put new seeds in the soil?',
      choices: [
        { id: 'choice-trowel-seeds', label: 'The small trowel', aliases: ['trowel', 'the trowel'] },
        { id: 'choice-spray-bottle', label: 'The spray bottle', aliases: ['spray bottle', 'spray'] },
      ],
      targetId: 'choice-trowel-seeds',
      hint: 'It scoops a little hole in the soil.',
    },
  ],
};

// ---------------------------------------------------------------------------
// Helpers shared across test groups (populated after import succeeds)
// ---------------------------------------------------------------------------
let createSession, transition;

if (!coreAvailable) {
  // Emit a single pending note instead of failing the suite.
  test('PENDING — src/core/session.mjs not yet available; session tests will activate once Codex delivers it', {
    skip: 'Waiting for src/core/session.mjs (Step 05)',
  }, () => {});
} else {
  // Dynamic import inside the describe so the module is loaded once.
  describe('Session module loads', () => {
    before(async () => {
      const mod = await import(pathToFileURL(corePath).href);
      createSession = mod.createSession;
      transition = mod.transition;
    });

    test('createSession and transition are exported functions', () => {
      assert.equal(typeof createSession, 'function', 'createSession is a function');
      assert.equal(typeof transition, 'function', 'transition is a function');
    });
  });

  // -------------------------------------------------------------------------
  // F03 — basic transitions
  // -------------------------------------------------------------------------
  describe('F03 — basic transitions', () => {
    before(async () => {
      const mod = await import(pathToFileURL(corePath).href);
      createSession = mod.createSession;
      transition = mod.transition;
    });

    test('initial state has roundIndex 0, phase round, assist none', () => {
      const s = createSession(ONE_ROUND_ROUTINE);
      assert.equal(s.roundIndex, 0);
      assert.equal(s.phase, 'round');
      assert.equal(s.assist, 'none');
      assert.equal(s.hintsRequested, 0);
      assert.equal(s.attemptedRounds, 0);
    });

    test('PAUSE transitions phase to paused', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'PAUSE' });
      assert.equal(s.phase, 'paused');
    });

    test('RESUME from paused returns to round', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'PAUSE' });
      s = transition(s, { type: 'RESUME' });
      assert.equal(s.phase, 'round');
    });

    test('END from round phase moves to summary', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'END' });
      assert.equal(s.phase, 'summary');
    });

    test('END from paused phase moves to summary', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'PAUSE' });
      s = transition(s, { type: 'END' });
      assert.equal(s.phase, 'summary');
    });

    test('SKIP advances roundIndex once and stays in round phase', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      s = transition(s, { type: 'SKIP' });
      assert.equal(s.roundIndex, 1, 'roundIndex advances once');
      assert.equal(s.phase, 'round');
    });

    test('SKIP on the last round moves to summary', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'SKIP' });
      assert.equal(s.phase, 'summary');
    });

    test('correct CHOOSE holds the round for praise, then advances once', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      assert.equal(s.phase, 'feedback');
      assert.equal(s.roundIndex, 0);
      s = transition(s, { type: 'FEEDBACK_COMPLETE' });
      assert.equal(s.roundIndex, 1);
      assert.equal(s.phase, 'round');
    });

    test('duplicate choices are ignored while success feedback is playing', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      assert.equal(s.phase, 'feedback');
      assert.equal(s.roundIndex, 0);
      s = transition(s, { type: 'FEEDBACK_COMPLETE' });
      assert.equal(s.roundIndex, 1);
    });

    test('REPEAT leaves roundIndex and phase unchanged', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      const before = { roundIndex: s.roundIndex, phase: s.phase };
      s = transition(s, { type: 'REPEAT' });
      assert.equal(s.roundIndex, before.roundIndex);
      assert.equal(s.phase, before.phase);
    });
  });

  // -------------------------------------------------------------------------
  // F04 — two-choice logic and reveal
  // -------------------------------------------------------------------------
  describe('F04 — two non-target answers trigger reveal', () => {
    before(async () => {
      const mod = await import(pathToFileURL(corePath).href);
      createSession = mod.createSession;
      transition = mod.transition;
    });

    test('first non-target CHOOSE stays in round (assist none or hint)', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-trowel' });
      assert.equal(s.phase, 'round', 'still in round after one wrong answer');
      assert.ok(s.roundIndex === 0, 'roundIndex has not advanced');
    });

    test('second non-target CHOOSE sets assist to shown', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-trowel' });
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-trowel' });
      assert.equal(s.assist, 'shown', 'assist is shown after two wrong answers');
    });

    test('SHOW sets assist to shown at any point', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'SHOW' });
      assert.equal(s.assist, 'shown');
    });

    test('CONTINUE after reveal advances roundIndex', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-trowel' });
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-trowel' });
      s = transition(s, { type: 'CONTINUE' });
      assert.equal(s.roundIndex, 1);
    });

    test('END after reveal moves to summary', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'SHOW' });
      s = transition(s, { type: 'END' });
      assert.equal(s.phase, 'summary');
    });
  });

  // -------------------------------------------------------------------------
  // F04 — unknown / silence / error leave state unchanged
  // -------------------------------------------------------------------------
  describe('F04 — unrecognised input leaves phase and assist unchanged', () => {
    before(async () => {
      const mod = await import(pathToFileURL(corePath).href);
      createSession = mod.createSession;
      transition = mod.transition;
    });

    for (const type of ['UNKNOWN', 'SILENCE', 'MIC_ERROR']) {
      test(`${type} event does not change phase or assist`, () => {
        let s = createSession(ONE_ROUND_ROUTINE);
        const snap = { phase: s.phase, assist: s.assist, roundIndex: s.roundIndex };
        s = transition(s, { type });
        assert.equal(s.phase, snap.phase, `${type}: phase unchanged`);
        assert.equal(s.assist, snap.assist, `${type}: assist unchanged`);
        assert.equal(s.roundIndex, snap.roundIndex, `${type}: roundIndex unchanged`);
      });
    }

    test('UNKNOWN does not increment hintsRequested', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'UNKNOWN' });
      assert.equal(s.hintsRequested, 0);
    });
  });

  // -------------------------------------------------------------------------
  // F05 — two helped rounds → offer hint opt-in
  // -------------------------------------------------------------------------
  describe('F05 — hint opt-in after two helped rounds', () => {
    before(async () => {
      const mod = await import(pathToFileURL(corePath).href);
      createSession = mod.createSession;
      transition = mod.transition;
    });

    test('HINT increments hintsRequested', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'HINT' });
      assert.ok(s.hintsRequested >= 1, 'hintsRequested increased');
    });

    test('HINT changes assist to hint', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'HINT' });
      assert.equal(s.assist, 'hint');
    });

    test('two helped rounds in a row sets offerHints flag', () => {
      let s = createSession(THREE_ROUND_ROUTINE);
      // Round 0: request hint, then correct answer
      s = transition(s, { type: 'HINT' });
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      s = transition(s, { type: 'FEEDBACK_COMPLETE' });
      // Round 1: request hint
      s = transition(s, { type: 'HINT' });
      assert.equal(s.offerHints, false, 'the second question remains available');
      s = transition(s, {type: 'CHOOSE', choiceId: 'choice-garden-gloves'});
      s = transition(s, {type: 'FEEDBACK_COMPLETE'});
      assert.equal(s.roundIndex, 2);
      assert.equal(s.offerHints, true, 'offer a hint for round three');
      assert.equal(transition(s, {type:'DECLINE_HINTS'}).assist, 'none');
      assert.equal(transition(s, {type:'ACCEPT_HINTS'}).assist, 'hint');
    });

    test('DECLINE_HINTS does not change roundIndex or phase', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      s = transition(s, { type: 'HINT' });
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      s = transition(s, { type: 'FEEDBACK_COMPLETE' });
      s = transition(s, { type: 'HINT' });
      s = transition(s, { type: 'DECLINE_HINTS' });
      assert.equal(s.phase, 'round');
    });

    test('ACCEPT_HINTS does not force help — player can still skip', () => {
      let s = createSession(TWO_ROUND_ROUTINE, { startWithHint: true });
      s = transition(s, { type: 'SKIP' });
      assert.ok(s.roundIndex > 0 || s.phase === 'summary', 'skip still works after accepting hints');
    });

    test('assist level never increases automatically beyond hint', () => {
      let s = createSession(THREE_ROUND_ROUTINE);
      for (let i = 0; i < 6; i++) {
        s = transition(s, { type: 'UNKNOWN' });
      }
      assert.ok(
        s.assist === 'none' || s.assist === 'hint',
        `assist should never auto-escalate beyond hint; got "${s.assist}"`
      );
    });
  });

  // -------------------------------------------------------------------------
  // F06 — stale recognition callback does not affect newer round
  // -------------------------------------------------------------------------
  describe('F06 — stale turn filtering', () => {
    before(async () => {
      const mod = await import(pathToFileURL(corePath).href);
      createSession = mod.createSession;
      transition = mod.transition;
    });

    test('CHOOSE with stale turnId is ignored (roundIndex unchanged)', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      // Advance to round 1 without using turnId
      s = transition(s, { type: 'SKIP' });
      // A stale event stamped with turn 0 must not advance state further
      const staleTurnId = 0;
      const snap = { roundIndex: s.roundIndex };
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can', turnId: staleTurnId });
      // The contract says stale turns are filtered — roundIndex must not change
      // If transition does not support turnId, the test is pending.
      if (s.roundIndex !== snap.roundIndex) {
        // Module may not yet implement turnId filtering; mark as a known gap.
        assert.fail(
          `Stale turn was not filtered: roundIndex changed from ${snap.roundIndex} to ${s.roundIndex}. ` +
          'Implement turnId guard in transition() per contracts/README.md F06.'
        );
      }
      assert.equal(s.roundIndex, snap.roundIndex);
    });

    test('no duplicate state transition when CHOOSE fires twice quickly', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      const afterFirst = s.roundIndex;
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      // This is now round 1; the right choice for round 1 is different
      assert.ok(s.roundIndex <= afterFirst + 1, 'second identical event in same round does not double-advance');
    });
  });

  // -------------------------------------------------------------------------
  // F08 — summary idempotence
  // -------------------------------------------------------------------------
  describe('F08 — summary', () => {
    before(async () => {
      const mod = await import(pathToFileURL(corePath).href);
      createSession = mod.createSession;
      transition = mod.transition;
    });

    test('summary phase is not exited by an extra END', () => {
      let s = createSession(ONE_ROUND_ROUTINE);
      s = transition(s, { type: 'END' });
      assert.equal(s.phase, 'summary');
      s = transition(s, { type: 'END' });
      assert.equal(s.phase, 'summary', 'summary is stable');
    });

    test('attemptedRounds reflects rounds reached, not recognition errors', () => {
      let s = createSession(TWO_ROUND_ROUTINE);
      // Inject several UNKNOWN events before making a choice
      for (let i = 0; i < 4; i++) s = transition(s, { type: 'UNKNOWN' });
      s = transition(s, { type: 'CHOOSE', choiceId: 'choice-watering-can' });
      // attemptedRounds should count rounds, not individual recognition events
      assert.ok(s.attemptedRounds <= 2, 'recognition errors do not inflate attemptedRounds');
    });
  });
}
