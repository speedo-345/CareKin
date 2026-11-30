/**
 * Schedule / invitation tests (F07)
 *
 * Tests src/core/reminders.mjs which is already delivered.
 * Uses FakeClock for deterministic time scenarios.
 *
 * Requirements traced:
 *   F07 — daily invitation, deduplication within minute/day, snooze,
 *          dismiss, midnight boundary, active-game deferral (busy flag)
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FakeClock } from './fakes/fakeClock.mjs';
import { dueInvitation, snoozeInvitation, localDay, validSchedule } from '../src/core/reminders.mjs';

// ---------------------------------------------------------------------------
// Helper: build a minimal schedule object
// ---------------------------------------------------------------------------
function schedule(localTime = '08:00', enabled = true) {
  return { enabled, localTime, routineId: 'routine-gardening-en' };
}

// ---------------------------------------------------------------------------
// F07 — validSchedule guard
// ---------------------------------------------------------------------------
describe('F07 — validSchedule', () => {
  test('valid schedule returns truthy', () => {
    assert.ok(validSchedule(schedule()));
  });

  test('disabled schedule is valid (enabled=false is a valid setting)', () => {
    assert.ok(validSchedule({ enabled: false, localTime: '17:00', routineId: 'x' }));
  });

  test('missing localTime is invalid', () => {
    assert.ok(!validSchedule({ enabled: true, routineId: 'x' }));
  });

  test('malformed time is invalid', () => {
    assert.ok(!validSchedule({ enabled: true, localTime: '25:00', routineId: 'x' }));
  });

  test('null is invalid', () => {
    assert.ok(!validSchedule(null));
  });
});

// ---------------------------------------------------------------------------
// F07 — dueInvitation: basic due / not-due
// ---------------------------------------------------------------------------
describe('F07 — invitation due and not due', () => {
  test('invitation is due at the exact scheduled minute', () => {
    const clock = new FakeClock('2026-11-29T08:00:00');
    const now = new Date(clock.now());
    const offer = dueInvitation(schedule('08:00'), null, now);
    assert.ok(offer !== null, 'due at exact minute');
  });

  test('invitation is not due before the scheduled time', () => {
    const clock = new FakeClock('2026-11-29T07:59:00');
    const now = new Date(clock.now());
    assert.equal(dueInvitation(schedule('08:00'), null, now), null, 'not due before time');
  });

  test('disabled schedule is never due', () => {
    const clock = new FakeClock('2026-11-29T08:00:00');
    const now = new Date(clock.now());
    assert.equal(dueInvitation(schedule('08:00', false), null, now), null, 'disabled');
  });

  test('invitation is due after the scheduled time (open-app-after-missed)', () => {
    const clock = new FakeClock('2026-11-29T10:00:00');
    const now = new Date(clock.now());
    const offer = dueInvitation(schedule('08:00'), null, now);
    assert.ok(offer !== null, 'still offered after missed time');
  });
});

// ---------------------------------------------------------------------------
// F07 — same-day deduplication (reload does not replay)
// ---------------------------------------------------------------------------
describe('F07 — deduplication: reload in same day does not replay', () => {
  test('offer returns non-null and includes ledger', () => {
    const clock = new FakeClock('2026-11-29T08:00:30');
    const now = new Date(clock.now());
    const offer = dueInvitation(schedule('08:00'), null, now);
    assert.ok(offer !== null);
    assert.ok(offer.ledger !== undefined, 'offer includes ledger');
  });

  test('after claiming the ledger, same-day reload returns null (non-snoozed)', () => {
    const clock = new FakeClock('2026-11-29T08:00:30');
    const now = new Date(clock.now());
    // First claim
    const first = dueInvitation(schedule('08:00'), null, now);
    assert.ok(first !== null);
    // Simulate the app storing the ledger and reloading a moment later
    clock.advance(30 * 1000); // +30 s
    const now2 = new Date(clock.now());
    // The ledger has status 'offered', not 'snoozed' — same-day check blocks replay
    const second = dueInvitation(schedule('08:00'), first.ledger, now2);
    assert.equal(second, null, 'no replay in same day once ledger is set to offered');
  });

  test('invitation is due again on the next day', () => {
    // Dismissed yesterday
    const yesterday = new Date('2026-11-28T08:00:00');
    const offer = dueInvitation(schedule('08:00'), null, yesterday);
    assert.ok(offer !== null);
    const dismissedLedger = { ...offer.ledger, status: 'dismissed' };

    // Today
    const today = new Date('2026-11-29T08:00:00');
    const offer2 = dueInvitation(schedule('08:00'), dismissedLedger, today);
    assert.ok(offer2 !== null, 'due again on new day');
  });
});

// ---------------------------------------------------------------------------
// F07 — snooze (LATER = 10 minutes)
// ---------------------------------------------------------------------------
describe('F07 — snooze', () => {
  test('snoozeInvitation returns a snoozed ledger with an until timestamp', () => {
    const clock = new FakeClock('2026-11-29T08:00:00');
    const now = new Date(clock.now());
    const day = localDay(now);
    const ledger = snoozeInvitation(day, now);
    assert.equal(ledger.status, 'snoozed');
    assert.ok(typeof ledger.until === 'number');
    assert.ok(ledger.until > now.getTime(), 'until is in the future');
    assert.ok(ledger.until <= now.getTime() + 11 * 60 * 1000, 'until is within 11 min');
  });

  test('invitation is not due within the snooze window', () => {
    const clock = new FakeClock('2026-11-29T08:00:00');
    const now = new Date(clock.now());
    const day = localDay(now);
    const snoozed = snoozeInvitation(day, now);

    clock.advance(9 * 60 * 1000); // +9 min (still snoozed)
    const now2 = new Date(clock.now());
    assert.equal(dueInvitation(schedule('08:00'), snoozed, now2), null, 'not due during snooze');
  });

  test('invitation is due again after snooze expires', () => {
    const clock = new FakeClock('2026-11-29T08:00:00');
    const now = new Date(clock.now());
    const day = localDay(now);
    const snoozed = snoozeInvitation(day, now);

    clock.advance(11 * 60 * 1000); // +11 min (past snooze)
    const now2 = new Date(clock.now());
    const offer = dueInvitation(schedule('08:00'), snoozed, now2);
    assert.ok(offer !== null, 'due after snooze expires');
  });
});

// ---------------------------------------------------------------------------
// F07 — dismiss today
// ---------------------------------------------------------------------------
describe('F07 — dismiss today', () => {
  test('dismissed ledger blocks replay for the rest of the day', () => {
    const clock = new FakeClock('2026-11-29T08:00:00');
    const now = new Date(clock.now());
    const day = localDay(now);
    const dismissedLedger = { day, status: 'dismissed' };

    clock.advance(2 * 60 * 60 * 1000); // +2 hours
    const now2 = new Date(clock.now());
    assert.equal(dueInvitation(schedule('08:00'), dismissedLedger, now2), null, 'dismissed for today');
  });
});

// ---------------------------------------------------------------------------
// F07 — midnight boundary
// ---------------------------------------------------------------------------
describe('F07 — midnight boundary', () => {
  test('dismissed yesterday does not block today', () => {
    const yesterday = new Date('2026-11-29T23:55:00');
    const day = localDay(yesterday);
    const dismissed = { day, status: 'dismissed' };

    const today = new Date('2026-11-30T08:00:00');
    const offer = dueInvitation(schedule('08:00'), dismissed, today);
    assert.ok(offer !== null, 'due after midnight rollover');
  });
});

// ---------------------------------------------------------------------------
// F07 — active-game deferral (busy flag)
// ---------------------------------------------------------------------------
describe('F07 — active-game deferral', () => {
  test('invitation is null while busy flag is true', () => {
    const now = new Date('2026-11-29T08:00:00');
    assert.equal(
      dueInvitation(schedule('08:00'), null, now, { busy: true }),
      null,
      'deferred during active game'
    );
  });

  test('invitation is due when busy is false', () => {
    const now = new Date('2026-11-29T08:00:00');
    assert.ok(
      dueInvitation(schedule('08:00'), null, now, { busy: false }) !== null,
      'due when not busy'
    );
  });
});

// ---------------------------------------------------------------------------
// F07 — audible flag (only at the exact minute with unlocked audio)
// ---------------------------------------------------------------------------
describe('F07 — audible flag', () => {
  test('audible is true only when unlocked and at the exact scheduled minute', () => {
    const now = new Date('2026-11-29T08:00:00');
    const offer = dueInvitation(schedule('08:00'), null, now, { unlocked: true });
    assert.ok(offer !== null);
    assert.equal(offer.audible, true, 'audible at exact minute with unlocked audio');
  });

  test('audible is false when audio is not unlocked', () => {
    const now = new Date('2026-11-29T08:00:00');
    const offer = dueInvitation(schedule('08:00'), null, now, { unlocked: false });
    assert.ok(offer !== null);
    assert.equal(offer.audible, false);
  });

  test('audible is false when time is past the scheduled minute', () => {
    const now = new Date('2026-11-29T10:30:00');
    const offer = dueInvitation(schedule('08:00'), null, now, { unlocked: true });
    assert.ok(offer !== null);
    assert.equal(offer.audible, false, 'not audible for missed invitation');
  });
});
