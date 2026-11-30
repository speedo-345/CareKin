import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSosPhone, buildSosTargets } from '../src/core/sos.mjs';
import { makeView } from '../src/core/view.mjs';
import { taskGame, taskTemplate, prepareTask } from '../src/core/activity-task.mjs';
import { createSession, transition } from '../src/core/session.mjs';
import { nextProgress } from '../src/core/family.mjs';

describe('SOS contact validation and handoff targets', () => {
  test('validates E.164 and local phone numbers and builds tel/sms/wa.me links', () => {
    const valid = normalizeSosPhone(' +91 (98000) 11223 ');
    assert.equal(valid.valid, true);
    assert.equal(valid.dialable, '+919800011223');
    assert.equal(valid.digitsOnly, '919800011223');
    assert.equal(valid.hasCountryCode, true);

    const targets = buildSosTargets(
      { preferredName: 'Asha', sosContactName: 'Meera', sosContactPhone: '+91 98000 11223' },
      'Find It or Do It'
    );
    assert.equal(targets.hasContact, true);
    assert.equal(targets.telHref, 'tel:+919800011223');
    assert.ok(targets.smsHref.startsWith('sms:+919800011223?body='));
    assert.ok(targets.whatsappHref.startsWith('https://wa.me/919800011223?text='));
    assert.ok(targets.messageText.includes('Asha'));
    assert.ok(targets.messageText.includes('Find It or Do It'));
  });

  test('rejects short or malformed numbers and handles missing contact safely', () => {
    assert.equal(normalizeSosPhone('').valid, false);
    assert.equal(normalizeSosPhone('').empty, true);
    assert.equal(normalizeSosPhone('123').valid, false);
    assert.equal(normalizeSosPhone('call-me-now').valid, false);

    const missing = buildSosTargets({ preferredName: 'Asha', sosContactName: 'Meera', sosContactPhone: '' });
    assert.equal(missing.hasContact, false);
    assert.equal(missing.telHref, null);
    assert.equal(missing.smsHref, null);
    assert.equal(missing.whatsappHref, null);
  });
});

describe('SOS and Doctor report view integration', () => {
  const baseModel = {
    screen: 'home',
    routine: taskTemplate,
    audioState: 'idle',
    session: null,
    notice: '',
    draft: null,
    summary: null,
    confirmClear: false,
    strings: {},
    localeOptions: [{ locale: 'en', label: 'English', reviewed: true }],
    snapshot: {
      routines: [taskTemplate],
      clips: [],
      people: [],
      summaries: [
        {
          id: 's1',
          routineTitle: 'Find It or Do It',
          gameId: taskGame,
          localDate: '2026-11-29',
          endedAt: 2000,
          attemptedRounds: 1,
          hintsRequested: 0,
          outcome: 'finished',
          result: 'independent',
          selfReported: true,
          steps: ['independent']
        },
        {
          id: 's2',
          routineTitle: 'Water the balcony plant',
          localDate: '2026-11-28',
          endedAt: 1000,
          attemptedRounds: 1,
          hintsRequested: 1,
          outcome: 'stopped',
          result: 'stopped'
        }
      ],
      notes: [
        {
          id: 'n1',
          date: '2026-11-29',
          category: 'Hospital follow-up',
          authorName: 'Dr. A. Sen',
          clinicianAuthored: true,
          text: 'Continue morning self-reported prompts.',
          createdAt: 3000
        }
      ],
      settings: {
        schedule: { enabled: false, localTime: '09:00', routineId: taskGame },
        voiceEnabled: false,
        cloudConsent: false,
        profile: { preferredName: 'Asha', sosContactName: 'Meera', sosContactPhone: '+91 98000 11223' }
      }
    }
  };

  test('elder screens include SOS action and SOS screen exposes call/sms/whatsapp + cancel', () => {
    const homeView = makeView(baseModel);
    assert.ok(homeView.actions.includes('SOS'));
    assert.ok(homeView.actions.includes('PLAY'));
    assert.ok(homeView.actions.includes('PLAY_TASK'));

    const sosView = makeView({ ...baseModel, screen: 'sos' });
    assert.deepEqual(sosView.actions, ['SOS_CALL', 'SOS_SMS', 'SOS_WHATSAPP', 'CANCEL_SOS', 'REPEAT', 'START_LISTEN']);
    assert.ok(sosView.prompt.includes('Meera'));
  });

  test('missing SOS contact guides to caregiver setup without broken links', () => {
    const noContactModel = structuredClone(baseModel);
    noContactModel.snapshot.settings.profile.sosContactPhone = '';
    const sosView = makeView({ ...noContactModel, screen: 'sos' });
    assert.equal(sosView.data.sos.hasContact, false);
    assert.deepEqual(sosView.actions, ['OPEN_SETUP', 'CANCEL_SOS', 'REPEAT']);
  });

  test('doctorReport aggregates saved summaries, self-reported completions, and clinician notes', () => {
    const cgView = makeView({ ...baseModel, screen: 'caregiver' });
    assert.equal(cgView.data.doctorReport.isPreview, false);
    assert.equal(cgView.data.doctorReport.caregiverAuthorized, true);
    assert.equal(cgView.data.doctorReport.counts.independent, 1);
    assert.equal(cgView.data.doctorReport.counts.stopped, 1);
    assert.equal(cgView.data.doctorReport.counts.selfReported, 1);
    assert.equal(cgView.data.doctorReport.observations[0].authorName, 'Dr. A. Sen');
    assert.equal(cgView.data.doctorReport.observations[0].clinicianAuthored, true);
    assert.ok(cgView.actions.includes('SAVE_FOLLOWUP_NOTE'));
  });
});

describe('Game 2 (Find It or Do It) core mechanics & difficulty checks', () => {
  test('prepareTask sets level 0 inline hint and level 1 omits inline hint, independent of Who’s This?', () => {
    const lvl0 = prepareTask(taskTemplate, 0);
    assert.ok(lvl0.rounds[0].prompt.includes(taskTemplate.rounds[0].hint));
    const lvl1 = prepareTask(taskTemplate, 1);
    assert.equal(lvl1.rounds[0].prompt.includes(taskTemplate.rounds[0].hint), false);

    let s = createSession(lvl1);
    s = transition(s, { type: 'HINT' });
    assert.equal(s.assist, 'hint');
    assert.equal(s.hintsRequested, 1);
    s = transition(s, { type: 'CHOOSE', payload: { choiceId: 'task-done' } });
    assert.equal(s.phase, 'feedback');
    s = transition(s, { type: 'FEEDBACK_COMPLETE' });
    assert.equal(s.phase, 'summary');
    assert.equal(s.outcome, 'finished');
    assert.equal(s.attemptedRounds, 1);

    const progressUp = nextProgress({ level: 0, streak: 1 }, 'independent');
    assert.equal(progressUp.level, 1);
    const progressDown = nextProgress({ level: 1, streak: -1 }, 'assisted');
    assert.equal(progressDown.level, 0);
  });
});
