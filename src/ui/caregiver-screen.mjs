import {
  el,
  hasAction,
  createIcon,
  createButton,
  createTopBar,
  createNoticeBanner,
  createAudioPanel,
  createChoiceCards
} from './components.mjs';
import { buildOnboardingSection, cloneProfile } from './caregiver-onboarding.mjs';
import { buildWhosThisSection } from './caregiver-whos-this.mjs';
import { buildDoctorReportSection } from './caregiver-report.mjs';
import { buildCaregiverAccessSection } from './caregiver-access.mjs';

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createEmptyRound(index = 0) {
  const c1 = uid(`choice-${index + 1}a`);
  const c2 = uid(`choice-${index + 1}b`);
  return {
    id: uid(`round-${index + 1}`),
    prompt: '',
    choices: [
      { id: c1, label: '', aliases: [], image: '' },
      { id: c2, label: '', aliases: [], image: '' }
    ],
    targetId: c1,
    hint: ''
  };
}

function cloneRoutine(routine) {
  if (!routine || typeof routine !== 'object') {
    return {
      id: uid('routine'),
      title: '',
      locale: 'en',
      rounds: [createEmptyRound(0)]
    };
  }
  const rounds = Array.isArray(routine.rounds) && routine.rounds.length > 0
    ? routine.rounds.slice(0, 3).map((r, idx) => {
        const rawChoices = Array.isArray(r.choices) ? r.choices.slice(0, 2) : [];
        while (rawChoices.length < 2) {
          rawChoices.push({ id: uid(`choice-${idx}`), label: '', aliases: [], image: '' });
        }
        return {
          id: r.id || uid(`round-${idx + 1}`),
          prompt: r.prompt || '',
          choices: rawChoices.map((c, cIdx) => ({
            id: c.id || uid(`choice-${idx}-${cIdx}`),
            label: c.label || '',
            aliases: c.aliasesText !== undefined ? parseAliases(c.aliasesText, c.label) : [...(c.aliases || [])],
            image: c.image || ''
          })),
          targetId: r.targetId || '',
          hint: r.hint || ''
        };
      })
    : [createEmptyRound(0)];

  return {
    id: routine.id || uid('routine'),
    title: routine.title || '',
    invitation: routine.invitation || `Shall we play ${routine.title || 'a game'}?`,
    startWithHints: Boolean(routine.startWithHints),
    locale: routine.locale || 'en',
    rounds
  };
}

function cloneSchedule(schedule, fallbackRoutineId) {
  return {
    enabled: Boolean(schedule?.enabled),
    localTime: typeof schedule?.localTime === 'string' && schedule.localTime ? schedule.localTime : '10:00',
    routineId: schedule?.routineId || fallbackRoutineId || ''
  };
}

function cloneTasks(list) {
  if (!Array.isArray(list)) return [];
  return list.map((t, idx) => ({
    id: String(t?.id || `task-${idx + 1}`),
    title: String(t?.title || ''),
    prompt: String(t?.prompt || ''),
    hint: String(t?.hint || ''),
    scheduledTime: String(t?.scheduledTime || '09:30'),
    reminderEnabled: Boolean(t?.reminderEnabled),
    voiceMessage: String(t?.voiceMessage || '')
  }));
}

function buildAssignedTasksSection({ cgState, getView, getDispatch, onTasksChanged }) {
  const section = el('section', { className: 'fp-section', 'aria-labelledby': 'fp-cg-tasks-h' });
  const listHost = el('div', { style: 'display:flex;flex-direction:column;gap:12px;' });
  const errNode = el('p', { className: 'fp-field-error', role: 'alert' });
  const notifStatus = el('span', { className: 'fp-help-text' });

  function updateNotifStatus() {
    if (typeof Notification === 'undefined') {
      notifStatus.textContent = 'Voice & visual reminders appear automatically whenever the app is open.';
      return;
    }
    notifStatus.textContent =
      Notification.permission === 'granted'
        ? 'Browser alert notifications are enabled (with voice playback when active).'
        : 'Browser alerts are optional; reminders still appear & speak when the app is open.';
  }

  function renderTasks({ focusTargetId } = {}) {
    const prevFocusId = typeof document !== 'undefined' ? document.activeElement?.dataset?.focusId : null;
    listHost.replaceChildren();
    errNode.textContent = '';
    const tasks = cgState.draftTasks;
    const view = getView();
    const isRecording = view?.audioState === 'recording';
    const activeSlot = view?.data?.activeRecordingSlotId || '';
    const canSaveClip = hasAction(view, 'SAVE_CLIP');

    if (tasks.length === 0) {
      listHost.appendChild(
        el('p', { className: 'fp-help-text' }, 'No custom everyday tasks assigned yet. Add a task with a scheduled time and spoken reminder below.')
      );
    }

    tasks.forEach((task, idx) => {
      const slotId = `task/${task.id}/reminder`;
      const isThisSlotRec = isRecording && activeSlot === slotId;
      const canRec = hasAction(view, 'RECORD') && !isRecording;
      const canPrev = hasAction(view, 'PREVIEW_CLIP');

      listHost.appendChild(
        el(
          'div',
          { className: 'fp-round-editor' },
          el('div', { className: 'fp-clip-header' },
            el('div', { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;' },
              el('strong', {}, `Everyday task ${idx + 1}`),
              el('span', { className: 'fp-speaker-pill' }, task.reminderEnabled ? `Reminder at ${task.scheduledTime || '09:30'}` : 'Manual start')
            ),
            createButton({
              label: 'Remove task',
              variant: 'stop',
              focusId: `tasks:remove:${idx}`,
              onClick: () => {
                cgState.draftTasks.splice(idx, 1);
                renderTasks({ focusTargetId: cgState.draftTasks.length ? `tasks:remove:${Math.max(0, idx - 1)}` : 'tasks:add' });
                onTasksChanged?.();
              }
            })
          ),
          el(
            'div',
            { className: 'fp-form-grid' },
            el('div', { className: 'fp-field' },
              el('label', { className: 'fp-label', for: `fp-task-title-${idx}` }, 'Task name'),
              el('input', {
                id: `fp-task-title-${idx}`,
                type: 'text',
                className: 'fp-input',
                value: task.title,
                placeholder: 'e.g. Drink morning water',
                onInput: (e) => {
                  task.title = e.target.value;
                  e.target.removeAttribute('aria-invalid');
                  errNode.textContent = '';
                  onTasksChanged?.();
                }
              })
            ),
            el('div', { className: 'fp-field' },
              el('label', { className: 'fp-label', for: `fp-task-time-${idx}` }, 'Reminder time'),
              el('input', {
                id: `fp-task-time-${idx}`,
                type: 'time',
                className: 'fp-input',
                value: task.scheduledTime,
                onInput: (e) => {
                  task.scheduledTime = e.target.value;
                  e.target.removeAttribute('aria-invalid');
                  errNode.textContent = '';
                  onTasksChanged?.();
                }
              })
            )
          ),
          el('div', { className: 'fp-field' },
            el('label', { className: 'fp-label', for: `fp-task-prompt-${idx}` }, 'Instructions for elder'),
            el('input', {
              id: `fp-task-prompt-${idx}`,
              type: 'text',
              className: 'fp-input',
              value: task.prompt,
              placeholder: 'e.g. Please drink a full glass of water in the kitchen.',
              onInput: (e) => {
                task.prompt = e.target.value;
                e.target.removeAttribute('aria-invalid');
                errNode.textContent = '';
              }
            })
          ),
          el('div', { className: 'fp-field' },
            el('label', { className: 'fp-label', for: `fp-task-hint-${idx}` }, 'Helpful clue'),
            el('input', {
              id: `fp-task-hint-${idx}`,
              type: 'text',
              className: 'fp-input',
              value: task.hint,
              placeholder: 'e.g. Your blue glass is beside the kettle.',
              onInput: (e) => { task.hint = e.target.value; }
            })
          ),
          el('div', { className: 'fp-field' },
            el('label', { className: 'fp-label', for: `fp-task-voice-${idx}` }, 'Spoken voice reminder message'),
            el('input', {
              id: `fp-task-voice-${idx}`,
              type: 'text',
              className: 'fp-input',
              value: task.voiceMessage,
              placeholder: 'e.g. Hi Baba, it is time for your morning glass of water.',
              onInput: (e) => { task.voiceMessage = e.target.value; }
            })
          ),
          el(
            'label',
            { className: 'fp-check-row', for: `fp-task-rem-en-${idx}` },
            el('input', {
              id: `fp-task-rem-en-${idx}`,
              type: 'checkbox',
              className: 'fp-checkbox',
              checked: task.reminderEnabled,
              onChange: (e) => { task.reminderEnabled = e.target.checked; onTasksChanged?.(); }
            }),
            el('span', {}, 'Automatically share voice reminder at this time')
          ),
          el(
            'div',
            { className: 'fp-actions-row' },
            isThisSlotRec
              ? createButton({
                  label: 'Stop voice recording',
                  variant: 'danger',
                  focusId: `clip:stop:${slotId}`,
                  onClick: () => getDispatch()({ type: 'STOP_RECORD' })
                })
              : createButton({
                  label: 'Record voice reminder',
                  icon: 'mic',
                  disabled: !canRec,
                  focusId: `clip:record:${slotId}`,
                  onClick: () => {
                    const speaker = cgState.draftSpeakerLabel.trim() || 'Caregiver';
                    if (!cgState.draftConsent) {
                      errNode.textContent = 'Check voice recording permission in Game Setup (or enter speaker name) before recording.';
                      return;
                    }
                    getDispatch()({
                      type: 'RECORD',
                      payload: {
                        slotId,
                        speakerLabel: speaker,
                        consent: true,
                        caption: task.voiceMessage || `${task.title}: ${task.prompt}`
                      }
                    });
                  }
                }),
            canPrev
              ? createButton({
                  label: 'Preview voice',
                  icon: 'play',
                  variant: 'subtle',
                  focusId: `clip:preview:${slotId}`,
                  onClick: () => getDispatch()({ type: 'PREVIEW_CLIP', payload: { slotId } })
                })
              : null,
            canSaveClip
              ? createButton({
                  label: 'Save voice clip',
                  icon: 'check',
                  variant: 'primary',
                  focusId: `clip:save:${slotId}`,
                  onClick: () => getDispatch()({ type: 'SAVE_CLIP', payload: { slotId } })
                })
              : null
          )
        )
      );
    });
    const restoreId = focusTargetId || (prevFocusId && prevFocusId.startsWith('tasks:') ? prevFocusId : prevFocusId && prevFocusId.startsWith('clip:') ? prevFocusId : null);
    if (restoreId && typeof document !== 'undefined') {
      const elById = document.getElementById(restoreId);
      const elByFocus = listHost.querySelector(`[data-focus-id="${CSS.escape(restoreId)}"]`) ||
        section.querySelector(`[data-focus-id="${CSS.escape(restoreId)}"]`);
      const target = elById || elByFocus || (restoreId.startsWith('clip:record:') ? section.querySelector(`[data-focus-id="clip:stop:${CSS.escape(restoreId.slice(12))}"]`) : null);
      target?.focus?.({ preventScroll: true });
    }
  }

  section.append(
    el(
      'div',
      { className: 'fp-section-head' },
      el(
        'h2',
        { id: 'fp-cg-tasks-h', className: 'fp-section-title' },
        el('span', { className: 'fp-section-badge', 'aria-hidden': 'true' }, '4'),
        'Assign everyday tasks & scheduled voice reminders'
      ),
      el('p', { className: 'fp-help-text' }, 'Assign real daily tasks for the elder. At the scheduled time, the app plays your recorded or device voice reminder.')
    ),
    notifStatus,
    listHost,
    errNode,
    el(
      'div',
      { className: 'fp-actions-row' },
      createButton({
        label: 'Add everyday task',
        variant: 'subtle',
        focusId: 'tasks:add',
        onClick: () => {
          const nextIdx = cgState.draftTasks.length;
          cgState.draftTasks.push({
            id: `task-${Date.now().toString(36)}`,
            title: '',
            prompt: '',
            hint: '',
            scheduledTime: '09:30',
            reminderEnabled: true,
            voiceMessage: ''
          });
          renderTasks({ focusTargetId: `fp-task-title-${nextIdx}` });
        }
      }),
      typeof Notification !== 'undefined'
        ? createButton({
            label: 'Allow browser alerts',
            variant: 'subtle',
            focusId: 'tasks:notify-perm',
            onClick: async () => {
              try {
                await Notification.requestPermission();
              } catch {}
              updateNotifStatus();
            }
          })
        : null,
      createButton({
        label: 'Save everyday tasks & reminders',
        icon: 'check',
        variant: 'primary',
        focusId: 'action:SAVE_TASKS',
        onClick: () => {
          errNode.textContent = '';
          for (let i = 0; i < cgState.draftTasks.length; i += 1) {
            const t = cgState.draftTasks[i];
            if (!t.title.trim()) {
              errNode.textContent = `Task ${i + 1}: enter a task name.`;
              const f = document.getElementById(`fp-task-title-${i}`);
              f?.setAttribute('aria-invalid', 'true');
              f?.focus();
              return;
            }
            if (!t.prompt.trim()) {
              errNode.textContent = `Task ${i + 1}: enter instructions for the elder.`;
              const f = document.getElementById(`fp-task-prompt-${i}`);
              f?.setAttribute('aria-invalid', 'true');
              f?.focus();
              return;
            }
            if (t.reminderEnabled && !/^([01]\d|2[0-3]):[0-5]\d$/.test((t.scheduledTime || '').trim())) {
              errNode.textContent = `Task ${i + 1}: choose a valid reminder time (HH:MM).`;
              const f = document.getElementById(`fp-task-time-${i}`);
              f?.setAttribute('aria-invalid', 'true');
              f?.focus();
              return;
            }
          }
          getDispatch()({ type: 'SAVE_TASKS', payload: { tasks: cloneTasks(cgState.draftTasks) } });
        }
      })
    )
  );

  section.refresh = () => {
    updateNotifStatus();
    renderTasks();
  };
  updateNotifStatus();
  renderTasks();
  return section;
}

function parseAliases(rawText, fallbackLabel) {
  const parts = String(rawText || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length > 0) {
    return parts;
  }
  const cleanLabel = String(fallbackLabel || '').trim();
  return cleanLabel ? [cleanLabel.toLowerCase()] : [];
}

function normalizePhrase(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

function validateRoutine(routine, strings) {
  const errors = {};
  if (!routine.title || !routine.title.trim()) {
    errors.title = strings.errors.missingTitle;
  }
  if (!Array.isArray(routine.rounds) || routine.rounds.length === 0) {
    errors.rounds = strings.errors.missingPrompt;
    return errors;
  }
  routine.rounds.forEach((round, rIdx) => {
    if (!round.prompt || !round.prompt.trim()) {
      errors[`round-${rIdx}-prompt`] = strings.errors.missingPrompt;
    }
    const c0 = round.choices[0];
    const c1 = round.choices[1];
    const l0 = (c0?.label || '').trim();
    const l1 = (c1?.label || '').trim();
    if (!l0) {
      errors[`round-${rIdx}-choice-0`] = strings.errors.missingChoices;
    }
    if (!l1) {
      errors[`round-${rIdx}-choice-1`] = strings.errors.missingChoices;
    }
    if (l0 && l1 && normalizePhrase(l0) === normalizePhrase(l1)) {
      errors[`round-${rIdx}-choice-0`] = strings.errors.duplicateChoice;
      errors[`round-${rIdx}-choice-1`] = strings.errors.duplicateChoice;
    } else if (l0 && l1) {
      const p0 = new Set([l0, ...(c0?.aliases || [])].map(normalizePhrase).filter(Boolean));
      const p1 = [l1, ...(c1?.aliases || [])].map(normalizePhrase).filter(Boolean);
      if (p1.some((phrase) => p0.has(phrase))) {
        errors[`round-${rIdx}-choice-0`] = strings.errors.duplicateAlias;
        errors[`round-${rIdx}-choice-1`] = strings.errors.duplicateAlias;
      }
    }
    const validTarget =
      Boolean(round.targetId) &&
      (round.targetId === c0?.id || round.targetId === c1?.id);
    if (!validTarget) {
      errors[`round-${rIdx}-target`] = strings.errors.invalidTarget;
    }
    if (!round.hint || !round.hint.trim()) {
      errors[`round-${rIdx}-hint`] = strings.errors.missingHint;
    }
  });
  return errors;
}

function getReviewedLocales(view) {
  const raw = view?.data?.locales;
  if (!Array.isArray(raw) || raw.length === 0) {
    const activeLocale = view?.locale || view?.data?.routine?.locale || 'en';
    return [{ locale: activeLocale, label: activeLocale === 'as' ? 'Assamese' : 'English', reviewed: true }];
  }
  return raw
    .map((item) =>
      typeof item === 'string'
        ? { locale: item, label: item, reviewed: true }
        : item
    )
    .filter((item) => item && item.reviewed !== false);
}

function deriveClipSlots(view, draftRoutine, strings) {
  const rawSlots = Array.isArray(view?.data?.slots) ? view.data.slots : [];
  if (Array.isArray(view?.data?.clipSlots) && view.data.clipSlots.length > 0) {
    return view.data.clipSlots.map((cs, idx) => {
      const match = rawSlots.find((s) => s.id === cs.slotId);
      const draftCaption =
        idx === 0
          ? draftRoutine.invitation ||
            (draftRoutine.title ? `Shall we play ${draftRoutine.title}?` : cs.caption)
          : draftRoutine.rounds?.[idx - 1]?.hint ?? cs.caption;
      const captionChanged = Boolean(cs.hasClip && typeof draftCaption === 'string' && draftCaption.trim() !== String(cs.caption || '').trim());
      return {
        ...cs,
        caption: draftCaption,
        stale: Boolean(cs.stale || captionChanged),
        previewed: match ? Boolean(match.previewed) : true
      };
    });
  }
  const clipsMap = view?.data?.clips || {};
  const slots = [];
  const inviteId = view?.data?.invitationSlotId || `${draftRoutine.id}/invitation`;
  const inviteMeta = clipsMap[inviteId] || clipsMap[`invite-${draftRoutine.id}`] || {};
  slots.push({
    slotId: inviteId,
    label: strings.caregiver.slotInvitationLabel,
    caption:
      view?.data?.invitationCaption ||
      draftRoutine.invitation ||
      (draftRoutine.title
        ? `Shall we play ${draftRoutine.title}?`
        : 'Shall we play a game?'),
    hasClip: Boolean(inviteMeta.hasClip),
    hasPendingClip: Boolean(inviteMeta.hasPendingClip),
    previewed: inviteMeta.previewed ?? true,
    stale: Boolean(inviteMeta.stale)
  });

  draftRoutine.rounds.forEach((round, idx) => {
    const slotId = `${draftRoutine.id}/${round.id}/hint`;
    const slotMeta = clipsMap[slotId] || clipsMap[round.id] || {};
    slots.push({
      slotId,
      label: `${strings.caregiver.slotHintPrefix} ${idx + 1}`,
      caption: round.hint || '',
      hasClip: Boolean(slotMeta.hasClip),
      hasPendingClip: Boolean(slotMeta.hasPendingClip),
      previewed: slotMeta.previewed ?? true,
      stale: Boolean(slotMeta.stale)
    });
  });

  return slots;
}

function renderValidationBanner(errors, controllerErrors) {
  const messages = [
    ...Object.values(errors || {}),
    ...(Array.isArray(controllerErrors)
      ? controllerErrors
      : controllerErrors && typeof controllerErrors === 'object'
        ? Object.values(controllerErrors)
        : controllerErrors
          ? [String(controllerErrors)]
          : [])
  ].filter(Boolean);

  if (messages.length === 0) {
    return null;
  }
  const unique = [...new Set(messages)];
  return el(
    'div',
    { className: 'fp-error-banner', role: 'alert' },
    unique.join(' ')
  );
}

function buildRoundPreviewPanel(cgState, strings) {
  if (!cgState.showPreview) {
    return null;
  }
  const rounds = cgState.draftRoutine.rounds;
  const idx = Math.min(cgState.previewRoundIndex || 0, Math.max(0, rounds.length - 1));
  const round = rounds[idx];
  if (!round) {
    return null;
  }

  return el(
    'div',
    { className: 'fp-preview-panel', 'aria-label': 'Player preview' },
    el(
      'div',
      { className: 'fp-round-header' },
      el('strong', {}, `${strings.caregiver.previewLabel}: ${cgState.draftRoutine.title || 'Untitled'}`),
      rounds.length > 1
        ? el(
            'select',
            {
              className: 'fp-select',
              style: 'width: auto; min-width: 140px;',
              'aria-label': 'Preview round selector',
              value: String(idx),
              onChange: (e) => {
                cgState.previewRoundIndex = Number(e.target.value) || 0;
                cgState.refreshPreview?.();
              }
            },
            rounds.map((_, rIdx) =>
              el('option', { value: String(rIdx), selected: rIdx === idx }, `${strings.caregiver.roundPrefix} ${rIdx + 1}`)
            )
          )
        : null
    ),
    cgState.draftRoutine.invitation
      ? el(
          'p',
          { className: 'fp-caption-text' },
          el('span', { className: 'fp-caption-label' }, `${strings.caregiver.invitationLabel}: `),
          cgState.draftRoutine.invitation
        )
      : null,
    el('h3', { className: 'fp-prompt-heading' }, round.prompt || '(No prompt entered yet)'),
    round.hint
      ? el(
          'div',
          { className: 'fp-hint-box' },
          el('p', { className: 'fp-hint-title' }, strings.round.hintHeading),
          el('p', { className: 'fp-hint-text' }, round.hint)
        )
      : null,
    createChoiceCards({
      choices: round.choices.map((c, cIdx) => ({
        id: c.id,
        label: c.label || `Choice ${cIdx + 1}`,
        image: c.image?.startsWith('assets/images/')
          ? new URL('../../content/' + c.image, import.meta.url).href
          : c.image || undefined
      })),
      highlightedChoiceId: round.targetId || null,
      interactive: false,
      suggestedLabel: 'Target'
    })
  );
}

function buildRoundsEditor(cgState, strings, onDraftChange) {
  const container = el('div', { style: 'display:flex;flex-direction:column;gap:14px;' });

  cgState.draftRoutine.rounds.forEach((round, rIdx) => {
    const promptId = `fp-round-${rIdx}-prompt`;
    const promptErrId = `${promptId}-err`;
    const promptErr = cgState.validationErrors[`round-${rIdx}-prompt`];

    const targetId = `fp-round-${rIdx}-target`;
    const targetErrId = `${targetId}-err`;
    const targetErr = cgState.validationErrors[`round-${rIdx}-target`];

    const hintId = `fp-round-${rIdx}-hint`;
    const hintErrId = `${hintId}-err`;
    const hintErr = cgState.validationErrors[`round-${rIdx}-hint`];

    const choiceBoxes = round.choices.map((choice, cIdx) => {
      const labelId = `fp-round-${rIdx}-choice-${cIdx}-label`;
      const labelErrId = `${labelId}-err`;
      const choiceErr = cgState.validationErrors[`round-${rIdx}-choice-${cIdx}`];
      const aliasesId = `fp-round-${rIdx}-choice-${cIdx}-aliases`;
      const imgId = `fp-round-${rIdx}-choice-${cIdx}-img`;

      return el(
        'div',
        { className: 'fp-choice-editor-box' },
        el('strong', {}, cIdx === 0 ? strings.caregiver.choiceOneLabel : strings.caregiver.choiceTwoLabel),
        el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: labelId }, strings.caregiver.choiceTextLabel),
          el('input', {
            id: labelId,
            type: 'text',
            className: `fp-input${choiceErr ? ' fp-input--error' : ''}`,
            value: choice.label,
            'aria-invalid': choiceErr ? 'true' : undefined,
            'aria-describedby': choiceErr ? labelErrId : undefined,
            onInput: (e) => {
              choice.label = e.target.value;
              delete cgState.validationErrors[`round-${rIdx}-choice-0`];
              delete cgState.validationErrors[`round-${rIdx}-choice-1`];
              onDraftChange({ updateTargetSelectIndex: rIdx });
            }
          }),
          choiceErr ? el('p', { id: labelErrId, className: 'fp-field-error' }, choiceErr) : null
        ),
        el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: aliasesId }, strings.caregiver.aliasesLabel),
          el('input', {
            id: aliasesId,
            type: 'text',
            className: 'fp-input',
            value: Array.isArray(choice.aliases) ? choice.aliases.join(', ') : '',
            onInput: (e) => {
              choice.aliasesText = e.target.value;
              choice.aliases = parseAliases(e.target.value, choice.label);
              onDraftChange();
            }
          })
        ),
        el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: imgId }, strings.caregiver.imageLabel),
          el('input', {
            id: imgId,
            type: 'text',
            className: 'fp-input',
            value: choice.image || '',
            placeholder: 'assets/images/watering-can.svg',
            onInput: (e) => {
              choice.image = e.target.value;
              onDraftChange();
            }
          })
        )
      );
    });

    const targetSelect = el(
      'select',
      {
        id: targetId,
        className: `fp-select${targetErr ? ' fp-select--error' : ''}`,
        dataset: { targetSelectRound: String(rIdx) },
        'aria-invalid': targetErr ? 'true' : undefined,
        'aria-describedby': targetErr ? targetErrId : undefined,
        onChange: (e) => {
          round.targetId = e.target.value;
          delete cgState.validationErrors[`round-${rIdx}-target`];
          onDraftChange();
        }
      },
      el('option', { value: '', selected: !round.targetId }, strings.caregiver.targetUnsetOption),
      round.choices.map((c, cIdx) =>
        el(
          'option',
          { value: c.id, selected: round.targetId === c.id },
          c.label.trim() || `Choice ${cIdx + 1}`
        )
      )
    );

    const roundCard = el(
      'div',
      { className: 'fp-round-editor' },
      el(
        'div',
        { className: 'fp-round-header' },
        el('h3', { className: 'fp-round-title' }, `${strings.caregiver.roundPrefix} ${rIdx + 1}`),
        cgState.draftRoutine.rounds.length > 1
          ? createButton({
              label: strings.caregiver.removeRoundLabel,
              variant: 'subtle',
              onClick: () => {
                cgState.draftRoutine.rounds.splice(rIdx, 1);
                cgState.validationErrors = {};
                cgState.rebuildRounds?.();
                onDraftChange({ updateClips: true });
              }
            })
          : null
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: promptId }, strings.caregiver.promptLabel),
        el('textarea', {
          id: promptId,
          className: `fp-textarea${promptErr ? ' fp-textarea--error' : ''}`,
          value: round.prompt,
          'aria-invalid': promptErr ? 'true' : undefined,
          'aria-describedby': promptErr ? promptErrId : undefined,
          onInput: (e) => {
            round.prompt = e.target.value;
            delete cgState.validationErrors[`round-${rIdx}-prompt`];
            onDraftChange();
          }
        }),
        promptErr ? el('p', { id: promptErrId, className: 'fp-field-error' }, promptErr) : null
      ),
      el('div', { className: 'fp-choice-editor-grid' }, choiceBoxes),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: targetId }, strings.caregiver.targetLabel),
        targetSelect,
        targetErr ? el('p', { id: targetErrId, className: 'fp-field-error' }, targetErr) : null
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: hintId }, strings.caregiver.hintFieldLabel),
        el('textarea', {
          id: hintId,
          className: `fp-textarea${hintErr ? ' fp-textarea--error' : ''}`,
          value: round.hint,
          'aria-invalid': hintErr ? 'true' : undefined,
          'aria-describedby': hintErr ? hintErrId : undefined,
          onInput: (e) => {
            round.hint = e.target.value;
            delete cgState.validationErrors[`round-${rIdx}-hint`];
            onDraftChange({ updateClips: true });
          }
        }),
        hintErr ? el('p', { id: hintErrId, className: 'fp-field-error' }, hintErr) : null
      )
    );

    container.appendChild(roundCard);
  });

  if (cgState.draftRoutine.rounds.length < 3) {
    container.appendChild(
      createButton({
        label: strings.caregiver.addRoundLabel,
        variant: 'subtle',
        onClick: () => {
          cgState.draftRoutine.rounds.push(createEmptyRound(cgState.draftRoutine.rounds.length));
          cgState.rebuildRounds?.();
          onDraftChange({ updateClips: true });
        }
      })
    );
  }

  return container;
}

function buildClipSlotsList(cgState, view, strings, dispatch) {
  const slots = deriveClipSlots(view, cgState.draftRoutine, strings);
  const audioState = view?.audioState || 'idle';
  const activeRecordSlot = view?.data?.activeRecordingSlotId;

  const canRecord = hasAction(view, 'RECORD');
  const canStopRecord = hasAction(view, 'STOP_RECORD');
  const canPreviewClip = hasAction(view, 'PREVIEW_CLIP');
  const canSaveClip = hasAction(view, 'SAVE_CLIP');
  const canDeleteClip = hasAction(view, 'DELETE_CLIP');

  return el(
    'div',
    { style: 'display:flex;flex-direction:column;gap:12px;' },
    slots.map((slot) => {
      const isThisSlotRecording =
        audioState === 'recording' && (!activeRecordSlot || activeRecordSlot === slot.slotId);

      let statusLabel = strings.caregiver.slotMissing;
      if (isThisSlotRecording) {
        statusLabel = strings.audio.recordingLabel;
      } else if (slot.hasPendingClip) {
        statusLabel = strings.caregiver.slotPending;
      } else if (slot.stale) {
        statusLabel = strings.caregiver.slotStale;
      } else if (slot.hasClip) {
        statusLabel = strings.caregiver.slotRecorded;
      }

      const slotButtons = [];
      if (isThisSlotRecording && canStopRecord) {
        slotButtons.push(
          createButton({
            label: strings.caregiver.stopRecordLabel,
            icon: 'stop',
            variant: 'danger',
            focusId: `clip:stop:${slot.slotId}`,
            onClick: () => dispatch({ type: 'STOP_RECORD' })
          })
        );
      } else if (canRecord) {
        slotButtons.push(
          createButton({
            label: slot.hasClip ? strings.caregiver.replaceClipLabel : strings.caregiver.recordLabel,
            icon: 'mic',
            focusId: `clip:record:${slot.slotId}`,
            disabled: audioState === 'recording',
            onClick: () => {
              const speaker = cgState.draftSpeakerLabel.trim();
              if (!speaker || !cgState.draftConsent) {
                cgState.validationErrors.speaker = strings.errors.missingSpeakerOrConsent;
                cgState.refreshSpeakerErrors?.();
                const targetInput = document.getElementById(
                  !speaker ? 'fp-speaker-label' : 'fp-voice-consent'
                );
                targetInput?.focus();
                return;
              }
              delete cgState.validationErrors.speaker;
              cgState.refreshSpeakerErrors?.();
              dispatch({
                type: 'RECORD',
                payload: {
                  slotId: slot.slotId,
                  speakerLabel: speaker,
                  consent: cgState.draftConsent
                }
              });
            }
          })
        );
      }

      if (canPreviewClip) {
        slotButtons.push(
          createButton({
            label: strings.caregiver.previewClipLabel,
            icon: 'play',
            variant: 'subtle',
            focusId: `clip:preview:${slot.slotId}`,
            disabled: !slot.hasClip && !slot.hasPendingClip,
            onClick: () => dispatch({ type: 'PREVIEW_CLIP', payload: { slotId: slot.slotId } })
          })
        );
      }

      if (canSaveClip && (slot.hasPendingClip || slot.stale || slot.hasClip)) {
        slotButtons.push(
          createButton({
            label: strings.caregiver.saveClipLabel,
            icon: 'check',
            variant: 'primary',
            focusId: `clip:save:${slot.slotId}`,
            disabled: !slot.hasPendingClip || slot.previewed === false,
            onClick: () => dispatch({ type: 'SAVE_CLIP', payload: { slotId: slot.slotId } })
          })
        );
      }

      if (canDeleteClip && slot.hasClip) {
        slotButtons.push(
          createButton({
            label: strings.caregiver.deleteClipLabel,
            variant: 'stop',
            focusId: `clip:delete:${slot.slotId}`,
            onClick: () => dispatch({ type: 'DELETE_CLIP', payload: { slotId: slot.slotId } })
          })
        );
      }

      const clipCardClasses = ['fp-clip-card'];
      if (slot.stale) clipCardClasses.push('fp-clip-card--stale');
      else if (slot.hasClip) clipCardClasses.push('fp-clip-card--recorded');

      return el(
        'div',
        { className: clipCardClasses.join(' ') },
        el(
          'div',
          { className: 'fp-clip-header' },
          el('strong', {}, slot.label),
          el('span', { className: 'fp-speaker-pill' }, statusLabel)
        ),
        el(
          'p',
          { className: 'fp-caption-text' },
          el('span', { className: 'fp-caption-label' }, strings.audio.captionLabel),
          slot.caption || '(No wording entered yet)'
        ),
        slotButtons.length > 0 ? el('div', { className: 'fp-actions-row' }, slotButtons) : null
      );
    })
  );
}

function buildClearDataRegion(cgState, view, strings, dispatch) {
  const hasClear = hasAction(view, 'CLEAR_DATA');
  const hasConfirm = hasAction(view, 'CONFIRM_CLEAR');
  if (!hasClear && !hasConfirm) {
    return null;
  }

  const showConfirm =
    Boolean(view?.data?.confirmingClear) ||
    cgState.localConfirmClear ||
    (hasConfirm && !hasClear);

  if (showConfirm) {
    return el(
      'div',
      { className: 'fp-confirm-box', role: 'alertdialog', 'aria-labelledby': 'fp-clear-confirm-msg' },
      el('p', { id: 'fp-clear-confirm-msg', style: 'margin:0;font-weight:700;' }, strings.caregiver.clearDataConfirmPrompt),
      el(
        'div',
        { className: 'fp-actions-row' },
        hasConfirm
          ? createButton({
              label: strings.caregiver.clearDataConfirmLabel,
              variant: 'danger',
              focusId: 'action:CONFIRM_CLEAR',
              onClick: () => {
                cgState.localConfirmClear = false;
                cgState.expectReset = true;
                dispatch({ type: 'CONFIRM_CLEAR' });
              }
            })
          : null,
        createButton({
          label: strings.caregiver.cancelLabel,
          focusId: 'action:CANCEL_CLEAR',
          onClick: () => {
            cgState.localConfirmClear = false;
            if (view.data?.confirmingClear) dispatch({ type: 'OPEN_SETUP' });
            cgState.refreshClearRegion?.();
          }
        })
      )
    );
  }

  return createButton({
    label: strings.caregiver.clearDataLabel,
    variant: 'stop',
    focusId: 'action:CLEAR_DATA',
    onClick: () => {
      if (hasConfirm) {
        cgState.localConfirmClear = true;
      }
      dispatch({ type: 'CLEAR_DATA' });
      cgState.refreshClearRegion?.();
    }
  });
}

function buildPreferencesRegion(view, strings, dispatch) {
  const items = [];
  if (hasAction(view, 'SET_VOICE_PREFERENCE')) {
    const enabled = Boolean(view?.data?.voicePreference ?? true);
    items.push(
      el(
        'label',
        { className: 'fp-check-row' },
        el('input', {
          type: 'checkbox',
          className: 'fp-checkbox',
          checked: enabled,
          dataset: { focusId: 'caregiver:voice-pref' },
          onChange: (e) =>
            dispatch({ type: 'SET_VOICE_PREFERENCE', payload: { enabled: e.target.checked } })
        }),
        el('span', {}, strings.caregiver.voicePreferenceLabel)
      )
    );
  }
  if (hasAction(view, 'SET_CLOUD_CONSENT')) {
    const enabled = Boolean(view?.data?.cloudConsent ?? false);
    items.push(
      el(
        'div',
        { className: 'fp-field' },
        el(
          'label',
          { className: 'fp-check-row' },
          el('input', {
            type: 'checkbox',
            className: 'fp-checkbox',
            checked: enabled,
            dataset: { focusId: 'caregiver:cloud-consent' },
            onChange: (e) =>
              dispatch({ type: 'SET_CLOUD_CONSENT', payload: { enabled: e.target.checked } })
          }),
          el('span', {}, strings.caregiver.cloudConsentLabel)
        ),
        el('p', { className: 'fp-help-text' }, strings.caregiver.cloudConsentHelp)
      )
    );
  }
  return items;
}

function buildHistoryContent(view, strings) {
  const list = Array.isArray(view?.data?.summaries)
    ? view.data.summaries
    : view?.data?.summary
      ? [view.data.summary]
      : [];

  if (list.length === 0) {
    return el(
      'p',
      { className: 'fp-help-text' },
      'No play sessions recorded on this device yet. Sessions appear here after a round finishes or stops.'
    );
  }

  const finishedCount = list.filter((s) => s.outcome === 'finished').length;
  const totalHints = list.reduce((sum, s) => sum + Number(s.hintsRequested || 0), 0);

  return el(
    'div',
    { style: 'display:flex;flex-direction:column;gap:14px;' },
    el(
      'div',
      { className: 'fp-stat-grid' },
      el(
        'div',
        { className: 'fp-stat-card' },
        el('span', { className: 'fp-stat-label' }, 'Sessions recorded'),
        el('span', { className: 'fp-stat-value' }, String(list.length))
      ),
      el(
        'div',
        { className: 'fp-stat-card' },
        el('span', { className: 'fp-stat-label' }, 'Completed / Hints used'),
        el('span', { className: 'fp-stat-value' }, `${finishedCount} / ${totalHints}`)
      )
    ),
    el(
      'dl',
      { className: 'fp-summary-list' },
      list.map((s) => {
        const outcomeLabel =
          (s.outcome && strings.summary.outcome?.[s.outcome]) || s.outcome || '';
        return el(
          'div',
          { className: 'fp-summary-item' },
          el('dt', {}, `${s.localDate || ''} — ${s.routineTitle || ''}`),
          el(
            'dd',
            {},
            `${strings.summary.roundsAttempted}: ${s.attemptedRounds ?? 0}, ${strings.summary.hintsRequested}: ${s.hintsRequested ?? 0}${outcomeLabel ? ` (${outcomeLabel})` : ''}`
          )
        );
      })
    )
  );
}

function buildOverviewCards(cgState, view, strings, onSwitchTab) {
  const profile = cgState.savedPreviewProfile || cgState.draftProfile;
  const summaries = Array.isArray(view?.data?.summaries)
    ? view.data.summaries
    : view?.data?.summary
      ? [view.data.summary]
      : [];
  const schedule = cgState.draftSchedule;
  const routineTitle = cgState.draftRoutine?.title || 'Untitled activity';
  const clipList = Array.isArray(view?.data?.clipSlots)
    ? view.data.clipSlots
    : Object.values(view?.data?.clips || {});
  const clipsCount = clipList.filter((c) => c?.hasClip).length;

  const medsCount = Array.isArray(profile.medications) ? profile.medications.length : 0;
  const tasksCount = Array.isArray(cgState.draftTasks) ? cgState.draftTasks.length : 0;

  return el(
    'section',
    { className: 'fp-section', 'aria-labelledby': 'fp-cg-overview-h' },
    el(
      'div',
      { className: 'fp-section-head' },
      el('h2', { id: 'fp-cg-overview-h', className: 'fp-section-title' }, createIcon('home', 22), 'Caregiver overview'),
      el('p', { className: 'fp-help-text' }, 'Quick snapshot of player profile, medications, assigned tasks, and participation.')
    ),
    el(
      'div',
      { className: 'fp-stat-grid' },
      el(
        'div',
        { className: 'fp-stat-card' },
        el('span', { className: 'fp-stat-label' }, 'Player profile & medical'),
        el('span', { className: 'fp-stat-value' }, profile.preferredName || 'Not set yet'),
        el(
          'span',
          { className: 'fp-stat-note' },
          `${medsCount} medication(s) · ${profile.medicalHistory ? 'History recorded' : 'Add medical history below'}`
        )
      ),
      el(
        'div',
        { className: 'fp-stat-card' },
        el('span', { className: 'fp-stat-label' }, 'Everyday tasks & schedule'),
        el('span', { className: 'fp-stat-value' }, `${tasksCount} assigned task(s)`),
        el('span', { className: 'fp-stat-note' }, schedule.enabled ? `Daily game at ${schedule.localTime}` : `${routineTitle} · ${clipsCount} clip(s)`)
      ),
      el(
        'div',
        { className: 'fp-stat-card' },
        el('span', { className: 'fp-stat-label' }, 'Daily invitation'),
        el('span', { className: 'fp-stat-value' }, schedule.enabled ? `Daily at ${schedule.localTime}` : 'Off'),
        el('span', { className: 'fp-stat-note' }, schedule.enabled ? 'Shows when app is open' : 'Enable anytime in Schedule')
      ),
      el(
        'div',
        { className: 'fp-stat-card' },
        el('span', { className: 'fp-stat-label' }, 'Activity history'),
        el('span', { className: 'fp-stat-value' }, `${summaries.length} session(s)`),
        el('span', { className: 'fp-stat-note' }, `${cgState.draftWhosThis?.length || 0} person card(s) in Who’s This?`)
      )
    ),
    el(
      'div',
      { className: 'fp-actions-row' },
      createButton({
        label: strings.caregiver.dashboardTabs.setup,
        variant: 'subtle',
        focusId: 'overview:goto-setup',
        onClick: () => onSwitchTab('setup')
      }),
      createButton({
        label: strings.caregiver.dashboardTabs.schedule,
        variant: 'subtle',
        focusId: 'overview:goto-schedule',
        onClick: () => onSwitchTab('schedule')
      }),
      createButton({
        label: strings.caregiver.dashboardTabs.history,
        variant: 'subtle',
        focusId: 'overview:goto-history',
        onClick: () => onSwitchTab('history')
      }),
      createButton({
        label: strings.caregiver.dashboardTabs.report,
        variant: 'subtle',
        focusId: 'overview:goto-report',
        onClick: () => onSwitchTab('report')
      })
    )
  );
}

/**
 * Mounts the caregiver dashboard cleanly once per visit to screen='caregiver'.
 * Keeps all tab panels and form inputs alive in the DOM across subsequent status/clip
 * rerenders so unsaved edits, active tab, keyboard focus and cursor positions remain intact.
 */
export function mountCaregiverScreen(shell, rootState, view, strings, dispatch) {
  const cgState = {
    activeTab: view?.data?.activeCaregiverTab || 'overview',
    draftProfile: cloneProfile(view?.data?.profile, view?.locale || view?.data?.routine?.locale || 'en'),
    savedPreviewProfile: view?.data?.profile ? cloneProfile(view.data.profile) : null,
    draftRoutine: cloneRoutine(view?.data?.routine),
    loadedRoutineId: view?.data?.routine?.id || null,
    draftSchedule: cloneSchedule(view?.data?.schedule, view?.data?.routine?.id),
    draftTasks: cloneTasks(view?.data?.assignedTasks),
    draftSpeakerLabel: view?.speakerLabel || view?.data?.voiceProfile?.speakerLabel || '',
    draftConsent: Boolean(view?.data?.voiceProfile?.consent),
    draftWhosThis: Array.isArray(view?.data?.whosThis) ? view.data.whosThis.map((x) => ({ ...x })) : [],
    showPreview: false,
    previewRoundIndex: 0,
    validationErrors: {},
    localConfirmClear: false,
    expectReset: false
  };
  rootState.caregiver = cgState;
  rootState.currentView = view;
  rootState.currentStrings = strings;
  rootState.currentDispatch = dispatch;

  const getDispatch = () => rootState.currentDispatch;
  const getView = () => rootState.currentView;
  const getStringsNow = () => rootState.currentStrings;

  const topActions = [];
  if (hasAction(view, 'HOME')) {
    topActions.push(
      createButton({
        label: strings.caregiver.backHomeLabel,
        icon: 'home',
        variant: 'subtle',
        focusId: 'action:HOME',
        onClick: () => {
          cgState.stopOnboardingSpeech?.();
          getDispatch()({ type: 'HOME' });
        }
      })
    );
  }

  const noticeHost = el('div', { dataset: { region: 'notice-host' } });
  const audioHost = el('div', { dataset: { region: 'audio-host' } });
  const errorBannerHost = el('div', { dataset: { region: 'error-banner' } });
  const overviewHost = el('div', { dataset: { region: 'overview-summary' } });
  const roundsHost = el('div', { dataset: { region: 'rounds' } });
  const previewHost = el('div', { dataset: { region: 'preview' } });
  const speakerErrHost = el('div', { dataset: { region: 'speaker-err' } });
  const clipsHost = el('div', { dataset: { region: 'clips' } });
  const preferencesHost = el('div', { dataset: { region: 'preferences' } });
  const historyHost = el('div', { dataset: { region: 'history-content' } });
  const clearHost = el('div', { dataset: { region: 'clear' } });

  const tabIds = ['overview', 'setup', 'schedule', 'history', 'report'];
  const tabLabels = {
    overview: strings.caregiver.dashboardTabs.overview,
    setup: strings.caregiver.dashboardTabs.setup,
    schedule: strings.caregiver.dashboardTabs.schedule,
    history: strings.caregiver.dashboardTabs.history,
    report: strings.caregiver.dashboardTabs.report
  };
  const tabButtons = {};
  const tabPanels = {};

  function setActiveTab(nextTab, { focusTab = false } = {}) {
    if (!tabIds.includes(nextTab)) return;
    cgState.activeTab = nextTab;
    for (const id of tabIds) {
      const selected = id === nextTab;
      tabButtons[id]?.setAttribute('aria-selected', selected ? 'true' : 'false');
      tabButtons[id]?.setAttribute('tabindex', selected ? '0' : '-1');
      if (tabPanels[id]) {
        tabPanels[id].hidden = !selected;
      }
    }
    if (nextTab === 'overview') {
      refreshOverview();
    }
    if (focusTab) {
      tabButtons[nextTab]?.focus();
    }
  }

  function refreshOverview() {
    overviewHost.replaceChildren(
      buildOverviewCards(cgState, getView(), getStringsNow(), (t) => setActiveTab(t))
    );
  }

  const refreshErrorBanner = () => {
    errorBannerHost.replaceChildren();
    const banner = renderValidationBanner(cgState.validationErrors, getView()?.data?.errors);
    if (banner) errorBannerHost.appendChild(banner);
  };

  const refreshPreview = () => {
    previewHost.replaceChildren();
    const p = buildRoundPreviewPanel(cgState, getStringsNow());
    if (p) previewHost.appendChild(p);
  };
  cgState.refreshPreview = refreshPreview;

  const refreshSpeakerErrors = () => {
    speakerErrHost.replaceChildren();
    if (cgState.validationErrors.speaker) {
      speakerErrHost.appendChild(
        el('p', { className: 'fp-field-error', role: 'alert' }, cgState.validationErrors.speaker)
      );
    }
  };
  cgState.refreshSpeakerErrors = refreshSpeakerErrors;

  const refreshClips = () => {
    const activeFocus = document.activeElement?.dataset?.focusId;
    clipsHost.replaceChildren(
      buildClipSlotsList(cgState, getView(), getStringsNow(), getDispatch())
    );
    if (activeFocus && activeFocus.startsWith('clip:')) {
      const target = clipsHost.querySelector(`[data-focus-id="${CSS.escape(activeFocus)}"]`);
      target?.focus({ preventScroll: true });
    }
  };

  const onDraftChange = ({ updateTargetSelectIndex, updateClips } = {}) => {
    if (Number.isInteger(updateTargetSelectIndex)) {
      const selectEl = roundsHost.querySelector(
        `select[data-target-select-round="${updateTargetSelectIndex}"]`
      );
      const round = cgState.draftRoutine.rounds[updateTargetSelectIndex];
      if (selectEl && round) {
        const currentVal = round.targetId;
        selectEl.replaceChildren(
          el('option', { value: '', selected: !currentVal }, getStringsNow().caregiver.targetUnsetOption),
          ...round.choices.map((c, cIdx) =>
            el(
              'option',
              { value: c.id, selected: currentVal === c.id },
              c.label.trim() || `Choice ${cIdx + 1}`
            )
          )
        );
      }
    }
    if (cgState.showPreview) {
      refreshPreview();
    }
    if (updateClips) {
      refreshClips();
    }
    refreshErrorBanner();
  };

  const rebuildRounds = () => {
    roundsHost.replaceChildren(buildRoundsEditor(cgState, getStringsNow(), onDraftChange));
    if (cgState.showPreview) {
      refreshPreview();
    }
  };
  cgState.rebuildRounds = rebuildRounds;

  const refreshClearRegion = () => {
    clearHost.replaceChildren();
    const node = buildClearDataRegion(cgState, getView(), getStringsNow(), getDispatch());
    if (node) clearHost.appendChild(node);
  };
  cgState.refreshClearRegion = refreshClearRegion;

  const refreshHistory = () => {
    historyHost.replaceChildren(buildHistoryContent(getView(), getStringsNow()));
  };

  // Routine selector if multiple routines exist
  let availableRoutines = Array.isArray(view?.data?.routines) ? view.data.routines : [];
  const routineSelectEl = el(
    'select',
    {
      id: 'fp-routine-select',
      className: 'fp-select',
      onChange: (e) => {
        const chosen = availableRoutines.find((r) => r.id === e.target.value);
        if (chosen) {
          cgState.draftRoutine = cloneRoutine(chosen);
          if (hasAction(getView(), 'SELECT_ROUTINE')) {
            getDispatch()({ type: 'SELECT_ROUTINE', payload: { routineId: chosen.id } });
          }
          cgState.loadedRoutineId = chosen.id;
          cgState.validationErrors = {};
          titleInput.value = cgState.draftRoutine.title;
          invitationInput.value = cgState.draftRoutine.invitation;
          hintPreference.checked = cgState.draftRoutine.startWithHints;
          localeSelect.value = cgState.draftRoutine.locale;
          rebuildRounds();
          refreshClips();
          refreshErrorBanner();
          refreshOverview();
        }
      }
    },
    availableRoutines.map((r) =>
      el('option', { value: r.id, selected: r.id === cgState.draftRoutine.id }, r.title || r.id)
    )
  );
  const routineSelectField =
    availableRoutines.length > 1
      ? el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: 'fp-routine-select' }, strings.caregiver.routineSelectLabel),
          routineSelectEl
        )
      : null;

  // Locale selector (F10: reviewed packs only)
  const reviewedLocales = getReviewedLocales(view);
  const localeSelect = el(
    'select',
    {
      id: 'fp-routine-locale',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftRoutine.locale = e.target.value;
        onDraftChange();
      }
    },
    reviewedLocales.map((loc) =>
      el(
        'option',
        { value: loc.locale, selected: loc.locale === cgState.draftRoutine.locale },
        loc.label || loc.locale
      )
    )
  );

  const titleInput = el('input', {
    id: 'fp-routine-title',
    type: 'text',
    className: 'fp-input',
    value: cgState.draftRoutine.title,
    onInput: (e) => {
      cgState.draftRoutine.title = e.target.value;
      delete cgState.validationErrors.title;
      titleInput.classList.remove('fp-input--error');
      titleInput.removeAttribute('aria-invalid');
      titleErrorNode.textContent = '';
      onDraftChange({ updateClips: true });
    }
  });
  const titleErrorNode = el('p', { id: 'fp-routine-title-err', className: 'fp-field-error' });
  const invitationInput = el('input', {
    className: 'fp-input',
    id: 'fp-invitation-words',
    value: cgState.draftRoutine.invitation || '',
    onInput: (e) => {
      cgState.draftRoutine.invitation = e.target.value;
      onDraftChange({ updateClips: true });
    }
  });
  const hintPreference = el('input', {
    type: 'checkbox',
    className: 'fp-checkbox',
    checked: cgState.draftRoutine.startWithHints,
    onChange: (e) => {
      cgState.draftRoutine.startWithHints = e.target.checked;
    }
  });

  const previewToggleBtn = createButton({
    label: strings.caregiver.previewLabel,
    icon: 'show',
    focusId: 'action:TOGGLE_PREVIEW',
    onClick: () => {
      cgState.showPreview = !cgState.showPreview;
      const labelSpan = previewToggleBtn.querySelector('span');
      const nextText = cgState.showPreview
        ? getStringsNow().caregiver.hidePreviewLabel
        : getStringsNow().caregiver.previewLabel;
      if (labelSpan) labelSpan.textContent = nextText;
      else previewToggleBtn.textContent = nextText;
      refreshPreview();
    }
  });

  function saveRoutine(asNew) {
    const errors = validateRoutine(cgState.draftRoutine, getStringsNow());
    cgState.validationErrors = errors;
    if (Object.keys(errors).length > 0) {
      if (errors.title) {
        titleInput.classList.add('fp-input--error');
        titleInput.setAttribute('aria-invalid', 'true');
        titleInput.setAttribute('aria-describedby', 'fp-routine-title-err');
        titleErrorNode.textContent = errors.title;
      }
      rebuildRounds();
      refreshErrorBanner();
      const firstInvalid = shell.querySelector('[aria-invalid="true"]');
      firstInvalid?.focus();
      return;
    }
    refreshErrorBanner();
    const payload = cloneRoutine(cgState.draftRoutine);
    payload.rounds = payload.rounds.map((r) => ({
      ...r,
      prompt: r.prompt.trim(),
      hint: r.hint.trim(),
      choices: r.choices.map((c) => ({
        id: c.id,
        label: c.label.trim(),
        aliases: parseAliases(
          c.aliasesText !== undefined ? c.aliasesText : (c.aliases || []).join(', '),
          c.label
        ),
        ...(c.image?.trim() ? { image: c.image.trim() } : {})
      }))
    }));
    payload.title = payload.title.trim();
    if (payload.invitation && payload.invitation.trim()) {
      payload.invitation = payload.invitation.trim();
    } else {
      delete payload.invitation;
    }
    if (asNew) payload.id = uid('routine');
    getDispatch()({ type: 'SAVE_ROUTINE', payload: { routine: payload } });
  }

  const saveRoutineBtn = hasAction(view, 'SAVE_ROUTINE')
    ? createButton({
        label: strings.caregiver.saveLabel,
        icon: 'check',
        variant: 'primary',
        focusId: 'action:SAVE_ROUTINE',
        onClick: () => saveRoutine(false)
      })
    : null;
  const saveNewBtn = hasAction(view, 'SAVE_ROUTINE')
    ? createButton({
        label: 'Save as a new activity',
        focusId: 'caregiver:save-new',
        onClick: () => saveRoutine(true)
      })
    : null;

  // Voice profile fields
  const speakerInput = el('input', {
    id: 'fp-speaker-label',
    type: 'text',
    className: 'fp-input',
    value: cgState.draftSpeakerLabel,
    placeholder: 'e.g. Meera',
    onInput: (e) => {
      cgState.draftSpeakerLabel = e.target.value;
      delete cgState.validationErrors.speaker;
      refreshSpeakerErrors();
    }
  });

  const consentCheckbox = el('input', {
    id: 'fp-voice-consent',
    type: 'checkbox',
    className: 'fp-checkbox',
    checked: cgState.draftConsent,
    onChange: (e) => {
      cgState.draftConsent = e.target.checked;
      delete cgState.validationErrors.speaker;
      refreshSpeakerErrors();
    }
  });

  const deleteProfileBtn = hasAction(view, 'DELETE_PROFILE')
    ? createButton({
        label: strings.caregiver.deleteProfileLabel,
        variant: 'stop',
        focusId: 'action:DELETE_PROFILE',
        onClick: () => {
          const profileId =
            getView()?.data?.voiceProfile?.id || cgState.draftSpeakerLabel.trim() || 'default';
          getDispatch()({ type: 'DELETE_PROFILE', payload: { profileId } });
        }
      })
    : null;

  // Schedule fields (F07)
  const scheduleEnableCheckbox = el('input', {
    id: 'fp-schedule-enabled',
    type: 'checkbox',
    className: 'fp-checkbox',
    checked: cgState.draftSchedule.enabled,
    onChange: (e) => {
      cgState.draftSchedule.enabled = e.target.checked;
      refreshOverview();
    }
  });

  const scheduleTimeErrNode = el('p', { id: 'fp-schedule-time-err', className: 'fp-field-error', role: 'alert' });
  const scheduleTimeInput = el('input', {
    id: 'fp-schedule-time',
    type: 'time',
    className: 'fp-input',
    value: cgState.draftSchedule.localTime,
    onInput: (e) => {
      cgState.draftSchedule.localTime = e.target.value;
      scheduleTimeInput.classList.remove('fp-input--error');
      scheduleTimeInput.removeAttribute('aria-invalid');
      scheduleTimeErrNode.textContent = '';
      refreshOverview();
    }
  });

  const scheduleRoutineSelectEl = el(
    'select',
    {
      id: 'fp-schedule-routine',
      className: 'fp-select',
      onChange: (e) => {
        cgState.draftSchedule.routineId = e.target.value;
      }
    },
    availableRoutines.map((r) =>
      el('option', { value: r.id, selected: r.id === cgState.draftSchedule.routineId }, r.title || r.id)
    )
  );
  const scheduleRoutineField =
    availableRoutines.length > 1
      ? el(
          'div',
          { className: 'fp-field' },
          el('label', { className: 'fp-label', for: 'fp-schedule-routine' }, strings.caregiver.scheduleRoutineLabel),
          scheduleRoutineSelectEl
        )
      : null;

  const scheduleActions = [];
  if (hasAction(view, 'SAVE_SCHEDULE')) {
    scheduleActions.push(
      createButton({
        label: strings.caregiver.saveScheduleLabel,
        icon: 'check',
        variant: 'primary',
        focusId: 'action:SAVE_SCHEDULE',
        onClick: () => {
          const cleanTime = String(cgState.draftSchedule.localTime || '').trim();
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cleanTime)) {
            scheduleTimeInput.classList.add('fp-input--error');
            scheduleTimeInput.setAttribute('aria-invalid', 'true');
            scheduleTimeInput.setAttribute('aria-describedby', 'fp-schedule-time-err');
            scheduleTimeErrNode.textContent = 'Enter a valid local time (HH:MM) before saving the schedule.';
            scheduleTimeInput.focus();
            return;
          }
          getDispatch()({
            type: 'SAVE_SCHEDULE',
            payload: {
              enabled: cgState.draftSchedule.enabled,
              localTime: cleanTime,
              routineId: cgState.draftSchedule.routineId || cgState.draftRoutine.id
            }
          });
        }
      })
    );
  }
  if (hasAction(view, 'PREVIEW_INVITE')) {
    scheduleActions.push(
      createButton({
        label: strings.caregiver.previewInviteLabel,
        icon: 'play',
        focusId: 'action:PREVIEW_INVITE',
        onClick: () =>
          getDispatch()({
            type: 'PREVIEW_INVITE',
            payload: { routineId: cgState.draftSchedule.routineId || cgState.draftRoutine.id }
          })
      })
    );
  }

  // Pass 1 modules: Onboarding + Who's This?
  const onboardingSection = buildOnboardingSection({
    cgState,
    getView,
    getStringsNow,
    getDispatch,
    onProfileSaved: () => refreshOverview()
  });

  const whosThisSection = buildWhosThisSection({
    cgState,
    getView,
    getStringsNow,
    getDispatch
  });

  const doctorReportSection = buildDoctorReportSection({
    cgState,
    getView,
    getStringsNow,
    getDispatch
  });

  const caregiverAccessSection = buildCaregiverAccessSection({
    cgState,
    getView
  });

  const assignedTasksSection = buildAssignedTasksSection({
    cgState,
    getView,
    getDispatch,
    onTasksChanged: () => refreshOverview()
  });

  // Tab bar
  const tabList = el(
    'div',
    { className: 'fp-tablist', role: 'tablist', 'aria-label': 'Caregiver dashboard sections' },
    tabIds.map((id, index) => {
      const btn = el(
        'button',
        {
          id: `fp-tab-${id}`,
          type: 'button',
          role: 'tab',
          className: 'fp-tab',
          'aria-selected': id === cgState.activeTab ? 'true' : 'false',
          'aria-controls': `fp-panel-${id}`,
          tabindex: id === cgState.activeTab ? '0' : '-1',
          dataset: { focusId: `tab:${id}` },
          onClick: () => setActiveTab(id),
          onKeydown: (e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              setActiveTab(tabIds[(index + 1) % tabIds.length], { focusTab: true });
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setActiveTab(tabIds[(index - 1 + tabIds.length) % tabIds.length], { focusTab: true });
            } else if (e.key === 'Home') {
              e.preventDefault();
              setActiveTab(tabIds[0], { focusTab: true });
            } else if (e.key === 'End') {
              e.preventDefault();
              setActiveTab(tabIds[tabIds.length - 1], { focusTab: true });
            }
          }
        },
        tabLabels[id]
      );
      tabButtons[id] = btn;
      return btn;
    })
  );

  // Panels
  tabPanels.overview = el(
    'div',
    {
      id: 'fp-panel-overview',
      role: 'tabpanel',
      className: 'fp-tabpanel',
      'aria-labelledby': 'fp-tab-overview',
      hidden: cgState.activeTab !== 'overview'
    },
    overviewHost,
    caregiverAccessSection,
    onboardingSection
  );

  tabPanels.setup = el(
    'div',
    {
      id: 'fp-panel-setup',
      role: 'tabpanel',
      className: 'fp-tabpanel',
      'aria-labelledby': 'fp-tab-setup',
      hidden: cgState.activeTab !== 'setup'
    },
    el(
      'section',
      { className: 'fp-section', 'aria-labelledby': 'fp-cg-routine-h' },
      el(
        'div',
        { className: 'fp-section-head' },
        el(
          'h2',
          { id: 'fp-cg-routine-h', className: 'fp-section-title' },
          el('span', { className: 'fp-section-badge', 'aria-hidden': 'true' }, '1'),
          strings.caregiver.routineHeading
        ),
        el('p', { className: 'fp-help-text' }, strings.caregiver.routineHelp)
      ),
      routineSelectField,
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-routine-locale' }, strings.caregiver.localeLabel),
        localeSelect
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-routine-title' }, strings.caregiver.routineTitleLabel),
        titleInput,
        titleErrorNode
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-invitation-words' }, strings.caregiver.invitationLabel),
        invitationInput
      ),
      el(
        'label',
        { className: 'fp-check-row' },
        hintPreference,
        el('span', {}, strings.caregiver.startWithHintsLabel)
      ),
      roundsHost,
      previewHost,
      el('div', { className: 'fp-actions-row' }, previewToggleBtn, saveRoutineBtn, saveNewBtn)
    ),
    el(
      'section',
      { className: 'fp-section', 'aria-labelledby': 'fp-cg-voice-h' },
      el(
        'div',
        { className: 'fp-section-head' },
        el(
          'h2',
          { id: 'fp-cg-voice-h', className: 'fp-section-title' },
          el('span', { className: 'fp-section-badge', 'aria-hidden': 'true' }, '2'),
          strings.caregiver.voiceHeading
        ),
        el('p', { className: 'fp-help-text' }, strings.caregiver.voiceHelp)
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-speaker-label' }, strings.caregiver.speakerLabel),
        speakerInput
      ),
      el(
        'label',
        { className: 'fp-check-row', for: 'fp-voice-consent' },
        consentCheckbox,
        el('span', {}, strings.caregiver.consentPrompt)
      ),
      speakerErrHost,
      el('div', { className: 'fp-actions-row' },
        hasAction(view, 'OPEN_VOICES')
          ? createButton({
              label: 'Open Whose voice? studio (caregiver only)',
              icon: 'mic',
              variant: 'primary',
              focusId: 'action:OPEN_VOICES',
              onClick: () => getDispatch()({ type: 'OPEN_VOICES' })
            })
          : null,
        el('a', {href:'/src/ui/family-voice.html', className:'fp-btn fp-btn--subtle'}, 'Manage generated family voice')
      ),
      clipsHost,
      deleteProfileBtn,
      preferencesHost,
      el(
        'div',
        { className: 'fp-round-editor', dataset: { region: 'wake-phrase-disclosure' } },
        el('div', { className: 'fp-clip-header' },
          el('strong', {}, 'Wake-phrase listening'),
          el('span', { className: 'fp-speaker-pill' }, 'Off (Manual start only)')
        ),
        el('p', { className: 'fp-help-text' }, 'For privacy (SRS F12), Familiar Play only listens after tapping Speak answer or pressing Alt + Shift + Space in a text field. Always-on background wake-phrase listening is off in this local demo.')
      )
    ),
    whosThisSection
  );

  tabPanels.schedule = el(
    'div',
    {
      id: 'fp-panel-schedule',
      role: 'tabpanel',
      className: 'fp-tabpanel',
      'aria-labelledby': 'fp-tab-schedule',
      hidden: cgState.activeTab !== 'schedule'
    },
    el(
      'section',
      { className: 'fp-section', 'aria-labelledby': 'fp-cg-sched-h' },
      el(
        'div',
        { className: 'fp-section-head' },
        el(
          'h2',
          { id: 'fp-cg-sched-h', className: 'fp-section-title' },
          el('span', { className: 'fp-section-badge', 'aria-hidden': 'true' }, '3'),
          strings.caregiver.scheduleHeading
        ),
        el('p', { className: 'fp-help-text' }, strings.caregiver.scheduleHelp)
      ),
      el(
        'label',
        { className: 'fp-check-row', for: 'fp-schedule-enabled' },
        scheduleEnableCheckbox,
        el('span', {}, strings.caregiver.scheduleEnableLabel)
      ),
      el(
        'div',
        { className: 'fp-field' },
        el('label', { className: 'fp-label', for: 'fp-schedule-time' }, strings.caregiver.scheduleTimeLabel),
        scheduleTimeInput,
        scheduleTimeErrNode
      ),
      scheduleRoutineField,
      scheduleActions.length > 0 ? el('div', { className: 'fp-actions-row' }, scheduleActions) : null
    ),
    assignedTasksSection
  );

  tabPanels.history = el(
    'div',
    {
      id: 'fp-panel-history',
      role: 'tabpanel',
      className: 'fp-tabpanel',
      'aria-labelledby': 'fp-tab-history',
      hidden: cgState.activeTab !== 'history'
    },
    el(
      'section',
      { className: 'fp-section', 'aria-labelledby': 'fp-cg-summary-h' },
      el(
        'div',
        { className: 'fp-section-head' },
        el('h2', { id: 'fp-cg-summary-h', className: 'fp-section-title' }, strings.caregiver.summaryHistoryHeading),
        el('p', { className: 'fp-help-text' }, 'Descriptive local participation counts only — no diagnostic scoring.')
      ),
      historyHost
    )
  );

  tabPanels.report = el(
    'div',
    {
      id: 'fp-panel-report',
      role: 'tabpanel',
      className: 'fp-tabpanel',
      'aria-labelledby': 'fp-tab-report',
      hidden: cgState.activeTab !== 'report'
    },
    doctorReportSection
  );

  // Initial population
  rebuildRounds();
  refreshClips();
  refreshClearRegion();
  refreshErrorBanner();
  refreshOverview();
  refreshHistory();

  const initialNotice = createNoticeBanner(view);
  if (initialNotice) noticeHost.appendChild(initialNotice);

  const initialAudio = createAudioPanel(view, strings, (a) => getDispatch()(a));
  if (initialAudio) audioHost.appendChild(initialAudio);
  preferencesHost.replaceChildren(...buildPreferencesRegion(view, strings, (a) => getDispatch()(a)));

  shell.replaceChildren(
    createTopBar({
      brandText: strings.appName,
      actions: topActions
    }),
    el(
      'div',
      { className: 'fp-screen-header' },
      el(
        'h1',
        {
          id: 'fp-caregiver-heading',
          className: 'fp-prompt-heading',
          tabindex: '-1',
          dataset: { focusTarget: 'prompt' }
        },
        view?.title || strings.caregiver.setupHeading
      ),
      el('p', { className: 'fp-subtitle' }, strings.caregiver.setupSubtitle)
    ),
    tabList,
    noticeHost,
    audioHost,
    errorBannerHost,
    tabPanels.overview,
    tabPanels.setup,
    tabPanels.schedule,
    tabPanels.history,
    tabPanels.report,
    el(
      'section',
      { className: 'fp-section fp-section--privacy', 'aria-labelledby': 'fp-cg-data-h' },
      el(
        'div',
        { className: 'fp-section-head' },
        el('h2', { id: 'fp-cg-data-h', className: 'fp-section-title' }, strings.caregiver.privacyHeading),
        el('p', { className: 'fp-help-text' }, strings.caregiver.privacyHelp)
      ),
      clearHost
    )
  );

  cgState.cleanup = () => {
    cgState.stopOnboardingSpeech?.();
  };

  cgState.updateInPlace = (nextView, nextStrings, nextDispatch) => {
    rootState.currentView = nextView;
    rootState.currentStrings = nextStrings;
    rootState.currentDispatch = nextDispatch;

    if (Array.isArray(nextView?.data?.routines)) {
      availableRoutines = nextView.data.routines;
      routineSelectEl.replaceChildren(
        ...availableRoutines.map((r) =>
          el('option', { value: r.id, selected: r.id === (nextView?.data?.routine?.id || cgState.draftRoutine.id) }, r.title || r.id)
        )
      );
      scheduleRoutineSelectEl.replaceChildren(
        ...availableRoutines.map((r) =>
          el('option', { value: r.id, selected: r.id === cgState.draftSchedule.routineId }, r.title || r.id)
        )
      );
    }

    const incomingRoutineId = nextView?.data?.routine?.id || null;
    if (
      cgState.expectReset ||
      (incomingRoutineId && cgState.loadedRoutineId && incomingRoutineId !== cgState.loadedRoutineId)
    ) {
      cgState.expectReset = false;
      cgState.validationErrors = {};
      cgState.showPreview = false;
      const toggleSpan = previewToggleBtn.querySelector('span');
      if (toggleSpan) toggleSpan.textContent = nextStrings.caregiver.previewLabel;
      else previewToggleBtn.textContent = nextStrings.caregiver.previewLabel;
      cgState.draftRoutine = cloneRoutine(nextView?.data?.routine);
      cgState.loadedRoutineId = cgState.draftRoutine.id;
      cgState.draftSchedule = cloneSchedule(nextView?.data?.schedule, cgState.draftRoutine.id);
      cgState.draftTasks = cloneTasks(nextView?.data?.assignedTasks);
      if (cgState.draftReport) {
        cgState.draftReport.localNotes = [];
        cgState.draftReport.statusNotice = '';
      }
      cgState.draftSpeakerLabel = nextView?.speakerLabel || nextView?.data?.voiceProfile?.speakerLabel || '';
      cgState.draftConsent = Boolean(nextView?.data?.voiceProfile?.consent);
      titleInput.value = cgState.draftRoutine.title;
      invitationInput.value = cgState.draftRoutine.invitation;
      hintPreference.checked = cgState.draftRoutine.startWithHints;
      titleInput.classList.remove('fp-input--error');
      titleInput.removeAttribute('aria-invalid');
      titleErrorNode.textContent = '';
      localeSelect.value = cgState.draftRoutine.locale;
      speakerInput.value = cgState.draftSpeakerLabel;
      consentCheckbox.checked = cgState.draftConsent;
      scheduleEnableCheckbox.checked = cgState.draftSchedule.enabled;
      scheduleTimeInput.value = cgState.draftSchedule.localTime;
      if (nextView?.data?.profile) {
        onboardingSection.syncProfile(nextView.data.profile);
      }
      whosThisSection.syncFromView(nextView);
      rebuildRounds();
      refreshPreview();
      refreshSpeakerErrors();
    }

    noticeHost.replaceChildren();
    const nextNotice = createNoticeBanner(nextView);
    if (nextNotice) noticeHost.appendChild(nextNotice);

    audioHost.replaceChildren();
    const nextAudio = createAudioPanel(nextView, nextStrings, (a) => rootState.currentDispatch(a));
    if (nextAudio) audioHost.appendChild(nextAudio);

    refreshErrorBanner();
    refreshClips();
    assignedTasksSection.refresh?.();
    refreshOverview();
    refreshHistory();
    whosThisSection.syncFromView(nextView);
    doctorReportSection.syncFromView(nextView);

    const activePrefFocus = document.activeElement?.dataset?.focusId;
    preferencesHost.replaceChildren(
      ...buildPreferencesRegion(nextView, nextStrings, (a) => rootState.currentDispatch(a))
    );
    if (activePrefFocus && activePrefFocus.startsWith('caregiver:')) {
      const target = preferencesHost.querySelector(`[data-focus-id="${CSS.escape(activePrefFocus)}"]`);
      target?.focus({ preventScroll: true });
    }

    refreshClearRegion();
  };
}
