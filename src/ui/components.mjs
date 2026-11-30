/**
 * Creates a DOM element with attributes and children cleanly without innerHTML.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) {
      continue;
    }
    if (key === 'className') {
      node.className = String(value);
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dKey, dVal] of Object.entries(value)) {
        if (dVal !== undefined && dVal !== null) {
          node.dataset[dKey] = String(dVal);
        }
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'checked' || key === 'disabled' || key === 'selected' || key === 'readOnly' || key === 'required' || key === 'hidden') {
      node[key] = Boolean(value);
    } else if (key === 'value') {
      node.value = String(value);
    } else {
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }

  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) {
      continue;
    }
    node.appendChild(
      child instanceof Node ? child : document.createTextNode(String(child))
    );
  }
  return node;
}

const ICON_PATHS = {
  leaf: 'M19 4C11 4 5 9 5 17c0 1.2.2 2.2.5 3 2.5-.2 5.2-1.2 7.5-3.5 3.6-3.6 6-8.2 6-12.5ZM8 17c1.5-2.5 4.2-5 8-7',
  play: 'M7 5.5v13l11-6.5-11-6.5Z',
  pause: 'M8 5h3v14H8V5Zm5 0h3v14h-3V5Z',
  stop: 'M7 7h10v10H7V7Z',
  hint: 'M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V17h5v-1.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Zm-2 17h4',
  repeat: 'M4 12a8 8 0 0 1 13.7-5.7L20 4v6h-6l2.3-2.3A6 6 0 1 0 18 13h2a8 8 0 0 1-16-1Z',
  show: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Zm9.5 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  skip: 'M5 6v12l8.5-6L5 6Zm10 0v12h2V6h-2Z',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-5 8a5 5 0 0 0 10 0m-5 5v4m-3 0h6',
  check: 'M5 12.5 9.5 17 19 7.5',
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-5h-4v5H5a1 1 0 0 1-1-1v-8Z',
  settings: 'M4 7h10m4 0h2M4 12h4m4 0h8M4 17h12m4 0h0M14 5v4M8 10v4M16 15v4',
  speaker: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-6 8a6 6 0 0 1 12 0',
  phone: 'M6.5 4.5h3l1.5 4-2 1.5a12 12 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.7a2 2 0 0 1 2-2.2Z',
  message: 'M4 5h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 3V7a2 2 0 0 1 2-2Z'
};

/**
 * Creates a crisp, calming decorative SVG icon (`aria-hidden="true"`).
 */
export function createIcon(name, size = 22) {
  const pathData = ICON_PATHS[name];
  if (!pathData || typeof document.createElementNS !== 'function') {
    return null;
  }
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', name === 'play' || name === 'stop' ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'fp-icon');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', pathData);
  svg.appendChild(path);
  return svg;
}

export function hasAction(view, actionType) {
  return Array.isArray(view?.actions) && view.actions.includes(actionType);
}

export function createButton({
  label,
  icon,
  variant = 'default',
  focusId,
  disabled = false,
  type = 'button',
  ariaLabel,
  onClick
}) {
  const classes = ['fp-btn'];
  if (variant === 'primary') classes.push('fp-btn--primary');
  if (variant === 'stop') classes.push('fp-btn--stop');
  if (variant === 'danger') classes.push('fp-btn--danger');
  if (variant === 'subtle') classes.push('fp-btn--subtle');

  return el(
    'button',
    {
      type,
      className: classes.join(' '),
      disabled,
      'aria-label': ariaLabel,
      dataset: focusId ? { focusId } : undefined,
      onClick
    },
    icon ? createIcon(icon, variant === 'primary' ? 24 : 20) : null,
    el('span', {}, label)
  );
}

/**
 * Attaches a live Caps Lock indicator below a password or case-sensitive field.
 */
export function attachCapsLockHint(input) {
  const hint = el(
    'p',
    {
      className: 'fp-caps-warning',
      role: 'status',
      'aria-live': 'polite',
      dataset: { capsWarning: 'true' },
      hidden: true
    },
    'Caps Lock is on — uppercase and lowercase letters are reversed.'
  );
  const sync = (event) => {
    const on = typeof event?.getModifierState === 'function' ? event.getModifierState('CapsLock') : false;
    hint.hidden = !on;
  };
  input.addEventListener('keydown', sync);
  input.addEventListener('keyup', sync);
  input.addEventListener('blur', () => {
    hint.hidden = true;
  });
  return hint;
}

const capsuleDispatch = new WeakMap()

export function syncDictationCapsule(shell, view, dispatch) {
  let button = shell.querySelector('[data-dictation-capsule]')
  if (!view?.actions?.includes('START_DICTATION')) {
    button?.remove()
    shell.classList.remove('fp-shell--dictation')
    return null
  }
  if (!button) {
    button = el('button', {
      type: 'button',
      className: 'fp-dictation-capsule',
      dataset: { dictationCapsule: 'true', focusId: 'action:DICTATION' },
      onMouseDown: event => event.preventDefault(),
      onClick: event => capsuleDispatch.get(event.currentTarget)?.({type: event.currentTarget.dataset.active === 'true' ? 'STOP_DICTATION' : 'START_DICTATION'}),
      onKeydown: event => {
        if (event.key === 'Escape' && event.currentTarget.dataset.active === 'true') {
          event.preventDefault();
          capsuleDispatch.get(event.currentTarget)?.({ type: 'STOP_DICTATION' });
        }
      }
    },
    createIcon('mic', 22),
    el('span', {className: 'fp-dictation-copy'},
      el('span', {className: 'fp-dictation-label'}),
      el('span', {className: 'fp-dictation-status'}))
    )
    shell.append(button)
  }
  capsuleDispatch.set(button, dispatch)
  shell.classList.add('fp-shell--dictation')
  const active = view.audioState === 'dictating'
  button.dataset.active = String(active)
  button.setAttribute('aria-pressed', String(active))
  button.setAttribute('aria-label', active ? 'Stop dictation and insert speech' : 'Start dictation in the selected text field')
  button.querySelector('.fp-dictation-label').textContent = active ? 'Listening' : 'Dictate'
  button.querySelector('.fp-dictation-status').textContent = active ? 'Tap to finish and insert' : 'Alt + Shift + Space'
  return button
}

export function createTopBar({ brandText, actions = [] }) {
  return el(
    'header',
    { className: 'fp-topbar' },
    el(
      'div',
      { className: 'fp-brand-wrap' },
      el('span', { className: 'fp-brand-mark', 'aria-hidden': 'true' }, createIcon('leaf', 20)),
      el('p', { className: 'fp-brand' }, brandText)
    ),
    actions.length > 0 ? el('div', { className: 'fp-topbar-actions' }, actions) : null
  );
}

export function createNoticeBanner(view) {
  const notice = typeof view?.data?.notice === 'string' ? view.data.notice.trim() : '';
  if (!notice) {
    return null;
  }
  return el(
    'div',
    { className: 'fp-notice-banner', role: 'status', 'aria-live': 'polite' },
    notice
  );
}

/**
 * Renders a large, unmistakable SOS button on elder screens without competing
 * visually with the single primary game action.
 */
export function createSosStrip(view, strings, dispatch) {
  if (!hasAction(view, 'SOS')) {
    return null;
  }
  const sos = view?.data?.sos;
  const label = sos?.hasContact
    ? `${strings.sos.buttonContactPrefix} ${sos.contactName}`
    : `${strings.sos.buttonPrefix} ${strings.sos.buttonUnsetSuffix}`;

  return el(
    'div',
    { className: 'fp-sos-strip', role: 'region', 'aria-label': 'Emergency caregiver contact' },
    el(
      'button',
      {
        type: 'button',
        className: 'fp-btn fp-btn--sos',
        dataset: { focusId: 'action:SOS' },
        onClick: () => dispatch({ type: 'SOS' })
      },
      createIcon('phone', 24),
      el('span', {}, label)
    )
  );
}

/**
 * Renders visible audio state in words, speaker identification, always-visible
 * captions, and voice-turn buttons when allowed by view.actions.
 */
export function createAudioPanel(view, strings, dispatch, { showWhenIdle = false } = {}) {
  const audioState = view?.audioState || 'idle';
  const caption = typeof view?.caption === 'string' ? view.caption.trim() : '';
  const speakerLabel = typeof view?.speakerLabel === 'string' ? view.speakerLabel.trim() : '';
  const usingDeviceVoice = Boolean(view?.data?.usingDeviceVoice);
  const canStartListen = hasAction(view, 'START_LISTEN');
  const canFinishSpeaking = hasAction(view, 'FINISH_SPEAKING');

  if (
    !showWhenIdle &&
    audioState === 'idle' &&
    !caption &&
    !speakerLabel &&
    !canStartListen &&
    !canFinishSpeaking
  ) {
    return null;
  }

  const stateLabels = {
    idle: strings.audio.idleLabel,
    listening: strings.audio.listeningLabel,
    speaking: strings.audio.speakingLabel,
    recording: strings.audio.recordingLabel,
    dictating: strings.audio.dictatingLabel || 'Dictating…',
    unavailable: strings.audio.unavailableLabel,
    paused: strings.audio.pausedLabel
  };

  const displayAudioState =
    view?.screen === 'paused' && audioState === 'idle' ? 'paused' : audioState;

  const statusText = stateLabels[displayAudioState] || strings.audio.idleLabel;
  const panelClasses = ['fp-audio-panel', `fp-audio-panel--${displayAudioState}`];

  const offerOnlineSpeech = hasAction(view, 'ENABLE_SPEECH');
  const turnControls = [];
  if (canStartListen && displayAudioState !== 'listening' && !offerOnlineSpeech) {
    turnControls.push(
      createButton({
        label: strings.audio.startListenLabel,
        icon: 'mic',
        focusId: 'action:START_LISTEN',
        onClick: () => dispatch({ type: 'START_LISTEN' })
      })
    );
  }
  if (offerOnlineSpeech) {
    turnControls.push(
      createButton({
        label: 'Use online speech for this session',
        icon: 'mic',
        variant: 'primary',
        focusId: 'action:ENABLE_SPEECH',
        onClick: () => dispatch({ type: 'ENABLE_SPEECH' })
      })
    );
  }
  if (canFinishSpeaking) {
    turnControls.push(
      createButton({
        label: strings.audio.finishSpeakingLabel,
        icon: 'check',
        variant: 'primary',
        focusId: 'action:FINISH_SPEAKING',
        onClick: () => dispatch({ type: 'FINISH_SPEAKING' })
      })
    );
  }

  const micPill = el('span', { className: 'fp-mic-perm-pill', dataset: { region: 'mic-permission' }, hidden: true });
  if (typeof navigator !== 'undefined' && navigator.permissions?.query && (canStartListen || canFinishSpeaking || displayAudioState === 'unavailable')) {
    const updateMicPill = (state) => {
      const label = state === 'granted' ? 'Mic allowed' : state === 'denied' ? 'Mic blocked' : state === 'prompt' ? 'Mic ready (asks once)' : '';
      if (!label) {
        micPill.hidden = true;
        return;
      }
      micPill.hidden = false;
      micPill.textContent = label;
      micPill.dataset.micState = state;
    };
    Promise.resolve(navigator.permissions.query({ name: 'microphone' }))
      .then((perm) => {
        if (!perm) return;
        updateMicPill(perm.state);
        perm.onchange = () => updateMicPill(perm.state);
      })
      .catch(() => {});
  }

  const spokenFallbackNote =
    displayAudioState === 'unavailable'
      ? el('p', { className: 'fp-help-text' }, offerOnlineSpeech
          ? 'Online speech sends your audio to the browser’s speech service.'
          : 'Speech is unavailable right now. You can still read the prompt and choose on screen.')
      : displayAudioState === 'listening'
        ? el('p', { className: 'fp-help-text' }, 'Speak clearly at your own pace, then tap Finish speaking or touch any picture.')
        : null;

  const liveTranscript = typeof view?.data?.liveTranscript === 'string' ? view.data.liveTranscript.trim() : '';

  return el(
    'section',
    {
      className: panelClasses.join(' '),
      'aria-label': 'Audio status and captions',
      dataset: { region: 'audio' }
    },
    el(
      'div',
      { className: 'fp-audio-row' },
      el(
        'div',
        { className: 'fp-audio-meta' },
        el(
          'span',
          { className: 'fp-status-badge', role: 'status', 'aria-live': 'polite' },
          el('span', { className: 'fp-status-dot', 'aria-hidden': 'true' }),
          statusText
        ),
        speakerLabel
          ? el('span', { className: 'fp-speaker-pill' }, createIcon('speaker', 18), speakerLabel)
          : null,
        usingDeviceVoice
          ? el('span', { className: 'fp-speaker-pill' }, strings.audio.deviceVoiceNote)
          : null,
        micPill
      ),
      turnControls.length > 0 ? el('div', { className: 'fp-actions-row' }, turnControls) : null
    ),
    caption
      ? el(
          'p',
          { className: 'fp-caption-text', 'aria-live': 'polite' },
          el('span', { className: 'fp-caption-label' }, strings.audio.captionLabel),
          caption
        )
      : null,
    liveTranscript
      ? el(
          'p',
          { className: 'fp-caption-text', 'aria-live': 'polite', dataset: { region: 'live-transcript' } },
          el('span', { className: 'fp-caption-label' }, 'Heard: '),
          liveTranscript
        )
      : null,
    spokenFallbackNote
  );
}

/**
 * Renders the two-choice cards for round play or caregiver round preview.
 */
export function createChoiceCards({
  choices = [],
  highlightedChoiceId = null,
  interactive = true,
  suggestedLabel = 'Suggested',
  onChoose
}) {
  if (!Array.isArray(choices) || choices.length === 0) {
    return null;
  }

  return el(
    'div',
    { className: 'fp-choices' },
    choices.map((choice) => {
      const isHighlighted = Boolean(highlightedChoiceId && choice.id === highlightedChoiceId);
      const classes = ['fp-choice'];
      if (!interactive) classes.push('fp-choice--static');
      if (isHighlighted) classes.push('fp-choice--highlighted');

      let mediaNode = null;
      if (choice.image) {
        const mediaWrapper = el('div', { className: 'fp-choice-media' });
        const img = el('img', {
          className: 'fp-choice-img',
          src: choice.image,
          alt: ''
        });
        img.addEventListener('error', () => {
          mediaWrapper.classList.add('fp-choice-media--missing');
        });
        mediaWrapper.appendChild(img);
        mediaNode = mediaWrapper;
      }

      const content = [
        isHighlighted
          ? el('span', { className: 'fp-choice-tag' }, createIcon('hint', 16), suggestedLabel)
          : null,
        mediaNode,
        el('span', { className: 'fp-choice-label' }, choice.label || '')
      ];

      if (!interactive) {
        return el(
          'div',
          {
            className: classes.join(' '),
            'aria-label': isHighlighted ? `${choice.label} (${suggestedLabel})` : choice.label
          },
          content
        );
      }

      return el(
        'button',
        {
          type: 'button',
          className: classes.join(' '),
          dataset: { focusId: `choice:${choice.id}` },
          onClick: () => onChoose?.(choice.id)
        },
        content
      );
    })
  );
}
