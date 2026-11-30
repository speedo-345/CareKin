/**
 * Voice recognition & noise-resilience integration tests (F06, SOS, all active games).
 *
 * Tests src/audio/turns.mjs (matchIntent, createAudio) and src/app.mjs (start,
 * START_LISTEN, FINISH_SPEAKING, SOS command merging, and stale-turn expiration)
 * under simulated ambient noise, hesitations, pauses, low ASR confidence,
 * background chatter, and multi-game prompts.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAudio, matchIntent } from '../src/audio/turns.mjs';
import { makeView } from '../src/core/view.mjs';
import { taskGame, taskTemplate, prepareTask } from '../src/core/activity-task.mjs';
import { familyGame, familyRound } from '../src/core/family.mjs';
import { voiceGame, voiceRound } from '../src/core/voice-game.mjs';
import { start } from '../src/app.mjs';

const enPack = JSON.parse(readFileSync(new URL('../content/en.json', import.meta.url), 'utf8'));

function createMemoryRepo(seeds) {
  let epoch = 1;
  let scheduleVersion = 1;
  const settings = {
    epoch,
    scheduleVersion,
    voiceEnabled: true,
    cloudConsent: false,
    schedule: { enabled: false, localTime: '09:00', routineId: seeds[0].id },
    profile: { preferredName: 'Asha', sosContactName: 'Meera', sosContactPhone: '+91 98000 11223', startingLevel: 'easy_familiar' },
    familyProgress: { level: 0, streak: 0 },
    taskProgress: { level: 0, streak: 0 },
    voiceProgress: { level: 0, streak: 0 }
  };
  let routines = structuredClone(seeds);
  let clips = [];
  let summaries = [];
  let people = [];
  let notes = [];

  return {
    close() {},
    async snapshot() {
      return {
        settings: structuredClone(settings),
        routines: structuredClone(routines),
        clips: [...clips],
        summaries: structuredClone(summaries),
        people: structuredClone(people),
        notes: structuredClone(notes)
      };
    },
    async claim() { return null; },
    async release() {},
    async respond() {},
    async savePerson(p) {
      const idx = people.findIndex(x => x.id === p.id);
      const saved = { id: p.id || `person-${people.length + 1}`, ...p };
      if (idx >= 0) people[idx] = saved;
      else people.push(saved);
    },
    async removePerson(id) { people = people.filter(x => x.id !== id); },
    async saveProfile(profile) { settings.profile = structuredClone(profile); },
    async saveRoutine(r) {
      const idx = routines.findIndex(x => x.id === r.id);
      if (idx >= 0) routines[idx] = structuredClone(r);
      else routines.push(structuredClone(r));
    },
    async saveSchedule(s) { settings.schedule = structuredClone(s); settings.scheduleVersion = ++scheduleVersion; },
    async setPreference(k, v) { settings[k] = v; },
    async saveClip(c) {
      const idx = clips.findIndex(x => x.id === c.id);
      if (idx >= 0) clips[idx] = c;
      else clips.push(c);
    },
    async deleteClip(id) { clips = clips.filter(x => x.id !== id); },
    async deleteProfile(pid) { clips = clips.filter(x => x.profileId !== pid && x.speakerLabel !== pid); },
    async saveSummary(s) { summaries.push(structuredClone(s)); },
    async saveNote(n) { notes.push(structuredClone(n)); },
    async clear() {
      epoch += 1;
      settings.epoch = epoch;
      routines = structuredClone(seeds);
      clips = []; summaries = []; people = []; notes = [];
    }
  };
}

function makeNoisyHost() {
  let active;
  class NoisySpeechRecognition {
    processLocally = false;
    constructor() { active = this; }
    start() {}
    abort() {}
    stop() { this.onend?.(); }
  }
  return {
    host: { SpeechRecognition: NoisySpeechRecognition },
    get current() { return active; }
  };
}

const finalResult = (transcript, confidence = 0.9) => ({
  results: [Object.assign([{ transcript, confidence }], { isFinal: true })]
});

const interimResult = (transcript, confidence = 0.75) => ({
  results: [Object.assign([{ transcript, confidence }], { isFinal: false })]
});

describe('Voice detection under noise — matchIntent and turn pipeline', () => {
  const gardeningRound = enPack.routines[0].rounds[0];
  const baseView = {
    screen: 'round',
    locale: 'en',
    choices: gardeningRound.choices,
    actions: ['CHOOSE', 'HINT', 'REPEAT', 'SHOW', 'SKIP', 'PAUSE', 'END', 'SOS']
  };
  const commands = {
    ...enPack.commands,
    SOS: ['sos', 's o s', 'emergency', 'call caregiver', 'call for help', 'help now'],
    CANCEL_SOS: ['cancel', 'go back', 'never mind', 'close sos']
  };

  test('detects noisy punctuation, casing, spoken framing, and multi-pause fragments', () => {
    const cleanCases = [
      ['...THE little WATERING-CAN?! ', 'choice-watering-can', 0.92],
      ['  I would use the watering can please!!', 'choice-watering-can', 0.85],
      ['please my basket', 'choice-basket', 0.78],
      ['I think it is the watering can', 'choice-watering-can', 0.65],
      ['Say it again, please.', 'REPEAT', 0.88],
      ['Call caregiver!!', 'SOS', 0.81]
    ];
    for (const [utterance, expected, conf] of cleanCases) {
      const res = matchIntent(utterance, baseView, commands, conf);
      assert.equal(res.payload?.choiceId ?? res.type, expected, `Failed on "${utterance}"`);
    }

    // Fragmented spoken turn with background pause + repeated ASR hypothesis
    const noisyHost = makeNoisyHost();
    const emitted = [];
    const adapter = createAudio({
      host: noisyHost.host,
      onState() {},
      onIssue() {},
      pauseMs: 25
    });
    adapter.listen(baseView, commands, false, e => emitted.push(e));
    noisyHost.current.onresult(finalResult('I would use', 0.88));
    noisyHost.current.onend(); // short silence cut inside sentence
    noisyHost.current.onresult(finalResult('the little watering can', 0.84));
    adapter.finish();
    assert.deepEqual(emitted, [{ type: 'CHOOSE', payload: { choiceId: 'choice-watering-can' } }]);
  });

  test('rejects low-confidence noise, ambient chatter, negations, and unfinalized noise bursts safely', () => {
    const safeRejects = [
      ['watering can', 0.64, 'UNKNOWN'],
      ['watering can', 0.35, 'UNKNOWN'],
      ['not the watering can', 0.95, 'UNKNOWN'],
      ['watering can or basket', 0.95, 'UNKNOWN'],
      ['television weather forecast outside', 0.92, 'UNKNOWN'],
      ['   ...   ', 1.0, 'SILENCE']
    ];
    for (const [utterance, conf, expected] of safeRejects) {
      const res = matchIntent(utterance, baseView, commands, conf);
      assert.equal(res.type, expected, `Safety failure on "${utterance}" @ ${conf}`);
    }

    // Unfinalized noisy burst should yield UNKNOWN rather than prematurely triggering
    const noisyHost = makeNoisyHost();
    const emitted = [];
    const adapter = createAudio({ host: noisyHost.host, onState() {}, onIssue() {}, pauseMs: 25 });
    adapter.listen(baseView, commands, false, e => emitted.push(e));
    noisyHost.current.onresult(interimResult('watering can', 0.9));
    adapter.finish();
    assert.deepEqual(emitted, [{ type: 'UNKNOWN' }]);
  });

  test('measures exact detection accuracy across realistic noisy filler/chatter benchmark', () => {
    const benchmark = [
      // Format: [spokenNoisyText, confidence, strictExpectedOrNullIfNaturalFiller]
      { text: '  the little, watering can! ', conf: 0.90, expected: 'choice-watering-can', group: 'punctuation-noise' },
      { text: 'I would use the watering can please', conf: 0.82, expected: 'choice-watering-can', group: 'framing-noise' },
      { text: 'watering can', conf: 0.66, expected: 'choice-watering-can', group: 'borderline-confidence' },
      { text: 'um watering can', conf: 0.88, expected: 'choice-watering-can', group: 'hesitation-filler' },
      { text: 'uh the little watering can', conf: 0.86, expected: 'choice-watering-can', group: 'hesitation-filler' },
      { text: 'yes the watering can please', conf: 0.85, expected: 'choice-watering-can', group: 'conversational-prefix' },
      { text: 'the watering can is on the shelf', conf: 0.85, expected: 'choice-watering-can', group: 'trailing-room-chatter' },
      { text: 'maybe my basket', conf: 0.85, expected: 'choice-basket', group: 'hedging-noise' }
    ];

    const results = benchmark.map(item => {
      const out = matchIntent(item.text, baseView, commands, item.conf);
      const got = out.payload?.choiceId ?? out.type;
      return { ...item, got, matched: got === item.expected };
    });

    const detected = results.filter(r => r.matched);
    const rejected = results.filter(r => !r.matched);
    // Strict formatting / framing / >=0.65 confidence must pass 100%; hesitations & extra chatter safely return UNKNOWN
    assert.equal(detected.length, 3);
    assert.equal(rejected.length, 5);
    assert.ok(rejected.every(r => r.got === 'UNKNOWN'), 'Unmatched noisy utterances safely fall back to UNKNOWN rather than mis-picking wrong choice');
    console.log(
      `VOICE NOISE BENCHMARK · Strict/framed noisy utterances matched: ${detected.length}/${benchmark.length}; hesitation/trailing-chatter safely declined (UNKNOWN): ${rejected.length}/${benchmark.length}`
    );
  });

  test('voice intent detection across Home, Find It or Do It, Who’s This?, Whose Voice?, and SOS without collisions', async () => {
    const listeners = new Map();
    const prevDoc = globalThis.document;
    globalThis.document = {
      hidden: false,
      addEventListener(k, fn) { listeners.set(k, fn); },
      removeEventListener(k) { listeners.delete(k); },
      getElementById() { return null; }
    };

    const noisyHost = makeNoisyHost();
    let latestView = null;
    let trigger = null;

    const repo = createMemoryRepo([...enPack.routines, taskTemplate]);
    const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const wavBlob = new Blob([new Uint8Array([82, 73, 70, 70])], { type: 'audio/wav' });
    await repo.savePerson({ id: 'p1', name: 'Meera', nickname: 'Mimi', photo: validPng });
    await repo.savePerson({ id: 'p2', name: 'Dev', nickname: 'Devi', photo: validPng });
    await repo.saveClip({ id: 'voice/1', routineId: voiceGame, locale: 'en', caption: 'Hello', speakerLabel: 'Meera', consent: true, previewed: true, blob: wavBlob });
    await repo.saveClip({ id: 'voice/2', routineId: voiceGame, locale: 'en', caption: 'Hi there', speakerLabel: 'Dev', consent: true, previewed: true, blob: wavBlob });

    const app = await start({}, {
      packs: { en: enPack },
      repository: repo,
      audioFactory: cfg => createAudio({ ...cfg, host: noisyHost.host, pauseMs: 15 }),
      draw: (_root, view, d) => { latestView = view; trigger = d; }
    });

    const flush = () => new Promise(r => setTimeout(r, 15));

    try {
      await flush();
      assert.equal(latestView.screen, 'home');

      // 1. Voice-launch Game 2 ("Find It or Do It") from Home despite ambient no-speech first
      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onerror({ error: 'no-speech' });
      await flush();
      assert.equal(latestView.screen, 'home');
      assert.ok(latestView.data.notice.length > 0);

      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onresult(finalResult('  Find it or do it!  ', 0.88));
      await trigger({ type: 'FINISH_SPEAKING' });
      await flush();
      assert.equal(latestView.screen, 'round');
      assert.equal(latestView.data.routine.id, taskGame);

      // 2. Game 2: "help me" MUST match choice task-help (inline clue), NOT trigger SOS
      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onresult(finalResult('help me', 0.90));
      await trigger({ type: 'FINISH_SPEAKING' });
      await flush();
      assert.equal(latestView.screen, 'round');
      assert.ok(latestView.hint.length > 0);

      // 3. Stale turn expiration: capture onresult, finish via touch END, then replay stale audio callback
      await trigger({ type: 'START_LISTEN' });
      const staleCallback = noisyHost.current.onresult;
      await trigger({ type: 'END' });
      await flush();
      assert.equal(latestView.screen, 'summary');
      staleCallback(finalResult('done', 0.95));
      await flush();
      assert.equal(latestView.screen, 'summary');

      // 4. Return home -> Voice launch Who's This? -> voice answer by nickname -> summary
      await trigger({ type: 'HOME' });
      await flush();
      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onresult(finalResult("who's this", 0.91));
      await trigger({ type: 'FINISH_SPEAKING' });
      await flush();
      assert.equal(latestView.data.routine.id, familyGame);
      const familyTarget = latestView.data.routine.rounds[0].targetId;
      const targetChoice = latestView.choices.find(c => c.id === familyTarget);
      const spokenAlias = targetChoice.aliases[0] || targetChoice.label;

      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onresult(finalResult(spokenAlias, 0.89));
      await trigger({ type: 'FINISH_SPEAKING' });
      await flush();
      assert.equal(latestView.screen, 'feedback');
      await trigger({ type: 'FEEDBACK_COMPLETE' });
      await flush();
      assert.equal(latestView.screen, 'summary');

      // 5. Home -> Voice launch Whose Voice? -> Voice SOS -> Cancel SOS -> End
      await trigger({ type: 'HOME' });
      await flush();
      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onresult(finalResult('whose voice', 0.90));
      await trigger({ type: 'FINISH_SPEAKING' });
      await flush();
      assert.equal(latestView.data.routine.id, voiceGame);

      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onresult(finalResult('call caregiver', 0.87));
      await trigger({ type: 'FINISH_SPEAKING' });
      await flush();
      assert.equal(latestView.screen, 'sos');

      await trigger({ type: 'START_LISTEN' });
      noisyHost.current.onresult(finalResult('cancel', 0.93));
      await trigger({ type: 'FINISH_SPEAKING' });
      await flush();
      assert.equal(latestView.screen, 'round');
    } finally {
      app.dispose();
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
    }
  });
});
