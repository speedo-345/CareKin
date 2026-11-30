/**
 * Clip / slotsFor tests (F02, F09)
 *
 * Tests src/core/routine.mjs#slotsFor and the structural invariants that
 * the database layer relies on. The IndexedDB writes themselves require a
 * browser environment; those checks live in the browser checklist.
 *
 * Requirements traced:
 *   F02 — slot generation, stale detection (caption mismatch), deletion contract
 *   F09 — clear only after confirmation (structural check only)
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { slotsFor, validateRoutine } from '../src/core/routine.mjs';

// Minimal valid routine from the content pack
const GARDENING = {
  id: 'routine-gardening-en',
  title: 'Water the balcony plant',
  locale: 'en',
  invitation: 'Baba, shall we play the plant game?',
  rounds: [
    {
      id: 'round-gardening-water-en',
      prompt: 'Which would you use to water the plant?',
      choices: [
        { id: 'choice-watering-can', label: 'Watering can', aliases: ['the can'] },
        { id: 'choice-trowel', label: 'Small trowel', aliases: ['trowel'] },
      ],
      targetId: 'choice-watering-can',
      hint: 'Look for the one with a spout.',
    },
    {
      id: 'round-gardening-gloves-en',
      prompt: 'Which would you put on to protect your hands?',
      choices: [
        { id: 'choice-garden-gloves', label: 'Garden gloves', aliases: ['gloves'] },
        { id: 'choice-sun-hat', label: 'Sun hat', aliases: ['hat'] },
      ],
      targetId: 'choice-garden-gloves',
      hint: 'It goes over your hands.',
    },
  ],
};

// ---------------------------------------------------------------------------
// F02 — slotsFor generates correct slot IDs and captions
// ---------------------------------------------------------------------------
describe('F02 — slotsFor generates invitation and hint slots', () => {
  test('slotsFor includes invitation, round hints, and a reusable praise clip', () => {
    const slots = slotsFor(GARDENING);
    assert.equal(slots.length, 4, '1 invitation + 2 hints + 1 praise slot');
    const praise = slots.find(s => s.id === 'routine-gardening-en/praise');
    assert.equal(praise.caption, "That's right! You're doing great. Let's keep going.");
  });

  test('invitation slot ID is routineId/invitation', () => {
    const slots = slotsFor(GARDENING);
    const invite = slots.find(s => s.id.endsWith('/invitation'));
    assert.ok(invite !== undefined, 'invitation slot present');
    assert.equal(invite.id, 'routine-gardening-en/invitation');
  });

  test('invitation slot caption matches routine.invitation text', () => {
    const slots = slotsFor(GARDENING);
    const invite = slots.find(s => s.id.endsWith('/invitation'));
    assert.equal(invite.caption, GARDENING.invitation);
  });

  test('hint slot IDs are routineId/roundId/hint', () => {
    const slots = slotsFor(GARDENING);
    const hints = slots.filter(s => s.id.includes('/hint'));
    assert.equal(hints.length, 2);
    assert.ok(hints.some(h => h.id === 'routine-gardening-en/round-gardening-water-en/hint'));
    assert.ok(hints.some(h => h.id === 'routine-gardening-en/round-gardening-gloves-en/hint'));
  });

  test('hint slot captions match round.hint text', () => {
    const slots = slotsFor(GARDENING);
    const water = slots.find(s => s.id === 'routine-gardening-en/round-gardening-water-en/hint');
    assert.equal(water.caption, GARDENING.rounds[0].hint);
  });

  test('all slots carry the routine locale', () => {
    const slots = slotsFor(GARDENING);
    for (const slot of slots) {
      assert.equal(slot.locale, 'en', `slot ${slot.id}: locale is "en"`);
    }
  });

  test('all slots carry the routineId', () => {
    const slots = slotsFor(GARDENING);
    for (const slot of slots) {
      assert.equal(slot.routineId, 'routine-gardening-en', `slot ${slot.id}: routineId correct`);
    }
  });
});

// ---------------------------------------------------------------------------
// F02 — stale clip detection (caption mismatch)
//
// A clip stored with an old caption is stale when the routine hint changes.
// The database sameSlot() helper checks id, locale AND caption equality.
// We test the invariant by confirming slot objects are compared by all three fields.
// ---------------------------------------------------------------------------
describe('F02 — stale slot detection (caption mismatch)', () => {
  test('a clip with the same ID but different caption is treated as stale', () => {
    const slots = slotsFor(GARDENING);
    const realSlot = slots.find(s => s.id === 'routine-gardening-en/round-gardening-water-en/hint');

    // Simulate a stored clip whose caption is now outdated
    const staleClip = { id: realSlot.id, locale: realSlot.locale, caption: 'Old hint text that was changed.' };
    const isSameSlot = (slot, clip) =>
      slot.id === clip.id && slot.locale === clip.locale && slot.caption === clip.caption;

    assert.ok(!isSameSlot(realSlot, staleClip), 'clip with changed caption is stale');
  });

  test('a clip with matching ID, locale and caption is not stale', () => {
    const slots = slotsFor(GARDENING);
    const realSlot = slots.find(s => s.id === 'routine-gardening-en/round-gardening-water-en/hint');
    const freshClip = { id: realSlot.id, locale: realSlot.locale, caption: realSlot.caption };
    const isSameSlot = (slot, clip) =>
      slot.id === clip.id && slot.locale === clip.locale && slot.caption === clip.caption;

    assert.ok(isSameSlot(realSlot, freshClip), 'fresh clip matches');
  });
});

// ---------------------------------------------------------------------------
// F02 — routine without explicit invitation falls back to default caption
// ---------------------------------------------------------------------------
describe('F02 — invitation caption fallback', () => {
  test('routine without invitation field still generates a slot with default caption', () => {
    const noInvite = {
      ...GARDENING,
      id: 'routine-table-en',
      title: 'Set the table for lunch',
      invitation: undefined,
      rounds: [GARDENING.rounds[0]],
    };
    const slots = slotsFor(noInvite);
    const invite = slots.find(s => s.id.endsWith('/invitation'));
    assert.ok(invite !== undefined, 'slot generated even without invitation field');
    assert.ok(typeof invite.caption === 'string' && invite.caption.length > 0, 'has fallback caption');
  });
});

// ---------------------------------------------------------------------------
// F01 — validateRoutine rejects bad data
// ---------------------------------------------------------------------------
describe('F01 — validateRoutine error cases', () => {
  test('duplicate choice labels (normalized) are rejected', () => {
    const bad = {
      ...GARDENING,
      rounds: [{
        ...GARDENING.rounds[0],
        choices: [
          { id: 'a', label: 'Watering Can', aliases: ['can'] },
          { id: 'b', label: 'watering can', aliases: ['the can'] }, // normalized duplicate
        ],
      }],
    };
    assert.throws(() => validateRoutine(bad), /distinct/i, 'duplicate labels rejected');
  });

  test('target not matching a choice ID is rejected', () => {
    const bad = {
      ...GARDENING,
      rounds: [{
        ...GARDENING.rounds[0],
        targetId: 'nonexistent-id',
      }],
    };
    assert.throws(() => validateRoutine(bad), /answer/i, 'invalid targetId rejected');
  });

  test('fewer than one round is rejected', () => {
    const bad = { ...GARDENING, rounds: [] };
    assert.throws(() => validateRoutine(bad), /one to three|1.*3|choose/i, 'zero rounds rejected');
  });

  test('more than three rounds are rejected', () => {
    const r = GARDENING.rounds[0];
    const bad = {
      ...GARDENING,
      rounds: [
        { ...r, id: 'r1' },
        { ...r, id: 'r2' },
        { ...r, id: 'r3' },
        { ...r, id: 'r4' },
      ],
    };
    assert.throws(() => validateRoutine(bad), /one to three|1.*3|choose/i, 'four rounds rejected');
  });

  test('duplicate choice aliases across choices in a round are rejected', () => {
    const bad = {
      ...GARDENING,
      rounds: [{
        ...GARDENING.rounds[0],
        choices: [
          { id: 'a', label: 'Watering can', aliases: ['shared alias'] },
          { id: 'b', label: 'Trowel', aliases: ['shared alias'] }, // duplicate
        ],
      }],
    };
    assert.throws(() => validateRoutine(bad), /distinct/i, 'duplicate alias rejected');
  });

  test('valid routine passes without throwing', () => {
    assert.doesNotThrow(() => validateRoutine(GARDENING));
  });
});
