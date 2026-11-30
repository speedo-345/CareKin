/**
 * Default English UI strings matching content/en.json, merged with any
 * controller-supplied view.data.strings for localized rendering.
 */
export const DEFAULT_STRINGS = {
  appName: 'Familiar Play',
  home: {
    greeting: 'Hello! Ready to play?',
    subtitle: 'Take your time — pick an activity and press Play whenever you are ready.',
    activityLabel: 'Choose an activity',
    playLabel: 'Play',
    laterLabel: 'Later',
    setupLabel: 'Caregiver setup',
    noActivity: 'No activity selected yet.'
  },
  round: {
    choosePromptPrefix: 'Which would you use to',
    helperTrayLabel: 'Need a hand?',
    hintLabel: 'Hint',
    repeatLabel: 'Say that again',
    showLabel: 'Show me',
    skipLabel: 'Skip',
    pauseLabel: 'Pause',
    finishLabel: 'Finish',
    resumeLabel: 'Continue',
    clarifyPrompt: "I didn't quite catch that. Which one would you choose?",
    revealPrompt: 'Here it is — the right one.',
    afterRevealPrompt: 'Would you like to continue or finish?',
    continueLabel: 'Continue',
    finishAfterRevealLabel: 'Finish',
    suggestedTag: 'Suggested',
    hintHeading: 'Helpful hint'
  },
  assistance: {
    offerHintsPrompt: 'Would you like to start with a hint next time?',
    acceptHintsLabel: 'Yes, start with a hint',
    declineHintsLabel: 'No thanks'
  },
  paused: {
    heading: 'Game paused',
    prompt: 'Take your time. Choose Continue when you are ready.',
    resumeLabel: 'Continue',
    finishLabel: 'Finish'
  },
  summary: {
    heading: 'Well done!',
    routineLabel: 'Activity',
    dateLabel: 'Date',
    roundsAttempted: 'Rounds played',
    hintsRequested: 'Hints used',
    outcomeLabel: 'Session',
    outcome: {
      finished: 'Finished',
      stopped: 'Stopped early'
    },
    playAgainLabel: 'Play again',
    doneLabel: 'All done'
  },
  invitation: {
    heading: 'Invitation',
    missedMessage: 'You have an invitation waiting.',
    playNowLabel: 'Play now',
    laterLabel: 'Maybe later',
    dismissLabel: 'Not today',
    recordedByPrefix: 'Message from'
  },
  audio: {
    idleLabel: 'Ready',
    listeningLabel: 'Listening…',
    speakingLabel: 'Playing audio…',
    recordingLabel: 'Recording…',
    dictatingLabel: 'Dictating…',
    pausedLabel: 'Paused',
    unavailableLabel: 'Audio unavailable',
    startListenLabel: 'Speak answer',
    finishSpeakingLabel: 'Finish speaking',
    enableSpeechLabel: 'Enable browser speech',
    deviceVoiceNote: 'Using device voice',
    spokenUnavailableNote: 'Voice playback is off or unavailable right now — you can read every prompt and caption on screen.',
    captionLabel: 'Caption:'
  },
  sos: {
    buttonPrefix: 'SOS · Help',
    buttonContactPrefix: 'SOS · Contact',
    buttonUnsetSuffix: '(no contact saved)',
    heading: 'Need help right now?',
    contactingPrefix: 'Contacting',
    messagePreviewLabel: 'Message that will be prepared:',
    callLabel: 'Call',
    callNote: 'Opens your phone dialer. Press Call in your phone app if prompted.',
    smsLabel: 'Send SMS text',
    smsNote: 'Opens your Messages app with this text filled in. Tap Send to deliver it.',
    whatsappLabel: 'Send WhatsApp message',
    whatsappNote: 'Opens WhatsApp with this text filled in (requires internet & WhatsApp).',
    countryCodeNote: 'Tip: Include a country code (like +91) in Caregiver setup so WhatsApp finds this number.',
    cancelLabel: 'Cancel — Go back',
    missingTitle: 'No emergency contact phone number is saved yet.',
    missingBody: 'Please ask your caregiver to enter an SOS phone number in Caregiver setup (Overview → Caregiver SOS phone number).',
    goToSetupLabel: 'Open Caregiver setup'
  },
  caregiver: {
    setupHeading: 'Caregiver setup',
    setupSubtitle: 'Manage familiar activities, family voice messages, and daily reminders.',
    backHomeLabel: 'Back to player',
    navRoutine: 'Activities',
    navVoice: 'Family voice',
    navSchedule: 'Reminder',
    navPrivacy: 'History & privacy',
    routineHeading: 'Activity & rounds',
    routineHelp: 'Choose or edit a calm activity with 1 to 3 familiar two-choice questions.',
    routineSelectLabel: 'Saved routine',
    localeLabel: 'Language',
    routineTitleLabel: 'Activity name',
    invitationLabel: 'Invitation message (optional)',
    startWithHintsLabel: 'Start rounds with a hint',
    roundPrefix: 'Round',
    addRoundLabel: 'Add another round (up to 3)',
    removeRoundLabel: 'Remove round',
    promptLabel: 'Question or cue',
    choiceOneLabel: 'Choice 1',
    choiceTwoLabel: 'Choice 2',
    choiceTextLabel: 'Label',
    aliasesLabel: 'Accepted spoken phrases (comma-separated)',
    imageLabel: 'Local picture path (optional)',
    targetLabel: 'Correct target choice',
    targetUnsetOption: '-- Select target --',
    hintFieldLabel: 'Specific hint',
    previewLabel: 'Preview as player',
    hidePreviewLabel: 'Hide preview',
    saveLabel: 'Save routine',
    cancelLabel: 'Cancel',
    voiceHeading: 'Family voice recordings',
    voiceHelp: 'Optional recorded messages from someone familiar. Visible wording and device voice are used if no clip is saved.',
    speakerLabel: 'Speaker name',
    consentPrompt: "I have permission to record and store this person's voice on this device.",
    consentRequiredNote: 'Enter speaker name and confirm permission before recording.',
    recordLabel: 'Record',
    stopRecordLabel: 'Stop',
    previewClipLabel: 'Preview clip',
    saveClipLabel: 'Save clip',
    replaceClipLabel: 'Replace',
    deleteClipLabel: 'Delete clip',
    deleteProfileLabel: 'Delete profile',
    voicePreferenceLabel: 'Play recorded family voice',
    cloudConsentLabel: 'Allow sending speech to transcription service',
    cloudConsentHelp: 'Your browser may send microphone audio to its speech provider. Familiar Play does not save player speech or transcripts.',
    scheduleHeading: 'Daily invitation',
    scheduleHelp: 'When the app is open on this device, offer a gentle daily invitation at this time.',
    scheduleEnableLabel: 'Send a daily invitation',
    scheduleTimeLabel: 'Daily time',
    scheduleRoutineLabel: 'Invitation activity',
    saveScheduleLabel: 'Save schedule',
    previewInviteLabel: 'Play now (preview)',
    summaryHistoryHeading: 'Recent participation',
    privacyHeading: 'History & privacy',
    privacyHelp: 'Only participation counts are kept on this device. You can erase all personal content anytime.',
    clearDataLabel: 'Clear all personal content',
    clearDataConfirmPrompt: 'This will delete all saved routines, recordings and settings. Are you sure?',
    clearDataConfirmLabel: 'Yes, clear everything',
    slotInvitationLabel: 'Invitation message',
    slotHintPrefix: 'Hint for Round',
    slotRecorded: 'Recorded clip saved',
    slotPending: 'New recording ready to save',
    slotStale: 'Wording changed — re-record needed',
    slotMissing: 'No clip — uses visible wording and device voice',
    dashboardTabs: {
      overview: 'Overview',
      setup: 'Game Setup',
      schedule: 'Schedule',
      history: 'Activity History',
      report: 'Doctor Report'
    },
    onboarding: {
      heading: 'Player profile & accommodations',
      help: 'Personalize how Familiar Play looks, sounds, and offers help.',
      readAloudLabel: 'Read guidance aloud',
      stopAloudLabel: 'Stop reading',
      guidanceText:
        'Start by entering the name your loved one prefers to hear. Pick their language, any hearing or vision adjustments, how early hints should appear, and a caregiver contact for reference.',
      preferredNameLabel: 'Preferred name',
      preferredNamePlaceholder: 'e.g. Asha or Grandpa',
      languageLabel: 'Preferred language',
      hearingLabel: 'Hearing accommodation',
      visionLabel: 'Vision accommodation',
      promptingLabel: 'How much prompting helps',
      startingLevelLabel: 'Starting activity level',
      sosNameLabel: 'Caregiver SOS contact name',
      sosPhoneLabel: 'Caregiver SOS phone number',
      sosNote: 'Saved for caregiver reference only. Familiar Play does not monitor emergencies or place calls.',
      saveLabel: 'Save profile',
      savedNotice: 'Player profile saved.',
      previewSavedNotice: 'Profile updated in local preview (controller binding pending).'
    },
    whosThis: {
      heading: 'Who’s This? — Familiar people',
      help: 'Add photos and names of family members or close friends for gentle recognition rounds.',
      previewBadge: 'Preview data',
      addHeading: 'Add or edit person',
      photoLabel: 'Choose a photo',
      samplePhotosLabel: 'Or pick a sample portrait',
      nameLabel: 'Name',
      namePlaceholder: 'e.g. Meera',
      nicknameLabel: 'Optional nickname',
      nicknamePlaceholder: 'e.g. Didi',
      relationLabel: 'Helpful cue (optional)',
      relationPlaceholder: 'e.g. Your granddaughter',
      saveItemLabel: 'Save person',
      updateItemLabel: 'Update person',
      cancelEditLabel: 'Cancel edit',
      replacePhotoLabel: 'Replace photo',
      removeItemLabel: 'Remove',
      editItemLabel: 'Edit',
      emptyRoster: 'No people added yet. Add a photo and name above.',
      missingPhotoOrName: 'Please select a photo and enter a name before saving.'
    },
    report: {
      heading: 'Doctor report',
      previewBadge: 'Sample report preview',
      savedBadge: 'Saved device report',
      caregiverAuthNote:
        'Local caregiver-authorized view only: activity counts and clinician follow-up notes stay on this device. Remote doctor access is outside this offline build and would require authenticated clinician sign-in, patient/caregiver consent, and encrypted sync.',
      disclaimer:
        'Summary of activity participation and support needs only. Contains no automatic diagnosis, scoring, or treatment recommendations.',
      rangeLabel: 'Date range',
      range7d: 'Last 7 days',
      range14d: 'Last 14 days',
      range30d: 'Last 30 days',
      startDateLabel: 'From',
      endDateLabel: 'To',
      trendHeading: 'Activity trend',
      completionsHeading: 'Participation & support summary',
      independentLabel: 'Completed independently (no hints)',
      assistedLabel: 'Completed with assistance / hints',
      skippedLabel: 'Skipped',
      stoppedLabel: 'Stopped early',
      selfReportedLabel: 'Self-reported task completions',
      activityResultsHeading: 'Saved activity results',
      observationsHeading: 'Clinician follow-up & hospital notes',
      followUpHeading: 'Add clinician-authored follow-up note',
      clinicianNameLabel: 'Clinician name (required for hospital follow-up)',
      clinicianNamePlaceholder: 'e.g. Dr. A. Sen',
      noteDateLabel: 'Date',
      noteCategoryLabel: 'Topic',
      noteTextLabel: 'Clinician follow-up note',
      notePlaceholder: 'e.g. Reviewed morning engagement and captions; continue gentle 2-choice pace.',
      saveNoteLabel: 'Save clinician follow-up note',
      noteSavedPreview: 'Follow-up note added to sample preview.'
    }
  },
  errors: {
    missingTitle: 'Please add a name for this activity.',
    duplicateChoice: 'Choices must be different from each other.',
    invalidTarget: 'The target must match one of the two choices.',
    missingPrompt: 'Please add a prompt for this round.',
    missingChoices: 'Please fill in both choices.',
    duplicateAlias: 'Accepted spoken phrases must not overlap between choices.',
    missingHint: 'Please add a hint for this round.',
    missingSpeakerOrConsent: 'Add a speaker name and check permission before recording.'
  }
};

function mergeSection(base, override) {
  if (!override || typeof override !== 'object') {
    return base;
  }
  const merged = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object') {
      merged[key] = mergeSection(base[key], value);
    } else if (value !== undefined) {
      merged[key] = value;
    }
  }
  return merged;
}

/**
 * Returns localized strings merged with defaults.
 */
export function getStrings(view) {
  const custom = view?.data?.strings;
  if (!custom || typeof custom !== 'object') {
    return DEFAULT_STRINGS;
  }
  return mergeSection(DEFAULT_STRINGS, custom);
}
