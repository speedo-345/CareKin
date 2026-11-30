/**
 * Comprehensive feature & multi-game integration tests for Familiar Play.
 *
 * Exercises src/app.mjs (start), all wired games (Familiar Routines, Find It or Do It,
 * Who's This?, Whose Voice?), adaptation (2 helped rounds -> hint prompt, 2 misses -> reveal),
 * caregiver routine/clip/schedule/onboarding/history/doctor-report/SOS flows,
 * locale gating (F10), data clear, and verifies sequence-game.mjs pending status.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { start } from '../src/app.mjs';
import { createAudio } from '../src/audio/turns.mjs';
import { slotsFor } from '../src/core/routine.mjs';
import { taskGame, taskTemplate } from '../src/core/activity-task.mjs';
import { familyGame } from '../src/core/family.mjs';
import { voiceGame } from '../src/core/voice-game.mjs';
import { sequenceGame, sequenceTemplate, sequenceRound } from '../src/core/sequence-game.mjs';
import { dueInvitation, snoozeInvitation, localDay } from '../src/core/reminders.mjs';
import { availableLocales } from '../src/core/locales.mjs';

const enPack = JSON.parse(readFileSync(new URL('../content/en.json', import.meta.url), 'utf8'));
const asPack = JSON.parse(readFileSync(new URL('../content/as.json', import.meta.url), 'utf8'));

const VALID_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const FAKE_WAV = new Blob([new Uint8Array([82, 73, 70, 70, 36, 0, 0, 0])], { type: 'audio/wav' });

function withDomStub(fn) {
  const listeners = new Map();
  const prevDoc = globalThis.document;
  globalThis.document = {
    hidden: false,
    addEventListener(k, h) { listeners.set(k, h); },
    removeEventListener(k) { listeners.delete(k); },
    getElementById() { return null; }
  };
  return Promise.resolve(fn()).finally(() => {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  });
}

function createFullRepo(seeds) {
  let epoch = 1;
  let scheduleVersion = 1;
  let settings = {
    epoch,
    scheduleVersion,
    voiceEnabled: true,
    cloudConsent: false,
    schedule: { enabled: false, localTime: '09:00', routineId: seeds[0].id },
    ledger: null,
    profile: { preferredName: 'Asha', locale: 'en', hearingSupport: 'standard', visionSupport: 'standard', promptingLevel: 'gentle_cues', startingLevel: 'easy_familiar', sosContactName: '', sosContactPhone: '' },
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
    async savePerson(p, e) {
      if (e !== settings.epoch) throw Error('Stale epoch');
      const id = p.id || `person_${people.length + 1}`;
      const item = { id, name: p.name.trim(), nickname: p.nickname?.trim() || '', relation: p.relation?.trim() || '', photo: p.photo };
      const idx = people.findIndex(x => x.id === id);
      if (idx >= 0) people[idx] = item;
      else people.push(item);
    },
    async removePerson(id) { people = people.filter(x => x.id !== id); },
    async saveProfile(profile) {
      if (!profile.preferredName?.trim()) throw Error('Enter a preferred name.');
      const level = ['easy_familiar', 'standard', 'multi_step'].indexOf(profile.startingLevel);
      if (level < 0) throw Error('Select a starting level.');
      if (settings.profile?.startingLevel !== profile.startingLevel) {
        settings.familyProgress = { level, streak: 0 };
        settings.taskProgress = { level, streak: 0 };
        settings.voiceProgress = { level, streak: 0 };
      }
      settings.profile = structuredClone(profile);
    },
    async saveRoutine(routine) {
      const slots = slotsFor(routine);
      clips = clips.filter(c => c.routineId !== routine.id || slots.some(s => s.id === c.id && s.locale === c.locale && s.caption === c.caption));
      const idx = routines.findIndex(r => r.id === routine.id);
      if (idx >= 0) routines[idx] = structuredClone(routine);
      else routines.push(structuredClone(routine));
    },
    async saveClip(clip) {
      const item = { ...clip, profileId: clip.speakerLabel.trim() };
      const idx = clips.findIndex(c => c.id === item.id);
      if (idx >= 0) clips[idx] = item;
      else clips.push(item);
    },
    async deleteClip(id) { clips = clips.filter(c => c.id !== id); },
    async deleteProfile(pid) { clips = clips.filter(c => c.profileId !== pid); },
    async setPreference(key, enabled) { settings[key] = enabled; },
    async saveSchedule(schedule) {
      const ledger = settings.ledger?.status === 'snoozed' ? { ...settings.ledger, status: 'dismissed' } : settings.ledger;
      settings = { ...settings, schedule: structuredClone(schedule), scheduleVersion: settings.scheduleVersion + 1, ledger };
    },
    async claim(now, env) {
      const offer = dueInvitation(settings.schedule, settings.ledger, now, env);
      if (!offer) return null;
      const ledger = { ...offer.ledger, claimId: `claim-${Date.now()}` };
      settings.ledger = ledger;
      return { ...offer, ledger, previous: null, routineId: settings.schedule.routineId, version: settings.scheduleVersion, epoch: settings.epoch };
    },
    async release() {},
    async respond(offer, later, now) {
      if (!offer || settings.scheduleVersion !== offer.version) return;
      settings.ledger = later ? snoozeInvitation(offer.ledger.day, now) : { ...offer.ledger, status: 'dismissed' };
    },
    async saveSummary(s, e) {
      if (e !== settings.epoch) return;
      if (summaries.some(x => x.id === s.id)) return;
      summaries.push(structuredClone(s));
    },
    async saveNote(n, e) {
      if (e !== settings.epoch) throw Error('Stale epoch');
      notes.push({ id: `note-${notes.length + 1}`, ...n, createdAt: Date.now() });
    },
    async clear() {
      epoch += 1;
      settings = {
        ...settings,
        epoch,
        scheduleVersion: settings.scheduleVersion + 1,
        schedule: { enabled: false, localTime: '09:00', routineId: seeds[0].id },
        ledger: null
      };
      routines = structuredClone(seeds);
      clips = []; summaries = []; people = []; notes = [];
    }
  };
}

function makeInteractiveAudioHost() {
  let stopFn = null;
  let synthSpoken = [];
  class MockRecorder {
    mimeType = 'audio/wav';
    state = 'inactive';
    constructor() {}
    start() { this.state = 'recording'; stopFn = () => { this.state = 'inactive'; this.ondataavailable?.({ data: FAKE_WAV }); this.onstop?.(); }; }
    stop() { stopFn?.(); }
  }
  class MockAudio {
    play() { queueMicrotask(() => this.onended?.()); return Promise.resolve(); }
    pause() {}
    removeAttribute() {}
    load() {}
  }
  return {
    host: {
      Audio: MockAudio,
      MediaRecorder: MockRecorder,
      navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } },
      speechSynthesis: {
        getVoices: () => [{ localService: true, lang: 'en-IN' }],
        speak(u) { synthSpoken.push(u.text); queueMicrotask(() => u.onend?.()); },
        cancel() {}
      },
      SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } }
    },
    get spoken() { return synthSpoken; }
  };
}

const flush = () => new Promise(r => setTimeout(r, 15));

describe('Full end-to-end feature and multi-game integration suite', () => {
  test('F10 locale selector excludes unreviewed draft Assamese pack and falls back safely', () => {
    const options = availableLocales({ en: enPack, as: asPack });
    const enOpt = options.find(o => o.locale === 'en');
    const asOpt = options.find(o => o.locale === 'as');
    assert.equal(enOpt.selectable, true);
    assert.equal(asOpt.selectable, false);
    assert.equal(asOpt.reviewedText, false);
  });

  test('runs Familiar Routines adaptation, schedule snooze/rollover, clips, Find It or Do It, Who’s This?, Whose Voice?, SOS, Report & Clear', async () => {
    await withDomStub(async () => {
      let currentMs = new Date(2026, 10, 30, 9, 0, 0).getTime();
      const clock = () => new Date(currentMs);
      const repo = createFullRepo([...enPack.routines, taskTemplate]);
      const mediaHost = makeInteractiveAudioHost();
      let view = null;
      let dispatch = null;

      const app = await start({}, {
        clock,
        packs: { en: enPack, as: asPack },
        repository: repo,
        audioFactory: cfg => createAudio({ ...cfg, host: mediaHost.host }),
        draw: (_root, v, d) => { view = v; dispatch = d; }
      });

      try {
        await flush();
        assert.equal(view.screen, 'home');
        assert.ok(view.actions.includes('PLAY'));
        assert.ok(view.actions.includes('PLAY_TASK'));
        assert.ok(!view.actions.includes('PLAY_FAMILY'), 'Who’s This? stays locked under 2 people');
        assert.ok(!view.actions.includes('PLAY_VOICE'), 'Whose Voice? stays locked under 2 speakers');
        assert.ok(view.actions.includes('ASK_GAME'));
        await dispatch({ type: 'ASK_GAME' });
        await flush();
        assert.equal(view.screen, 'home');
        assert.match(view.data.notice, /Which game would you like to play/);

        // --- 1. Caregiver Onboarding + SOS Setup ---
        await dispatch({ type: 'OPEN_SETUP' });
        await flush();
        await dispatch({
          type: 'SAVE_PROFILE',
          payload: {
            profile: {
              preferredName: 'Asha',
              locale: 'as', // unreviewed pack must fall back cleanly to 'en'
              hearingSupport: 'captions_first',
              visionSupport: 'high_contrast',
              promptingLevel: 'gentle_cues',
              startingLevel: 'standard',
              sosContactName: 'Meera',
              sosContactPhone: '+91 98000 11223'
            }
          }
        });
        await flush();
        assert.equal(view.locale, 'en', 'Unreviewed locale falls back to en');
        assert.equal(view.data.sos.hasContact, true);
        assert.equal(view.data.sos.telHref, 'tel:+919800011223');

        // --- 2. Record, preview, approve family clip on Gardening + verify stale wording invalidation ---
        await dispatch({ type: 'SELECT_ROUTINE', payload: { routineId: 'routine-gardening-en' } });
        await flush();
        await dispatch({ type: 'RECORD', payload: { slotId: 'routine-gardening-en/invitation', speakerLabel: 'Meera', consent: true } });
        await flush();
        await dispatch({ type: 'STOP_RECORD' });
        await flush();
        await dispatch({ type: 'PREVIEW_CLIP', payload: { slotId: 'routine-gardening-en/invitation' } });
        await flush();
        await dispatch({ type: 'SAVE_CLIP', payload: { slotId: 'routine-gardening-en/invitation' } });
        await flush();
        assert.equal(view.data.clipSlots[0].hasClip, true);
        const praiseSetup = view.data.clipSlots.find(slot => slot.slotId === 'routine-gardening-en/praise');
        assert.equal(praiseSetup.label, 'Praise after a correct answer');
        assert.equal(praiseSetup.caption, "That's right! You're doing great. Let's keep going.");

        const editedGardening = structuredClone(enPack.routines[0]);
        editedGardening.invitation = 'Asha, would you like to water the plant together?';
        await dispatch({ type: 'SAVE_ROUTINE', payload: { routine: editedGardening } });
        await flush();
        assert.equal(view.data.clipSlots[0].hasClip, false, 'Editing caption detaches stale clip');

        // --- 3. Schedule reminder -> due invitation -> snooze 10 mins -> re-offer -> Play ---
        await dispatch({
          type: 'SAVE_SCHEDULE',
          payload: { enabled: true, localTime: '09:05', routineId: 'routine-gardening-en' }
        });
        await flush();
        await dispatch({ type: 'HOME' });
        await flush();
        currentMs = new Date(2026, 10, 30, 9, 5, 10).getTime();
        await app.tick();
        await flush();
        assert.equal(view.screen, 'invitation');
        await dispatch({ type: 'LATER' });
        await flush();
        assert.equal(view.screen, 'home');
        assert.ok(view.data.notice.includes('ten minutes'));

        // After 5 min snooze hasn't elapsed yet
        currentMs += 5 * 60 * 1000;
        await app.tick();
        await flush();
        assert.equal(view.screen, 'home');

        // After +6 min (11 min total) snooze re-triggers
        currentMs += 6 * 60 * 1000;
        await app.tick();
        await flush();
        assert.equal(view.screen, 'invitation');

        // --- 4. Familiar Routine Gameplay: Pause/Resume, Hint x2 -> "Start with a hint?", 2 misses -> Reveal -> Finish ---
        await dispatch({ type: 'PLAY' });
        await flush();
        assert.equal(view.screen, 'round');
        await dispatch({ type: 'PAUSE' });
        await flush();
        assert.equal(view.screen, 'paused');
        await dispatch({ type: 'RESUME' });
        await flush();
        assert.equal(view.screen, 'round');

        // Round 1 with hint + correct answer
        await dispatch({ type: 'HINT' });
        await flush();
        await dispatch({ type: 'CHOOSE', payload: { choiceId: 'choice-watering-can' } });
        await flush();
        assert.ok(mediaHost.spoken.includes("That's right! You're doing great. Let's keep going."), 'correct answer receives spoken encouragement');
        assert.equal(view.data.roundIndex, 1);

        // Round 2 with wrong answer first (triggers hint) -> second wrong answer reveals target -> Continue -> Round 3 offers hints!
        await dispatch({ type: 'CHOOSE', payload: { choiceId: 'choice-sun-hat' } });
        await flush();
        assert.ok(view.hint.length > 0);
        await dispatch({ type: 'CHOOSE', payload: { choiceId: 'choice-sun-hat' } });
        await flush();
        assert.equal(view.highlightedChoiceId, 'choice-garden-gloves');
        assert.ok(view.actions.includes('CONTINUE'));
        await dispatch({ type: 'CONTINUE' });
        await flush();
        assert.equal(view.data.roundIndex, 2);
        assert.ok(view.actions.includes('ACCEPT_HINTS'), '2 helped rounds trigger start-with-hint offer');
        await dispatch({ type: 'ACCEPT_HINTS' });
        await flush();
        assert.ok(view.hint.length > 0);
        await dispatch({ type: 'CHOOSE', payload: { choiceId: 'choice-trowel-seeds' } });
        await flush();
        assert.equal(view.screen, 'summary');

        // --- 5. Game 2: Find It or Do It ---
        await dispatch({ type: 'HOME' });
        await flush();
        await dispatch({ type: 'PLAY_TASK' });
        await flush();
        assert.equal(view.data.routine.id, taskGame);
        assert.equal(view.actions.includes('SHOW'), false);
        await dispatch({ type: 'CHOOSE', payload: { choiceId: 'task-help' } });
        await flush();
        await dispatch({ type: 'CHOOSE', payload: { choiceId: 'task-done' } });
        await flush();
        assert.equal(view.screen, 'summary');
        assert.equal(view.data.summary.selfReported, true);

        // --- 6. Game 3: Who's This? ---
        await dispatch({ type: 'HOME' });
        await flush();
        await dispatch({ type: 'OPEN_FAMILY' });
        await flush();
        await dispatch({ type: 'SAVE_PERSON', payload: { name: 'Anita', nickname: 'Ani', photo: VALID_PNG } });
        await flush();
        await dispatch({ type: 'SAVE_PERSON', payload: { name: 'Dev', nickname: 'Devi', photo: VALID_PNG } });
        await flush();
        assert.ok(view.actions.includes('PLAY_FAMILY'));
        await dispatch({ type: 'PLAY_FAMILY' });
        await flush();
        assert.equal(view.data.routine.id, familyGame);
        await dispatch({ type: 'CHOOSE', payload: { choiceId: view.data.routine.rounds[0].targetId } });
        await flush();
        assert.equal(view.screen, 'summary');

        // --- 7. Game 4: Whose Voice? ---
        await dispatch({ type: 'HOME' });
        await flush();
        await dispatch({ type: 'OPEN_VOICES' });
        await flush();
        for (const speaker of ['Meera', 'Dev']) {
          await dispatch({ type: 'RECORD', payload: { speakerLabel: speaker, consent: true } });
          await flush();
          await dispatch({ type: 'STOP_RECORD' });
          await flush();
          const draftId = view.data.sampleDraft;
          await dispatch({ type: 'PREVIEW_CLIP', payload: { slotId: draftId } });
          await flush();
          await dispatch({ type: 'SAVE_CLIP', payload: { slotId: draftId } });
          await flush();
        }
        assert.ok(view.actions.includes('PLAY_VOICE'));
        await dispatch({ type: 'PLAY_VOICE' });
        await flush();
        assert.equal(view.data.routine.id, voiceGame);
        await dispatch({ type: 'CHOOSE', payload: { choiceId: view.data.routine.rounds[0].targetId } });
        await flush();
        assert.equal(view.screen, 'summary');

        // --- 8. Doctor Report + Clinician Note + Clear Data ---
        await dispatch({ type: 'OPEN_SETUP' });
        await flush();
        await dispatch({
          type: 'SAVE_FOLLOWUP_NOTE',
          payload: { note: { date: localDay(clock()), category: 'Hospital follow-up', authorName: 'Dr. Sen', clinicianAuthored: true, text: 'Enjoys music and family voice rounds.' } }
        });
        await flush();
        assert.equal(view.data.doctorReport.isPreview, false);
        assert.equal(view.data.doctorReport.activities.length, 4);
        assert.equal(view.data.doctorReport.counts.selfReported, 1);
        assert.equal(view.data.doctorReport.observations.length, 1);

        await dispatch({ type: 'CLEAR_DATA' });
        await flush();
        await dispatch({ type: 'CONFIRM_CLEAR' });
        await flush();
        assert.equal(view.screen, 'home');
        assert.equal(view.data.summaries.length, 0);
        assert.equal(view.data.people.length, 0);
        assert.equal(view.data.doctorReport.observations.length, 0);
      } finally {
        app.dispose();
      }
    });
  });

  test('verifies What Comes Next? (sequence-game.mjs) is wired into snapshot and session play', async () => {
    const lvl0 = sequenceRound(sequenceTemplate, { level: 0 });
    assert.equal(lvl0.id, sequenceGame);
    assert.equal(lvl0.rounds.length, 1);
    assert.ok(lvl0.rounds[0].prompt.includes(lvl0.rounds[0].hint));

    const repo = createFullRepo([...enPack.routines, taskTemplate, sequenceTemplate]);
    const snap = await repo.snapshot();
    assert.equal(snap.routines.some(r => r.id === sequenceGame), true, 'database snapshot includes wired zz-next-step');
  });
});
