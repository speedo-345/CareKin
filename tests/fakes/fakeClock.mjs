/**
 * Fake clock adapter for invitation and schedule tests (F07, F12).
 *
 * Usage:
 *   const clock = new FakeClock('2026-11-29T08:00:00');
 *   // advance by ms
 *   clock.advance(10 * 60 * 1000);
 *   // read current time
 *   clock.now();           // number (ms)
 *   clock.localHHmm();     // "HH:mm" in the FAKE local time
 */

export class FakeClock {
  #ms;

  constructor(isoString = new Date().toISOString()) {
    this.#ms = new Date(isoString).getTime();
  }

  now() {
    return this.#ms;
  }

  /** HH:mm representation in the local timezone of the test runner. */
  localHHmm() {
    const d = new Date(this.#ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /** ISO date string YYYY-MM-DD in local time. */
  localDateString() {
    const d = new Date(this.#ms);
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  advance(ms) {
    this.#ms += ms;
  }

  /** Set to a specific HH:mm on the same local day. */
  setLocalTime(hhmm) {
    const d = new Date(this.#ms);
    const [hh, mm] = hhmm.split(':').map(Number);
    d.setHours(hh, mm, 0, 0);
    this.#ms = d.getTime();
  }
}
