/**
 * Fake audio / speech adapter for session and recognition tests (F06, F12).
 *
 * Provides a scriptable sequence of recognition results so test scenarios
 * can inject silence, unknown speech, paraphrases and stale callbacks
 * without a real microphone.
 *
 * A synthetic event from this adapter is NOT device verification.
 * Device results must be recorded separately in tests/RELEASE.md.
 */

export class FakeAudioAdapter {
  #queue = [];
  #turnId = 0;

  /**
   * Push a recognition outcome onto the queue.
   * @param {'KNOWN'|'UNKNOWN'|'SILENCE'|'ERROR'} type
   * @param {string} [text] — the recognised text (for KNOWN)
   * @param {string} [matchedId] — which choice/command it matched (for KNOWN)
   */
  enqueue(type, text = '', matchedId = null) {
    this.#queue.push({ type, text, matchedId });
  }

  /** Returns current turn ID (monotonically increasing). */
  currentTurnId() {
    return this.#turnId;
  }

  /** Advance turn ID (simulates audio controller moving to next round). */
  newTurn() {
    this.#turnId += 1;
    return this.#turnId;
  }

  /**
   * Consume and return the next queued result.
   * Returns { type: 'SILENCE' } when queue is empty.
   */
  next() {
    return this.#queue.length > 0 ? this.#queue.shift() : { type: 'SILENCE', text: '', matchedId: null };
  }

  /** Drain remaining items without returning them (simulate stop). */
  drain() {
    this.#queue.length = 0;
  }

  get micDenied() {
    return this._micDenied ?? false;
  }

  set micDenied(val) {
    this._micDenied = val;
  }
}
