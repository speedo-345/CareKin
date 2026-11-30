import { render } from './render.mjs';

function svgDataUri(svgMarkup) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgMarkup)}`;
}

const IMG_WATERING_CAN = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect x="35" y="34" width="46" height="38" rx="6" fill="#2e7d5b"/><path d="M81 48 L108 30 L112 36 L81 58 Z" fill="#2e7d5b"/><path d="M35 42 C18 42 18 66 35 66" fill="none" stroke="#1f5e43" stroke-width="6"/><ellipse cx="110" cy="33" rx="5" ry="7" fill="#1f5e43"/></svg>'
);

const IMG_TROWEL = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><path d="M22 65 L52 35 L70 48 L36 74 Z" fill="#6b7280"/><rect x="64" y="25" width="32" height="11" rx="5" transform="rotate(-35 64 25)" fill="#8b5a2b"/></svg>'
);

const IMG_GLOVES = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect x="34" y="26" width="38" height="44" rx="10" fill="#d97706"/><rect x="26" y="40" width="14" height="22" rx="6" fill="#b45309"/></svg>'
);

const IMG_HAT = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><ellipse cx="60" cy="58" rx="44" ry="12" fill="#e5c07b"/><path d="M36 56 C38 28 82 28 84 56 Z" fill="#d4a359"/></svg>'
);

const PORTRAIT_MEERA = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#eaf4ef"/><circle cx="60" cy="46" r="22" fill="#d9a074"/><path d="M26 106 C28 78 92 78 94 106" fill="#246148"/><path d="M36 44 C36 22 84 22 84 44" fill="#2b2623"/></svg>'
);

const PORTRAIT_ROHAN = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#eef4f7"/><circle cx="60" cy="46" r="22" fill="#c98f63"/><path d="M26 106 C28 78 92 78 94 106" fill="#3a6b82"/><path d="M38 40 C40 24 80 24 82 40" fill="#22201e"/></svg>'
);

const PORTRAIT_ASHA = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#fff6dc"/><circle cx="60" cy="46" r="22" fill="#d69c70"/><path d="M26 106 C28 78 92 78 94 106" fill="#9c6100"/><path d="M36 46 C36 22 84 22 84 46" fill="#7a7772"/></svg>'
);

const MOCK_SAMPLE_PORTRAITS = [
  { id: 'sample-meera', label: 'Meera', photo: PORTRAIT_MEERA },
  { id: 'sample-rohan', label: 'Rohan', photo: PORTRAIT_ROHAN },
  { id: 'sample-asha', label: 'Asha', photo: PORTRAIT_ASHA }
];

const MOCK_WHOS_THIS = [
  {
    id: 'person-meera',
    name: 'Meera',
    nickname: 'Didi',
    relation: 'Your granddaughter',
    photo: PORTRAIT_MEERA
  },
  {
    id: 'person-rohan',
    name: 'Rohan',
    nickname: 'Babu',
    relation: 'Your son',
    photo: PORTRAIT_ROHAN
  }
];

const MOCK_PROFILE = {
  preferredName: 'Asha',
  locale: 'en',
  hearingSupport: 'loud_clear',
  visionSupport: 'standard',
  promptingLevel: 'gentle_cues',
  startingLevel: 'easy_familiar',
  sosContactName: 'Meera Sharma',
  sosContactPhone: '+91 98000 11223'
};

const MOCK_DOCTOR_REPORT = {
  isPreview: true,
  caregiverAuthorized: true,
  range: '14d',
  startDate: '2026-11-16',
  endDate: '2026-11-29',
  trend: [
    { date: '2026-11-24', independent: 1, assisted: 1, skipped: 0, stopped: 0 },
    { date: '2026-11-26', independent: 2, assisted: 0, skipped: 0, stopped: 0 },
    { date: '2026-11-27', independent: 0, assisted: 1, skipped: 0, stopped: 1 },
    { date: '2026-11-28', independent: 1, assisted: 1, skipped: 1, stopped: 0 },
    { date: '2026-11-29', independent: 2, assisted: 0, skipped: 0, stopped: 0 }
  ],
  counts: { independent: 6, assisted: 3, skipped: 1, stopped: 1, selfReported: 2 },
  activities: [
    {
      id: 'sample-1',
      localDate: '2026-11-29',
      routineTitle: 'Find It or Do It',
      gameId: 'zz-find-or-do',
      attemptedRounds: 1,
      hintsRequested: 0,
      outcome: 'finished',
      result: 'independent',
      selfReported: true,
      steps: ['independent']
    },
    {
      id: 'sample-2',
      localDate: '2026-11-28',
      routineTitle: 'Water the balcony plant',
      attemptedRounds: 2,
      hintsRequested: 1,
      outcome: 'finished',
      result: 'assisted',
      selfReported: false,
      steps: []
    }
  ],
  observations: [
    {
      id: 'obs-1',
      date: '2026-11-29',
      category: 'Hospital follow-up',
      authorName: 'Dr. A. Sen',
      clinicianAuthored: true,
      text: 'Enjoys two morning rounds with Meera’s recorded greeting; continue short two-choice pace.'
    },
    {
      id: 'obs-2',
      date: '2026-11-27',
      category: 'Support & communication',
      authorName: 'Dr. A. Sen',
      clinicianAuthored: true,
      text: 'Larger text and slower spoken cues help following multi-step prompts without rushing.'
    }
  ]
};

const MOCK_ROUTINES = [
  {
    id: 'routine-gardening-en',
    title: 'Water the balcony plants',
    locale: 'en',
    rounds: [
      {
        id: 'round-gardening-water-en',
        prompt: 'Which would you use to water the plant?',
        choices: [
          {
            id: 'choice-watering-can',
            label: 'The little watering can',
            aliases: ['watering can', 'the can', 'little can'],
            image: IMG_WATERING_CAN
          },
          {
            id: 'choice-trowel',
            label: 'The small trowel',
            aliases: ['trowel', 'small trowel', 'shovel'],
            image: IMG_TROWEL
          }
        ],
        targetId: 'choice-watering-can',
        hint: 'The one that holds water and has a spout — perfect for the pot.'
      },
      {
        id: 'round-gardening-gloves-en',
        prompt: 'Which would you put on to protect your hands while gardening?',
        choices: [
          {
            id: 'choice-garden-gloves',
            label: 'The garden gloves',
            aliases: ['gloves', 'garden gloves'],
            image: IMG_GLOVES
          },
          {
            id: 'choice-sun-hat',
            label: 'The sun hat',
            aliases: ['hat', 'sun hat'],
            image: IMG_HAT
          }
        ],
        targetId: 'choice-garden-gloves',
        hint: 'It goes over your hands and keeps the soil off your skin.'
      }
    ]
  },
  {
    id: 'routine-table-en',
    title: 'Set the table for lunch',
    locale: 'en',
    rounds: [
      {
        id: 'round-table-drink-en',
        prompt: 'Which would you put out for someone to drink from?',
        choices: [
          { id: 'choice-glass', label: 'The glass', aliases: ['glass', 'cup'] },
          { id: 'choice-plate', label: 'The plate', aliases: ['plate'] }
        ],
        targetId: 'choice-glass',
        hint: 'It holds a drink — you fill it with water or juice.'
      }
    ]
  }
];

const PRESETS = {
  home: {
    label: 'Home',
    view: {
      screen: 'home',
      title: 'Water the balcony plants',
      prompt: 'Hello! Ready to play?',
      locale: 'en',
      speakerLabel: 'Meera',
      caption: 'Would you like to play our plant game?',
      audioState: 'idle',
      actions: ['PLAY', 'LATER', 'SOS', 'OPEN_SETUP', 'SET_VOICE_PREFERENCE'],
      data: {
        routine: MOCK_ROUTINES[0],
        voicePreference: true,
        sos: {
          hasContact: true,
          contactName: 'Meera Sharma',
          contactPhone: '+91 98000 11223',
          hasCountryCode: true,
          messageText: 'SOS help request from Asha (via Familiar Play). Please call or check in as soon as possible.',
          telHref: 'tel:+919800011223',
          smsHref: 'sms:+919800011223?body=SOS%20help%20request',
          whatsappHref: 'https://wa.me/919800011223?text=SOS%20help%20request'
        }
      }
    }
  },
  invitation: {
    label: 'Invitation (Meera)',
    view: {
      screen: 'invitation',
      title: 'Daily invitation',
      prompt: 'Would you like to play our plant game?',
      locale: 'en',
      speakerLabel: 'Meera',
      caption: 'Would you like to play our plant game?',
      audioState: 'speaking',
      actions: ['PLAY', 'LATER', 'DISMISS', 'REPEAT', 'OPEN_SETUP'],
      data: { routine: MOCK_ROUTINES[0] }
    }
  },
  invitationDeviceVoice: {
    label: 'Invitation (Device voice)',
    view: {
      screen: 'invitation',
      title: 'Daily invitation',
      prompt: 'You have an invitation waiting.',
      locale: 'en',
      speakerLabel: 'Device voice',
      caption: 'Would you like to play Water the balcony plants?',
      audioState: 'idle',
      actions: ['PLAY', 'LATER', 'DISMISS'],
      data: { usingDeviceVoice: true, routine: MOCK_ROUTINES[0] }
    }
  },
  round: {
    label: 'Round 1',
    view: {
      screen: 'round',
      title: 'Water the balcony plants',
      prompt: 'Which would you use to water the plant?',
      locale: 'en',
      choices: MOCK_ROUTINES[0].rounds[0].choices,
      audioState: 'listening',
      caption: 'Which would you use to water the plant?',
      actions: ['CHOOSE', 'HINT', 'REPEAT', 'SHOW', 'SKIP', 'PAUSE', 'END', 'FINISH_SPEAKING'],
      data: { routine: MOCK_ROUTINES[0], roundIndex: 0, roundCount: 2 }
    }
  },
  roundHint: {
    label: 'Round (Hint)',
    view: {
      screen: 'round',
      title: 'Water the balcony plants',
      prompt: 'Which would you use to water the plant?',
      locale: 'en',
      choices: MOCK_ROUTINES[0].rounds[0].choices,
      speakerLabel: 'Meera',
      caption: 'The one that holds water and has a spout — perfect for the pot.',
      audioState: 'speaking',
      hint: 'The one that holds water and has a spout — perfect for the pot.',
      highlightedChoiceId: 'choice-watering-can',
      actions: ['CHOOSE', 'REPEAT', 'SHOW', 'SKIP', 'PAUSE', 'END'],
      data: { routine: MOCK_ROUTINES[0], roundIndex: 0, roundCount: 2 }
    }
  },
  roundReveal: {
    label: 'Round (Reveal)',
    view: {
      screen: 'round',
      title: 'Water the balcony plants',
      prompt: 'Here it is — the right one. Would you like to continue or finish?',
      locale: 'en',
      choices: MOCK_ROUTINES[0].rounds[0].choices,
      highlightedChoiceId: 'choice-watering-can',
      caption: 'Here it is — the right one. The little watering can.',
      audioState: 'idle',
      actions: ['CONTINUE', 'END'],
      data: { routine: MOCK_ROUTINES[0], roundIndex: 0, roundCount: 2 }
    }
  },
  roundOfferHints: {
    label: 'Round (Offer Hints)',
    view: {
      screen: 'round',
      title: 'Water the balcony plants',
      prompt: 'Would you like to start with a hint next time?',
      locale: 'en',
      choices: MOCK_ROUTINES[0].rounds[1].choices,
      audioState: 'idle',
      actions: ['ACCEPT_HINTS', 'DECLINE_HINTS', 'SKIP', 'END'],
      data: { routine: MOCK_ROUTINES[0], roundIndex: 1, roundCount: 2 }
    }
  },
  roundMissingImg: {
    label: 'Round (Missing img)',
    view: {
      screen: 'round',
      title: 'Water the balcony plants',
      prompt: 'Which would you use to water the plant?',
      locale: 'en',
      choices: [
        { id: 'choice-watering-can', label: 'The little watering can', image: 'assets/images/does-not-exist.svg' },
        { id: 'choice-trowel', label: 'The small trowel', image: 'assets/images/missing-trowel.svg' }
      ],
      audioState: 'idle',
      actions: ['CHOOSE', 'HINT', 'REPEAT', 'SHOW', 'SKIP', 'PAUSE', 'END', 'START_LISTEN'],
      data: { routine: MOCK_ROUTINES[0], roundIndex: 0, roundCount: 2 }
    }
  },
  roundUnavailableAudio: {
    label: 'Round (No speech)',
    view: {
      screen: 'round',
      title: 'Water the balcony plants',
      prompt: 'Which would you use to water the plant?',
      locale: 'en',
      choices: MOCK_ROUTINES[0].rounds[0].choices,
      audioState: 'unavailable',
      caption: 'Microphone unavailable — tap a picture below to choose.',
      actions: ['CHOOSE', 'HINT', 'SHOW', 'SKIP', 'PAUSE', 'END'],
      data: { routine: MOCK_ROUTINES[0], roundIndex: 0, roundCount: 2 }
    }
  },
  roundLongText: {
    label: 'Round (Long text)',
    view: {
      screen: 'round',
      title: 'বাৰান্দাৰ গছপুলিত পানী দিয়া আৰু যত্ন লোৱা দৈনন্দিন কাম',
      prompt: 'গছপুলিটোত পানী দিবলৈ আপুনি তলৰ কোনটো বস্তু ব্যৱহাৰ কৰিব?',
      locale: 'as',
      choices: [
        { id: 'choice-watering-can', label: 'পানী দিবলৈ ব্যৱহাৰ কৰা সৰু পাত্ৰটো (Watering can with long spout)' },
        { id: 'choice-trowel', label: 'মাটি খান্দিবলৈ ব্যৱহাৰ কৰা সৰু বেলচাখন (Small hand trowel for planting)' }
      ],
      audioState: 'listening',
      caption: 'গছপুলিটোত পানী দিবলৈ আপুনি তলৰ কোনটো বস্তু ব্যৱহাৰ কৰিব? আপুনি ক’ব পাৰে বা ছবিত টিপিব পাৰে।',
      actions: ['CHOOSE', 'HINT', 'REPEAT', 'SHOW', 'SKIP', 'PAUSE', 'END', 'FINISH_SPEAKING'],
      data: { routine: MOCK_ROUTINES[0], roundIndex: 0, roundCount: 2 }
    }
  },
  paused: {
    label: 'Paused',
    view: {
      screen: 'paused',
      title: 'Water the balcony plants',
      prompt: 'Game paused',
      locale: 'en',
      audioState: 'idle',
      caption: 'Listening and audio are paused.',
      actions: ['RESUME', 'REPEAT', 'END']
    }
  },
  summary: {
    label: 'Summary',
    view: {
      screen: 'summary',
      title: 'Well done!',
      prompt: 'Thank you for playing Water the balcony plants.',
      locale: 'en',
      audioState: 'idle',
      actions: ['PLAY', 'HOME', 'OPEN_SETUP'],
      data: {
        summary: {
          routineTitle: 'Water the balcony plants',
          localDate: '2026-11-29',
          attemptedRounds: 2,
          hintsRequested: 1,
          outcome: 'finished'
        }
      }
    }
  },
  caregiver: {
    label: 'Caregiver Dashboard',
    view: {
      screen: 'caregiver',
      title: 'Caregiver setup',
      locale: 'en',
      speakerLabel: 'Meera',
      audioState: 'idle',
      actions: [
        'HOME',
        'SAVE_ROUTINE',
        'SAVE_SCHEDULE',
        'RECORD',
        'STOP_RECORD',
        'PREVIEW_CLIP',
        'SAVE_CLIP',
        'DELETE_CLIP',
        'DELETE_PROFILE',
        'PREVIEW_INVITE',
        'SET_VOICE_PREFERENCE',
        'SET_CLOUD_CONSENT',
        'CLEAR_DATA',
        'CONFIRM_CLEAR',
        'SAVE_PROFILE',
        'SAVE_WHOS_THIS_ITEM',
        'DELETE_WHOS_THIS_ITEM',
        'SET_REPORT_RANGE',
        'SAVE_FOLLOWUP_NOTE'
      ],
      data: {
        activeCaregiverTab: 'overview',
        profile: MOCK_PROFILE,
        whosThis: MOCK_WHOS_THIS,
        samplePortraits: MOCK_SAMPLE_PORTRAITS,
        doctorReport: MOCK_DOCTOR_REPORT,
        routine: MOCK_ROUTINES[0],
        routines: MOCK_ROUTINES,
        locales: [
          { locale: 'en', label: 'English', reviewed: true },
          { locale: 'as', label: 'Assamese (Draft - unreviewed)', reviewed: false }
        ],
        schedule: {
          enabled: true,
          localTime: '09:30',
          routineId: 'routine-gardening-en'
        },
        voiceProfile: {
          id: 'profile-meera',
          speakerLabel: 'Meera',
          consent: true
        },
        clips: {
          'routine-gardening-en/invitation': { hasClip: true, hasPendingClip: false, stale: false },
          'routine-gardening-en/round-gardening-water-en/hint': { hasClip: true, hasPendingClip: false, stale: false },
          'routine-gardening-en/round-gardening-gloves-en/hint': { hasClip: false, hasPendingClip: false, stale: true }
        },
        voicePreference: true,
        cloudConsent: false,
        summaries: [
          {
            routineTitle: 'Water the balcony plants',
            localDate: '2026-11-29',
            attemptedRounds: 2,
            hintsRequested: 0,
            outcome: 'finished'
          },
          {
            routineTitle: 'Set the table for lunch',
            localDate: '2026-11-28',
            attemptedRounds: 3,
            hintsRequested: 1,
            outcome: 'finished'
          },
          {
            routineTitle: 'Water the balcony plants',
            localDate: '2026-11-27',
            attemptedRounds: 1,
            hintsRequested: 1,
            outcome: 'stopped'
          }
        ]
      }
    }
  },
  caregiverSetup: {
    label: 'Caregiver (Game & Who’s This)',
    view: null
  },
  caregiverReport: {
    label: 'Caregiver (Doctor Report)',
    view: null
  },
  sos: {
    label: 'SOS (Contact)',
    view: {
      screen: 'sos',
      title: 'SOS — Contact caregiver',
      prompt: 'Contact Meera Sharma (+91 98000 11223)?',
      caption: 'Contact Meera Sharma (+91 98000 11223)? Choose Call, SMS, WhatsApp, or Cancel.',
      locale: 'en',
      audioState: 'idle',
      actions: ['SOS_CALL', 'SOS_SMS', 'SOS_WHATSAPP', 'CANCEL_SOS', 'REPEAT', 'START_LISTEN'],
      data: {
        sos: {
          hasContact: true,
          contactName: 'Meera Sharma',
          contactPhone: '+91 98000 11223',
          hasCountryCode: true,
          messageText: 'SOS help request from Asha (via Familiar Play). Please call or check in as soon as possible.',
          telHref: 'tel:+919800011223',
          smsHref: 'sms:+919800011223?body=SOS%20help%20request',
          whatsappHref: 'https://wa.me/919800011223?text=SOS%20help%20request'
        }
      }
    }
  },
  sosMissing: {
    label: 'SOS (No contact)',
    view: {
      screen: 'sos',
      title: 'SOS — Contact needed',
      prompt: 'No SOS phone number is saved yet.',
      caption: 'Ask your caregiver to add an SOS phone number in Caregiver setup.',
      locale: 'en',
      audioState: 'idle',
      actions: ['OPEN_SETUP', 'CANCEL_SOS', 'REPEAT'],
      data: {
        sos: { hasContact: false }
      }
    }
  }
};

PRESETS.caregiverSetup.view = {
  ...structuredClone(PRESETS.caregiver.view),
  data: {
    ...structuredClone(PRESETS.caregiver.view.data),
    activeCaregiverTab: 'setup'
  }
};

PRESETS.caregiverReport.view = {
  ...structuredClone(PRESETS.caregiver.view),
  data: {
    ...structuredClone(PRESETS.caregiver.view.data),
    activeCaregiverTab: 'report'
  }
};

const appRoot = document.getElementById('app');
const presetsHost = document.getElementById('preview-presets');
const logNode = document.getElementById('preview-log');
const rerenderBtn = document.getElementById('preview-rerender');
const frame360Btn = document.getElementById('preview-360');

let activeKey = 'home';
let currentView = structuredClone(PRESETS.home.view);
const logLines = [];

function appendLog(action) {
  const stamp = new Date().toLocaleTimeString();
  const line = `[${stamp}] ${JSON.stringify(action)}`;
  logLines.unshift(line);
  if (logLines.length > 30) logLines.pop();
  logNode.textContent = logLines.join('\n');
  console.log('Familiar Play dispatch:', action);
}

function handleMockDispatch(action) {
  appendLog(action);

  if (action.type === 'OPEN_SETUP') {
    selectPreset('caregiver');
    return;
  }
  if (action.type === 'HOME' || action.type === 'CANCEL_SOS') {
    selectPreset('home');
    return;
  }
  if (action.type === 'SOS') {
    selectPreset('sos');
    return;
  }
  if (action.type === 'SOS_CALL' || action.type === 'SOS_SMS' || action.type === 'SOS_WHATSAPP') {
    const sos = currentView.data?.sos;
    const notice =
      action.type === 'SOS_CALL'
        ? `Opening your phone dialer to call ${sos?.contactName} (${sos?.contactPhone}).`
        : action.type === 'SOS_SMS'
          ? `Opening your Messages app with a pre-filled text to ${sos?.contactName}.`
          : `Opening WhatsApp with a pre-filled message to ${sos?.contactName}.`;
    currentView = { ...currentView, data: { ...currentView.data, notice } };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'PLAY') {
    selectPreset('round');
    return;
  }
  if (action.type === 'PREVIEW_INVITE') {
    selectPreset('invitation');
    return;
  }
  if (action.type === 'PAUSE') {
    selectPreset('paused');
    return;
  }
  if (action.type === 'RESUME') {
    selectPreset('round');
    return;
  }
  if (action.type === 'END') {
    selectPreset('summary');
    return;
  }
  if (action.type === 'HINT') {
    selectPreset('roundHint');
    return;
  }
  if (action.type === 'SHOW') {
    selectPreset('roundReveal');
    return;
  }
  if (action.type === 'REPEAT') {
    currentView = {
      ...currentView,
      audioState: currentView.audioState === 'speaking' ? 'idle' : 'speaking'
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'RECORD') {
    const p = action.payload ?? action;
    currentView = {
      ...currentView,
      audioState: 'recording',
      data: { ...currentView.data, activeRecordingSlotId: p.slotId }
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'STOP_RECORD') {
    const slotId = currentView.data?.activeRecordingSlotId;
    const nextClips = { ...(currentView.data?.clips || {}) };
    if (slotId) {
      nextClips[slotId] = { hasClip: false, hasPendingClip: true, previewed: true, stale: false };
    }
    currentView = {
      ...currentView,
      audioState: 'idle',
      data: { ...currentView.data, activeRecordingSlotId: null, clips: nextClips }
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'SAVE_CLIP') {
    const p = action.payload ?? action;
    if (p.slotId) {
      const nextClips = { ...(currentView.data?.clips || {}) };
      nextClips[p.slotId] = { hasClip: true, hasPendingClip: false, stale: false };
      currentView = {
        ...currentView,
        data: { ...currentView.data, notice: 'Recording approved and saved.', clips: nextClips }
      };
      render(appRoot, currentView, handleMockDispatch);
    }
    return;
  }
  if (action.type === 'DELETE_CLIP') {
    const p = action.payload ?? action;
    if (p.slotId) {
      const nextClips = { ...(currentView.data?.clips || {}) };
      delete nextClips[p.slotId];
      currentView = {
        ...currentView,
        data: { ...currentView.data, notice: 'Recording data deleted.', clips: nextClips }
      };
      render(appRoot, currentView, handleMockDispatch);
    }
    return;
  }
  if (action.type === 'SET_VOICE_PREFERENCE' || action.type === 'SET_CLOUD_CONSENT') {
    const p = action.payload ?? action;
    const field = action.type === 'SET_VOICE_PREFERENCE' ? 'voicePreference' : 'cloudConsent';
    currentView = {
      ...currentView,
      data: { ...currentView.data, [field]: p.enabled }
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'SAVE_PROFILE') {
    const p = action.payload ?? action;
    currentView = {
      ...currentView,
      data: { ...currentView.data, notice: 'Player profile saved.', profile: p.profile }
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'SAVE_WHOS_THIS_ITEM') {
    const p = action.payload ?? action;
    const list = [...(currentView.data?.whosThis || [])];
    const idx = list.findIndex((x) => x.id === p.item.id);
    if (idx >= 0) list[idx] = p.item;
    else list.push(p.item);
    currentView = {
      ...currentView,
      data: { ...currentView.data, notice: 'Person saved for Who’s This?.', whosThis: list }
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'DELETE_WHOS_THIS_ITEM') {
    const p = action.payload ?? action;
    const list = (currentView.data?.whosThis || []).filter((x) => x.id !== p.itemId);
    currentView = {
      ...currentView,
      data: { ...currentView.data, notice: 'Person removed from Who’s This?.', whosThis: list }
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'SAVE_FOLLOWUP_NOTE') {
    const p = action.payload ?? action;
    const prev = currentView.data?.doctorReport || structuredClone(MOCK_DOCTOR_REPORT);
    const nextReport = {
      ...prev,
      observations: [p.note, ...(prev.observations || [])]
    };
    currentView = {
      ...currentView,
      data: { ...currentView.data, notice: 'Follow-up note saved.', doctorReport: nextReport }
    };
    render(appRoot, currentView, handleMockDispatch);
    return;
  }
  if (action.type === 'CONFIRM_CLEAR') {
    currentView = {
      ...currentView,
      speakerLabel: '',
      data: {
        ...currentView.data,
        routine: { id: 'routine-empty', title: '', locale: 'en', rounds: [] },
        schedule: { enabled: false, localTime: '09:00', routineId: '' },
        voiceProfile: { id: 'default', speakerLabel: '', consent: false },
        clips: {},
        confirmingClear: false
      }
    };
    render(appRoot, currentView, handleMockDispatch);
  }
}

function selectPreset(key) {
  activeKey = key;
  currentView = structuredClone(PRESETS[key].view);
  for (const btn of presetsHost.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', btn.dataset.preset === key ? 'true' : 'false');
  }
  render(appRoot, currentView, handleMockDispatch);
}

for (const [key, preset] of Object.entries(PRESETS)) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fp-preview-chip';
  btn.dataset.preset = key;
  btn.textContent = preset.label;
  btn.setAttribute('aria-pressed', key === activeKey ? 'true' : 'false');
  btn.addEventListener('click', () => selectPreset(key));
  presetsHost.appendChild(btn);
}

rerenderBtn.addEventListener('click', () => {
  const cycle = { idle: 'speaking', speaking: 'listening', listening: 'idle', unavailable: 'idle', recording: 'idle' };
  currentView = {
    ...currentView,
    audioState: cycle[currentView.audioState || 'idle'] || 'idle'
  };
  appendLog({ type: '__PREVIEW_STATUS_RERENDER__', audioState: currentView.audioState });
  render(appRoot, currentView, handleMockDispatch);
});

frame360Btn.addEventListener('click', () => {
  const next = frame360Btn.getAttribute('aria-pressed') !== 'true';
  frame360Btn.setAttribute('aria-pressed', next ? 'true' : 'false');
  appRoot.classList.toggle('fp-preview-stage--360', next);
});

selectPreset('home');
