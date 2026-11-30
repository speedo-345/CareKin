import { el, hasAction, createButton, createIcon } from './components.mjs';

function cloneMedications(list) {
  if (!Array.isArray(list)) return [];
  return list.map((m, idx) => ({
    id: String(m?.id || `med-${idx + 1}`),
    name: String(m?.name || ''),
    dosage: String(m?.dosage || ''),
    schedule: String(m?.schedule || ''),
    notes: String(m?.notes || '')
  }));
}

export function cloneProfile(profile, fallbackLocale = 'en') {
  const p = profile && typeof profile === 'object' ? profile : {};
  return {
    preferredName: p.preferredName || '',
    locale: p.locale || fallbackLocale || 'en',
    hearingSupport: p.hearingSupport || 'standard',
    visionSupport: p.visionSupport || 'standard',
    promptingLevel: p.promptingLevel || 'gentle_cues',
    startingLevel: p.startingLevel || 'easy_familiar',
    medicalHistory: p.medicalHistory || '',
    allergies: p.allergies || '',
    caregiverNotes: p.caregiverNotes || '',
    medications: cloneMedications(p.medications),
    sosContactName: p.sosContactName || '',
    sosContactPhone: p.sosContactPhone || ''
  };
}

function getReviewedLocales(view) {
  const raw = view?.data?.locales;
  if (!Array.isArray(raw) || raw.length === 0) {
    const active = view?.locale || view?.data?.profile?.locale || 'en';
    return [{ locale: active, label: active === 'as' ? 'Assamese' : 'English', reviewed: true }];
  }
  return raw
    .map((item) => (typeof item === 'string' ? { locale: item, label: item, reviewed: true } : item))
    .filter((item) => item && item.reviewed !== false);
}

/**
 * Builds the caregiver onboarding form covering accommodations, patient medical
 * history, and current medications, keeping form controls mounted across rerenders.
 */
export function buildOnboardingSection({
  cgState,
  getView,
  getStringsNow,
  getDispatch,
  onProfileSaved
}) {
  const strings = getStringsNow();
  const view = getView();
  const obStrings = strings.caregiver.onboarding;
  const isPreview = !view?.data?.profile;

  let isReading = false;
  let readStatusText = strings.audio.idleLabel;
  let statusNotice = '';

  const guidanceStatusBadge = el('span', { className: 'fp-status-badge', role: 'status', 'aria-live': 'polite' });
  const readBtn = createButton({
    label: obStrings.readAloudLabel,
    icon: 'repeat',
    focusId: 'caregiver:read-guidance',
    onClick: () => toggleReadAloud()
  });
  const saveStatusHost = el('div', { dataset: { region: 'onboarding-status' } });

  function updateGuidanceBar() {
    guidanceStatusBadge.replaceChildren(
      el('span', { className: 'fp-status-dot', 'aria-hidden': 'true' }),
      readStatusText
    );
    const labelSpan = readBtn.querySelector('span');
    const nextLabel = isReading ? obStrings.stopAloudLabel : obStrings.readAloudLabel;
    if (labelSpan) labelSpan.textContent = nextLabel;
    else readBtn.textContent = nextLabel;
  }

  function stopSpeech() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech cancellation errors in restricted browsers
      }
    }
    isReading = false;
    readStatusText = getStringsNow().audio.idleLabel;
    updateGuidanceBar();
  }

  function toggleReadAloud() {
    const curStrings = getStringsNow();
    const curView = getView();
    const text = curStrings.caregiver.onboarding.guidanceText;

    if (isReading) {
      stopSpeech();
      return;
    }

    if (hasAction(curView, 'SPEAK_GUIDANCE')) {
      isReading = true;
      readStatusText = curStrings.audio.speakingLabel;
      updateGuidanceBar();
      getDispatch()({
        type: 'SPEAK_GUIDANCE',
        payload: { text, locale: cgState.draftProfile.locale }
      });
      return;
    }

    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    const Utterance = typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null;
    if (!synth || !Utterance) {
      isReading = false;
      readStatusText = curStrings.audio.unavailableLabel;
      updateGuidanceBar();
      return;
    }

    try {
      synth.cancel();
      const utter = new Utterance(text);
      utter.lang = cgState.draftProfile.locale || 'en';
      utter.rate = 0.92;
      utter.onend = () => {
        isReading = false;
        readStatusText = getStringsNow().audio.idleLabel;
        updateGuidanceBar();
      };
      utter.onerror = () => {
        isReading = false;
        readStatusText = curStrings.audio.unavailableLabel;
        updateGuidanceBar();
      };
      isReading = true;
      readStatusText = curStrings.audio.speakingLabel;
      updateGuidanceBar();
      synth.speak(utter);
    } catch {
      isReading = false;
      readStatusText = curStrings.audio.unavailableLabel;
      updateGuidanceBar();
    }
  }

  cgState.stopOnboardingSpeech = stopSpeech;

  const nameErrorNode = el('p', { id: 'fp-ob-name-err', className: 'fp-field-error' });
  const nameInput = el('input', {
    id: 'fp-ob-name',
    type: 'text',
    className: 'fp-input',
    value: cgState.draftProfile.preferredName,
    placeholder: obStrings.preferredNamePlaceholder,
    onInput: (e) => {
      cgState.draftProfile.preferredName = e.target.value;
      nameInput.classList.remove('fp-input--error');
      nameInput.removeAttribute('aria-invalid');
      nameErrorNode.textContent = '';
    }
  });

  const locales = getReviewedLocales(view);
  const localeSelect = el(
    'select',
    {
      id: 'fp-ob-locale',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftProfile.locale = e.target.value;
      }
    },
    locales.map((loc) =>
      el('option', { value: loc.locale, selected: loc.locale === cgState.draftProfile.locale }, loc.label || loc.locale)
    )
  );

  const hearingOptions = [
    ['standard', 'Standard clear volume'],
    ['loud_clear', 'Louder, slower voice cues'],
    ['captions_first', 'Captions first (minimal sound)']
  ];
  const hearingSelect = el(
    'select',
    {
      id: 'fp-ob-hearing',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftProfile.hearingSupport = e.target.value;
      }
    },
    hearingOptions.map(([val, label]) =>
      el('option', { value: val, selected: val === cgState.draftProfile.hearingSupport }, label)
    )
  );

  const visionOptions = [
    ['standard', 'Standard large readable text'],
    ['extra_large', 'Extra-large text & buttons'],
    ['high_contrast', 'High-contrast borders & text']
  ];
  const visionSelect = el(
    'select',
    {
      id: 'fp-ob-vision',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftProfile.visionSupport = e.target.value;
      }
    },
    visionOptions.map(([val, label]) =>
      el('option', { value: val, selected: val === cgState.draftProfile.visionSupport }, label)
    )
  );

  const promptingOptions = [
    ['minimal', 'Wait unless player asks for a hint'],
    ['gentle_cues', 'Offer a gentle hint after a miss'],
    ['start_with_hint', 'Start each round with a hint']
  ];
  const promptingSelect = el(
    'select',
    {
      id: 'fp-ob-prompting',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftProfile.promptingLevel = e.target.value;
      }
    },
    promptingOptions.map(([val, label]) =>
      el('option', { value: val, selected: val === cgState.draftProfile.promptingLevel }, label)
    )
  );

  const levelOptions = [
    ['easy_familiar', 'Gentle start (1–2 familiar steps)'],
    ['standard', 'Everyday routine (up to 3 steps)'],
    ['multi_step', 'Extended story when comfortable']
  ];
  const levelSelect = el(
    'select',
    {
      id: 'fp-ob-level',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftProfile.startingLevel = e.target.value;
      }
    },
    levelOptions.map(([val, label]) =>
      el('option', { value: val, selected: val === cgState.draftProfile.startingLevel }, label)
    )
  );

  const medicalHistoryInput = el('textarea', {
    id: 'fp-ob-history',
    className: 'fp-textarea',
    value: cgState.draftProfile.medicalHistory,
    placeholder: 'e.g. Early-stage memory loss diagnosed 2024, enjoys morning tea & gardening, prefers calm tone.',
    onInput: (e) => {
      cgState.draftProfile.medicalHistory = e.target.value;
    }
  });

  const allergiesInput = el('input', {
    id: 'fp-ob-allergies',
    type: 'text',
    className: 'fp-input',
    value: cgState.draftProfile.allergies,
    placeholder: 'e.g. Penicillin, shellfish, or None known',
    onInput: (e) => {
      cgState.draftProfile.allergies = e.target.value;
    }
  });

  const caregiverNotesInput = el('textarea', {
    id: 'fp-ob-caregiver-notes',
    className: 'fp-textarea',
    value: cgState.draftProfile.caregiverNotes,
    placeholder: 'Notes for the authorized doctor (sleep, appetite, mood, or recent hospital visit).',
    onInput: (e) => {
      cgState.draftProfile.caregiverNotes = e.target.value;
    }
  });

  const medsHost = el('div', { style: 'display:flex;flex-direction:column;gap:10px;', dataset: { region: 'medications' } });

  function renderMedications({ focusTargetId } = {}) {
    const prevFocusId = typeof document !== 'undefined' ? document.activeElement?.dataset?.focusId : null;
    medsHost.replaceChildren();
    const meds = cgState.draftProfile.medications;
    if (meds.length === 0) {
      medsHost.appendChild(el('p', { className: 'fp-help-text' }, 'No medications listed yet. Add any active prescriptions for the doctor to review.'));
    } else {
      meds.forEach((med, idx) => {
        medsHost.appendChild(
          el(
            'div',
            { className: 'fp-round-editor fp-med-row' },
            el('div', { className: 'fp-clip-header' },
              el('strong', {}, `Medication ${idx + 1}`),
              createButton({
                label: 'Remove',
                variant: 'stop',
                focusId: `ob:remove-med:${idx}`,
                onClick: () => {
                  cgState.draftProfile.medications.splice(idx, 1);
                  renderMedications({ focusTargetId: cgState.draftProfile.medications.length ? `ob:remove-med:${Math.max(0, idx - 1)}` : 'ob:add-med' });
                }
              })
            ),
            el(
              'div',
              { className: 'fp-form-grid' },
              el('div', { className: 'fp-field' },
                el('label', { className: 'fp-label', for: `fp-med-name-${idx}` }, 'Medication name'),
                el('input', {
                  id: `fp-med-name-${idx}`,
                  type: 'text',
                  className: 'fp-input',
                  value: med.name,
                  placeholder: 'e.g. Donepezil',
                  onInput: (e) => { med.name = e.target.value; }
                })
              ),
              el('div', { className: 'fp-field' },
                el('label', { className: 'fp-label', for: `fp-med-dose-${idx}` }, 'Dosage'),
                el('input', {
                  id: `fp-med-dose-${idx}`,
                  type: 'text',
                  className: 'fp-input',
                  value: med.dosage,
                  placeholder: 'e.g. 5 mg',
                  onInput: (e) => { med.dosage = e.target.value; }
                })
              ),
              el('div', { className: 'fp-field' },
                el('label', { className: 'fp-label', for: `fp-med-sched-${idx}` }, 'Timing / schedule'),
                el('input', {
                  id: `fp-med-sched-${idx}`,
                  type: 'text',
                  className: 'fp-input',
                  value: med.schedule,
                  placeholder: 'e.g. Night after dinner',
                  onInput: (e) => { med.schedule = e.target.value; }
                })
              ),
              el('div', { className: 'fp-field' },
                el('label', { className: 'fp-label', for: `fp-med-notes-${idx}` }, 'Notes (optional)'),
                el('input', {
                  id: `fp-med-notes-${idx}`,
                  type: 'text',
                  className: 'fp-input',
                  value: med.notes,
                  placeholder: 'e.g. With water',
                  onInput: (e) => { med.notes = e.target.value; }
                })
              )
            )
          )
        );
      });
    }
    medsHost.appendChild(
      createButton({
        label: 'Add medication',
        variant: 'subtle',
        focusId: 'ob:add-med',
        onClick: () => {
          const nextIndex = cgState.draftProfile.medications.length;
          cgState.draftProfile.medications.push({
            id: `med-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            name: '',
            dosage: '',
            schedule: '',
            notes: ''
          });
          renderMedications({ focusTargetId: `fp-med-name-${nextIndex}` });
        }
      })
    );
    const restoreId = focusTargetId || prevFocusId;
    if (restoreId && typeof document !== 'undefined') {
      const target = document.getElementById(restoreId) || medsHost.querySelector(`[data-focus-id="${CSS.escape(restoreId)}"]`);
      target?.focus?.({ preventScroll: true });
    }
  }

  function renderSaveStatus() {
    saveStatusHost.replaceChildren();
    if (statusNotice) {
      saveStatusHost.appendChild(
        el('div', { className: 'fp-notice-banner', role: 'status', 'aria-live': 'polite' }, statusNotice)
      );
    }
  }

  const saveProfileBtn = createButton({
    label: obStrings.saveLabel,
    icon: 'check',
    variant: 'primary',
    focusId: 'caregiver:save-profile',
    onClick: () => {
      const curStrings = getStringsNow().caregiver.onboarding;
      const trimmedName = cgState.draftProfile.preferredName.trim();
      if (!trimmedName) {
        nameInput.classList.add('fp-input--error');
        nameInput.setAttribute('aria-invalid', 'true');
        nameInput.setAttribute('aria-describedby', 'fp-ob-name-err');
        nameErrorNode.textContent = 'Please enter a preferred name.';
        nameInput.focus();
        return;
      }

      const cleanProfile = {
        preferredName: trimmedName,
        locale: cgState.draftProfile.locale,
        hearingSupport: cgState.draftProfile.hearingSupport,
        visionSupport: cgState.draftProfile.visionSupport,
        promptingLevel: cgState.draftProfile.promptingLevel,
        startingLevel: cgState.draftProfile.startingLevel,
        medicalHistory: cgState.draftProfile.medicalHistory.trim(),
        allergies: cgState.draftProfile.allergies.trim(),
        caregiverNotes: cgState.draftProfile.caregiverNotes.trim(),
        medications: cloneMedications(cgState.draftProfile.medications).filter((m) => m.name.trim()),
        sosContactName: cgState.draftProfile.sosContactName.trim(),
        sosContactPhone: cgState.draftProfile.sosContactPhone.trim()
      };
      cgState.draftProfile = cleanProfile;
      cgState.savedPreviewProfile = cleanProfile;
      onProfileSaved?.(cleanProfile);

      if (hasAction(getView(), 'SAVE_PROFILE')) {
        statusNotice = curStrings.savedNotice;
        renderSaveStatus();
        getDispatch()({ type: 'SAVE_PROFILE', payload: { profile: cleanProfile } });
      } else {
        statusNotice = curStrings.previewSavedNotice;
        renderSaveStatus();
      }
    }
  });

  updateGuidanceBar();
  renderMedications();

  const section = el(
    'section',
    { className: 'fp-section', 'aria-labelledby': 'fp-cg-ob-h' },
    el(
      'div',
      { className: 'fp-section-head' },
      el(
        'div',
        { className: 'fp-clip-header' },
        el('h2', { id: 'fp-cg-ob-h', className: 'fp-section-title' }, createIcon('speaker', 22), 'Player profile, history & medications'),
        isPreview ? el('span', { className: 'fp-badge-preview' }, strings.caregiver.whosThis.previewBadge) : null
      ),
      el('p', { className: 'fp-help-text' }, 'Personalize accommodations and record medical history & active medications for the authorized doctor.')
    ),
    el(
      'div',
      { className: 'fp-guidance-box' },
      el(
        'div',
        { className: 'fp-audio-row' },
        guidanceStatusBadge,
        readBtn
      ),
      el('p', { className: 'fp-caption-text' }, obStrings.guidanceText)
    ),
    el(
      'div',
      { className: 'fp-form-grid' },
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-ob-name' }, obStrings.preferredNameLabel),
        nameInput,
        nameErrorNode
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-ob-locale' }, obStrings.languageLabel),
        localeSelect
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-ob-hearing' }, obStrings.hearingLabel),
        hearingSelect
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-ob-vision' }, obStrings.visionLabel),
        visionSelect
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-ob-prompting' }, obStrings.promptingLabel),
        promptingSelect
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-ob-level' }, obStrings.startingLevelLabel),
        levelSelect
      )
    ),
    el(
      'div',
      { className: 'fp-field' },
      el('label', { className: 'fp-label', for: 'fp-ob-history' }, 'Patient medical & dementia history'),
      medicalHistoryInput
    ),
    el(
      'div',
      { className: 'fp-field' },
      el('label', { className: 'fp-label', for: 'fp-ob-allergies' }, 'Allergies & cautions'),
      allergiesInput
    ),
    el(
      'div',
      { className: 'fp-field' },
      el('span', { className: 'fp-label' }, 'Current medications'),
      medsHost
    ),
    el(
      'div',
      { className: 'fp-field' },
      el('label', { className: 'fp-label', for: 'fp-ob-caregiver-notes' }, 'Caregiver notes for the doctor'),
      caregiverNotesInput
    ),
    saveStatusHost,
    el('div', { className: 'fp-actions-row' }, saveProfileBtn)
  );

  section.syncProfile = (nextProfile) => {
    if (!nextProfile) return;
    cgState.draftProfile = cloneProfile(nextProfile, cgState.draftProfile.locale);
    nameInput.value = cgState.draftProfile.preferredName;
    localeSelect.value = cgState.draftProfile.locale;
    hearingSelect.value = cgState.draftProfile.hearingSupport;
    visionSelect.value = cgState.draftProfile.visionSupport;
    promptingSelect.value = cgState.draftProfile.promptingLevel;
    levelSelect.value = cgState.draftProfile.startingLevel;
    medicalHistoryInput.value = cgState.draftProfile.medicalHistory;
    allergiesInput.value = cgState.draftProfile.allergies;
    caregiverNotesInput.value = cgState.draftProfile.caregiverNotes;
    renderMedications();
  };

  return section;
}
