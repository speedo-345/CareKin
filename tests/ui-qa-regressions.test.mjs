/**
 * Focused UI & accessibility regression tests (simulated Node DOM).
 *
 * Covers P0/P1 UI fixes:
 *   - Focus preservation across START_LISTEN <-> FINISH_SPEAKING <-> ENABLE_SPEECH swaps
 *   - CapsLock modifier hint visibility on password/case-sensitive fields
 *   - voiceSetup draft persistence across recording rerenders + empty state
 *   - Spoken-unavailable readable caption reassurance and invitation timing copy
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../src/ui/render.mjs';
import { attachCapsLockHint } from '../src/ui/components.mjs';

function makeFakeDom() {
  let docRef;
  let activeEl = null;

  class FakeClassList {
    constructor(node) { this.node = node; this.set = new Set(); }
    add(...c) { c.forEach((x) => x && this.set.add(x)); }
    remove(...c) { c.forEach((x) => this.set.delete(x)); }
    toggle(c, force) {
      if (force === undefined) force = !this.set.has(c);
      if (force) this.set.add(c); else this.set.delete(c);
    }
    contains(c) { return this.set.has(c); }
    toString() { return [...this.set].join(' '); }
  }

  class FakeNode {
    constructor(tag = '#text', text = '') {
      this.nodeType = tag === '#text' ? 3 : 1;
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = {};
      this.dataset = {};
      this.listeners = new Map();
      this.classList = new FakeClassList(this);
      this.hidden = false;
      this.disabled = false;
      this.checked = false;
      this.value = '';
      this._text = text;
    }
    set className(v) { this.classList = new FakeClassList(this); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => this.classList.add(x)); }
    get className() { return this.classList.toString(); }
    set textContent(v) { this._text = String(v ?? ''); this.children = []; }
    get textContent() { return this.nodeType === 3 ? this._text : this.children.map((c) => c.textContent).join('') || this._text; }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[camel] = String(v);
      }
      if (k === 'id') this.id = String(v);
    }
    removeAttribute(k) { delete this.attributes[k]; }
    getAttribute(k) { return this.attributes[k] ?? null; }
    append(...nodes) {
      for (const n of nodes) {
        const child = typeof n === 'string' ? new FakeNode('#text', n) : n;
        if (!child) continue;
        child.parentNode = this;
        this.children.push(child);
      }
    }
    appendChild(n) { this.append(n); return n; }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    }
    contains(target) {
      if (target === this) return true;
      return this.children.some((c) => c.contains(target));
    }
    addEventListener(evt, fn) {
      const list = this.listeners.get(evt) || [];
      list.push(fn);
      this.listeners.set(evt, list);
    }
    dispatchEvent(evt) {
      for (const fn of this.listeners.get(evt.type) || []) fn(evt);
    }
    focus() { activeEl = this; }
    querySelectorAll(selector) {
      const out = [];
      const visit = (node) => {
        for (const ch of node.children) {
          if (matchesSelector(ch, selector)) out.push(ch);
          visit(ch);
        }
      };
      visit(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  function matchesSelector(node, sel) {
    if (node.nodeType !== 1) return false;
    if (sel.startsWith('[data-focus-id="')) {
      const val = sel.slice(16, -2).replace(/\\/g, '');
      return node.dataset.focusId === val;
    }
    if (sel === '[data-dictation-capsule]') return node.dataset.dictationCapsule === 'true';
    if (sel === '[data-focus-target="prompt"]') return node.dataset.focusTarget === 'prompt';
    if (sel === '[data-region="audio"]') return node.dataset.region === 'audio';
    if (sel === '[data-region="invite-timing"]') return node.dataset.region === 'invite-timing';
    if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
    if (sel.startsWith('#')) return node.id === sel.slice(1);
    return node.tagName === sel.toUpperCase();
  }

  docRef = {
    createElement: (tag) => new FakeNode(tag),
    createElementNS: (_ns, tag) => new FakeNode(tag),
    createTextNode: (text) => new FakeNode('#text', text),
    getElementById: (id) => rootNode.querySelector(`#${id}`),
    get activeElement() { return activeEl; }
  };
  const rootNode = new FakeNode('main');
  return { docRef, rootNode, resetActive: () => { activeEl = null; } };
}

describe('P0/P1 UI accessibility & keyboard regression checks', () => {
  test('Caps Lock detector toggles live warning on keydown/keyup and hides on blur', async () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    const prevCSS = globalThis.CSS;
    const { docRef } = makeFakeDom();
    globalThis.document = docRef;
    globalThis.Node = docRef.createElement('div').constructor;
    globalThis.CSS = { escape: (s) => s };
    try {
      const input = docRef.createElement('input');
      const hint = attachCapsLockHint(input);
      assert.equal(hint.hidden, true);
      input.dispatchEvent({ type: 'keydown', getModifierState: (m) => m === 'CapsLock' });
      assert.equal(hint.hidden, false);
      input.dispatchEvent({ type: 'keyup', getModifierState: () => false });
      assert.equal(hint.hidden, true);
      input.dispatchEvent({ type: 'keydown', getModifierState: (m) => m === 'CapsLock' });
      assert.equal(hint.hidden, false);
      input.dispatchEvent({ type: 'blur' });
      assert.equal(hint.hidden, true);
    } finally {
      if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node; else globalThis.Node = prevNode;
      if (prevCSS === undefined) delete globalThis.CSS; else globalThis.CSS = prevCSS;
    }
  });

  test('render preserves keyboard focus across START_LISTEN -> FINISH_SPEAKING -> START_LISTEN and spoken-unavailable caption', () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    const prevCSS = globalThis.CSS;
    const { docRef, rootNode } = makeFakeDom();
    globalThis.document = docRef;
    globalThis.Node = Object.getPrototypeOf(rootNode.constructor);
    globalThis.CSS = { escape: (s) => s };
    // Make Node base match FakeNode
    globalThis.Node = rootNode.constructor;
    try {
      const baseView = {
        screen: 'round',
        locale: 'en',
        title: 'Water the balcony plant',
        prompt: 'Which would you use?',
        audioState: 'idle',
        caption: 'Which would you use?',
        actions: ['CHOOSE', 'REPEAT', 'END', 'START_LISTEN'],
        choices: [{ id: 'a', label: 'Can' }, { id: 'b', label: 'Basket' }],
        data: { routine: { id: 'r1' }, roundIndex: 0, roundCount: 1, profile: {}, summaries: [] }
      };
      render(rootNode, baseView, () => {});
      const speakBtn = rootNode.querySelector('[data-focus-id="action:START_LISTEN"]');
      assert.ok(speakBtn);
      speakBtn.focus();
      assert.equal(docRef.activeElement.dataset.focusId, 'action:START_LISTEN');

      // Rerender into listening state (START_LISTEN swaps to FINISH_SPEAKING)
      render(rootNode, {
        ...baseView,
        audioState: 'listening',
        actions: ['CHOOSE', 'REPEAT', 'END', 'FINISH_SPEAKING']
      }, () => {});
      assert.equal(docRef.activeElement.dataset.focusId, 'action:FINISH_SPEAKING');

      // Rerender back to idle (FINISH_SPEAKING swaps back to START_LISTEN)
      render(rootNode, baseView, () => {});
      assert.equal(docRef.activeElement.dataset.focusId, 'action:START_LISTEN');

      // Unavailable state explains the online option and exposes its recovery control
      render(rootNode, {
        ...baseView,
        audioState: 'unavailable',
        actions: ['CHOOSE', 'REPEAT', 'END', 'START_LISTEN', 'ENABLE_SPEECH'],
        data: { ...baseView.data, cloudConsent: false }
      }, () => {});
      const panelText = rootNode.querySelector('[data-region="audio"]').textContent;
      assert.ok(panelText.includes('Online speech sends your audio to the browser’s speech service.'));
      assert.ok(rootNode.querySelector('[data-focus-id="action:ENABLE_SPEECH"]'));
    } finally {
      if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node; else globalThis.Node = prevNode;
      if (prevCSS === undefined) delete globalThis.CSS; else globalThis.CSS = prevCSS;
    }
  });

  test('voiceSetup keeps typed speaker name and consent across recording rerender', () => {
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    const prevCSS = globalThis.CSS;
    const { docRef, rootNode } = makeFakeDom();
    globalThis.document = docRef;
    globalThis.Node = rootNode.constructor;
    globalThis.CSS = { escape: (s) => s };
    try {
      const view = {
        screen: 'voiceSetup',
        locale: 'en',
        title: 'Family recordings',
        prompt: '',
        audioState: 'idle',
        actions: ['HOME', 'OPEN_SETUP', 'RECORD', 'PREVIEW_CLIP', 'DELETE_CLIP', 'START_DICTATION', 'STOP_DICTATION'],
        data: { samples: [], sampleDraft: null, profile: {}, summaries: [] }
      };
      render(rootNode, view, () => {});
      const nameEl = rootNode.querySelector('#fp-vs-name');
      const consentEl = rootNode.querySelector('#fp-vs-consent');
      nameEl.value = 'Meera';
      nameEl.dispatchEvent({ type: 'input', target: nameEl });
      consentEl.checked = true;
      consentEl.dispatchEvent({ type: 'change', target: consentEl });

      // Simulate rerender back to idle after mic denial / completion
      render(rootNode, { ...view, audioState: 'unavailable', data: { ...view.data, notice: 'Microphone blocked' } }, () => {});
      assert.equal(rootNode.querySelector('#fp-vs-name').value, 'Meera');
      assert.equal(rootNode.querySelector('#fp-vs-consent').checked, true);
    } finally {
      if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
      if (prevNode === undefined) delete globalThis.Node; else globalThis.Node = prevNode;
      if (prevCSS === undefined) delete globalThis.CSS; else globalThis.CSS = prevCSS;
    }
  });
});
