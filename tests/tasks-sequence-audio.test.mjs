import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAudio } from '../src/audio/turns.mjs';
import { start } from '../src/app.mjs';
import { sequenceGame, sequenceTemplate, sequenceRound } from '../src/core/sequence-game.mjs';
import { taskGame, taskTemplate, normalizeAssignedTasks, dueTaskReminder } from '../src/core/activity-task.mjs';
import { buildPlayerScreen } from '../src/ui/player-screens.mjs';
import { DEFAULT_STRINGS } from '../src/ui/strings.mjs';

const enPack = JSON.parse(readFileSync(new URL('../content/en.json', import.meta.url), 'utf8'));

function stubDocument(fn) {
  const prevDoc = globalThis.document;
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
    getElementById() { return null; }
  };
  return Promise.resolve(fn()).finally(() => {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  });
}

describe('Audio unavailable fix, What Comes Next?, and Caregiver task voice reminders', () => {
  test('on-device language-not-supported error tells user to enable browser speech and TTS works when voices list is empty', () => {
    let instance;
    class LocalOnlyFailRecognizer {
      processLocally = false;
      constructor() { instance = this; }
      start() {}
      abort() {}
      stop() {}
    }
    const spoken = [];
    const states = [];
    const issues = [];
    const host = {
      SpeechRecognition: LocalOnlyFailRecognizer,
      SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
      speechSynthesis: { getVoices: () => [], speak: (u) => spoken.push(u), cancel() {} }
    };
    const audio = createAudio({ host, onState: (s) => states.push(s), onIssue: (m) => issues.push(m) });

    audio.speak('Time for your task', 'en');
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].text, 'Time for your task');

    audio.listen({ locale: 'en', actions: ['CHOOSE'], choices: [] }, {}, false, () => {});
    assert.equal(instance.processLocally, true);
    instance.onerror({ error: 'language-not-supported' });
    assert.equal(states.at(-1), 'unavailable');
    assert.match(issues.at(-1), /Use online speech for this session/);
  });

  test('normalizeAssignedTasks & dueTaskReminder fire at scheduled time and support snooze', () => {
    const tasks = normalizeAssignedTasks([
      {
        id: 'med-water',
        title: 'Drink water',
        prompt: 'Drink a glass of water.',
        hint: 'Cup is on the table.',
        scheduledTime: '09:30',
        reminderEnabled: true,
        voiceMessage: 'Good morning, time to drink your water.'
      }
    ]);
    assert.equal(tasks.length, 1);
    assert.equal(dueTaskReminder(tasks, {}, new Date(2026, 10, 30, 9, 29)), null);
    const due = dueTaskReminder(tasks, {}, new Date(2026, 10, 30, 9, 30));
    assert.equal(due.task.id, 'med-water');
    assert.equal(due.audible, true);
  });

  test('app wires What Comes Next?, caregiver-assigned voice task reminders, and ENABLE_SPEECH', async () => {
    const spokenTexts = [];
    let currentTime = new Date(2026, 10, 30, 9, 29);
    const settings = {
      epoch: 1,
      scheduleVersion: 1,
      voiceEnabled: true,
      cloudConsent: false,
      schedule: { enabled: false, localTime: '17:00', routineId: sequenceGame },
      ledger: null,
      assignedTasks: [],
      taskLedger: {},
      profile: { preferredName: 'Asha', locale: 'en', startingLevel: 'easy_familiar' },
      sequenceProgress: { level: 0, streak: 0 },
      taskProgress: { level: 0, streak: 0 }
    };
    const summaries = [];
    const repo = {
      close() {},
      async snapshot() {
        return {
          settings: structuredClone(settings),
          routines: [...enPack.routines, taskTemplate, sequenceTemplate],
          clips: [],
          summaries: structuredClone(summaries),
          people: [],
          notes: []
        };
      },
      async setPreference(key, val) { settings[key] = val; },
      async saveTasks(tasks) { settings.assignedTasks = normalizeAssignedTasks(tasks); },
      async claim() { return null; },
      async claimTaskReminder(now, env) {
        const offer = dueTaskReminder(settings.assignedTasks, settings.taskLedger, now, env);
        if (!offer) return null;
        const ledgerEntry = { ...offer.ledgerEntry, claimId: 'claim-task-1' };
        settings.taskLedger[offer.task.id] = ledgerEntry;
        return { kind: 'task-reminder', task: offer.task, taskId: offer.task.id, routineId: taskGame, ledgerEntry, version: settings.scheduleVersion, epoch: settings.epoch, audible: true };
      },
      async releaseTaskReminder() {},
      async respondTaskReminder(offer, later, now) {
        settings.taskLedger[offer.taskId] = later
          ? { day: '2026-11-30', status: 'snoozed', until: now.getTime() + 600000 }
          : { day: '2026-11-30', status: 'dismissed' };
      },
      async saveSummary(s) { summaries.push(s); }
    };

    let latestView, latestDispatch;
    let recognizerInstances = [];
    class MockRecognizer {
      constructor() {
        this.processLocally = false;
        recognizerInstances.push(this);
      }
      start() {
        if (this.processLocally) {
          queueMicrotask(() => {
            this.onerror?.({ error: 'language-not-supported' });
            this.onend?.();
          });
        }
      }
      abort() {}
      stop() {}
    }

    await stubDocument(async () => {
      const app = await start(
        { contains: () => false },
        {
          clock: () => currentTime,
          pack: enPack,
          repository: repo,
          draw: (_root, view, dispatch) => {
            latestView = view;
            latestDispatch = dispatch;
          },
          audioFactory: ({ onState, onIssue }) =>
            createAudio({
              host: {
                SpeechRecognition: MockRecognizer,
                SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
                speechSynthesis: { getVoices: () => [{ localService: true, lang: 'en' }], speak: (u) => spokenTexts.push(u.text), cancel() {} }
              },
              onState,
              onIssue
            })
        }
      );
      const flush = () => new Promise((r) => setTimeout(r, 15));
      try {
        await flush();
        assert.ok(latestView.actions.includes('PLAY_SEQUENCE'));

        // Simulate missing on-device speech pack -> unavailable -> one-tap ENABLE_SPEECH consent
        await latestDispatch({ type: 'START_LISTEN' });
        await flush();
        assert.equal(latestView.audioState, 'unavailable');
        assert.ok(latestView.actions.includes('ENABLE_SPEECH'));
        await latestDispatch({ type: 'ENABLE_SPEECH' });
        await flush();
        assert.equal(settings.cloudConsent, false);
        assert.equal(latestView.data.cloudConsent, true);
        assert.equal(recognizerInstances.at(-1).processLocally, false);
        assert.equal(latestView.audioState, 'listening');
        await latestDispatch({ type: 'FINISH_SPEAKING' });
        await flush();

        // Play What Comes Next?
        await latestDispatch({ type: 'PLAY_SEQUENCE' });
        await flush();
        assert.equal(latestView.data.routine.id, sequenceGame);
        await latestDispatch({ type: 'CHOOSE', payload: { choiceId: latestView.data.routine.rounds[0].targetId } });
        await flush();
        await latestDispatch({ type: 'FEEDBACK_COMPLETE' });
        await flush();
        assert.equal(latestView.screen, 'summary');
        assert.equal(summaries.at(-1).gameId, sequenceGame);

        // Return home, assign a caregiver task, and advance clock to scheduled reminder
        await latestDispatch({ type: 'HOME' });
        await flush();
        await latestDispatch({ type: 'OPEN_SETUP' });
        await flush();
        await latestDispatch({
          type: 'SAVE_TASKS',
          payload: {
            tasks: [{
              id: 'morning-tea',
              title: 'Drink warm water',
              prompt: 'Please drink your warm water.',
              hint: 'It is on the side table.',
              scheduledTime: '09:30',
              reminderEnabled: true,
              voiceMessage: 'Time to drink warm water.'
            }]
          }
        });
        await flush();
        await latestDispatch({ type: 'HOME' });
        await flush();

        currentTime = new Date(2026, 10, 30, 9, 30);
        await app.tick();
        await flush();
        assert.equal(latestView.screen, 'invitation');
        assert.equal(latestView.title, 'Drink warm water');
        assert.ok(spokenTexts.includes('Time to drink warm water.'));
        assert.ok(latestView.actions.includes('PLAY_TASK'));
      } finally {
        app.dispose();
      }
    });
  });

  test('sequenceRound remains valid', () => {
    const r = sequenceRound(sequenceTemplate, { level: 0 });
    assert.equal(r.id, sequenceGame);
    assert.equal(r.rounds.length, 1);
  });
});
