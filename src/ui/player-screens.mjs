import {
  el,
  hasAction,
  createIcon,
  createButton,
  createTopBar,
  createNoticeBanner,
  createSosStrip,
  createAudioPanel,
  createChoiceCards
} from './components.mjs';
import { buildWhosThisSection } from './caregiver-whos-this.mjs';

function renderHome(view, strings, dispatch) {
  const has = (action) => hasAction(view, action);
  const launch = (action, routineId) => dispatch({ type: action, ...(routineId ? { payload: { routineId } } : {}) });
  const assignedTasks = Array.isArray(view?.data?.assignedTasks) ? view.data.assignedTasks : [];
  const nextTask = assignedTasks.find((t) => t?.reminderEnabled) || assignedTasks[0] || null;
  const taskDescription = nextTask
    ? nextTask.reminderEnabled
      ? `Next reminder (${nextTask.scheduledTime}): ${nextTask.title}`
      : `Assigned by caregiver: ${nextTask.title}`
    : 'Try an everyday task assigned by your caregiver with a gentle reminder.';

  const cards = [
    { title: 'What comes next?', eyebrow: 'Step by step', description: 'Put the steps of a familiar daily activity in the right order.', tone: 'garden', image: '/content/assets/images/easel.svg', imageAlt: 'Illustration of an easel', action: has('PLAY_SEQUENCE') ? 'PLAY_SEQUENCE' : 'PLAY', label: 'Play sequence game' },
    { title: 'Little everyday tasks', eyebrow: 'Practice together', description: taskDescription, tone: 'task', image: '/content/assets/images/trowel.svg', imageAlt: 'Illustration of a garden trowel', action: has('PLAY_TASK') ? 'PLAY_TASK' : null, setup: 'OPEN_SETUP', label: has('PLAY_TASK') ? 'Start a task' : 'Explore activities' },
    { title: 'Whose voice?', eyebrow: 'Listen & remember', description: has('PLAY_VOICE') ? 'Listen to a familiar voice and choose who it is.' : 'Your caregiver can record two family voices in Caregiver space to unlock this game.', tone: 'voice', image: '/content/assets/images/guitar.svg', imageAlt: 'Illustration of a guitar', action: has('PLAY_VOICE') ? 'PLAY_VOICE' : null, setup: null, lockedText: 'Set up by caregiver only', label: 'Play voice game' },
    { title: 'Who’s this?', eyebrow: 'Family photos', description: has('PLAY_FAMILY') ? 'Look at a family photo and say hello.' : 'Add two family photos to unlock this recognition game.', tone: 'family', image: '/content/assets/images/palette.svg', imageAlt: 'Illustration of a paint palette', action: has('PLAY_FAMILY') ? 'PLAY_FAMILY' : null, setup: 'OPEN_FAMILY', label: has('PLAY_FAMILY') ? 'Play photo game' : 'Add family photos' }
  ];
  const recent = Array.isArray(view?.data?.recentSummaries) ? view.data.recentSummaries : [];
  const gameTile = (game, index) => el('article', { className: `fp-game-card fp-game-card--${game.tone}`, style: `--game-index:${index}` },
    el('div', { className: 'fp-game-art' }, el('img', { src: game.image, alt: game.imageAlt, loading: 'lazy' }), el('span', { className: 'fp-game-count', 'aria-hidden': 'true' }, String(index + 1).padStart(2, '0'))),
    el('div', { className: 'fp-game-copy' }, el('p', { className: 'fp-eyebrow' }, game.eyebrow), el('h3', { className: 'fp-game-title' }, game.title), el('p', { className: 'fp-game-description' }, game.description)),
    game.action || game.setup
      ? createButton({ label: game.label, focusId: 'action:' + (game.action || game.setup), icon: game.action ? 'play' : 'settings', variant: game.action ? 'primary' : 'subtle', onClick: () => launch(game.action || game.setup, game.action === 'PLAY' ? view?.data?.routine?.id : undefined) })
      : el('p', { className: 'fp-locked-note' }, game.lockedText || 'Set up by caregiver')
  );
  const initialRecent = typeof window !== 'undefined' && window.location?.hash === '#recent';
  const gamesNavLink = el('a', {
    className: `fp-nav-link${initialRecent ? '' : ' fp-nav-link--active'}`,
    href: '#games',
    dataset: { focusId: 'nav:games' },
    ...(initialRecent ? {} : { 'aria-current': 'location' })
  }, createIcon('play', 20), el('span', {}, 'Play games'));
  const recentNavLink = el('a', {
    className: `fp-nav-link${initialRecent ? ' fp-nav-link--active' : ''}`,
    href: '#recent',
    dataset: { focusId: 'nav:recent' },
    ...(initialRecent ? { 'aria-current': 'location' } : {})
  }, createIcon('repeat', 20), el('span', {}, 'Recent activity'));
  const setActiveNav = (activeLink, inactiveLink, headingId) => {
    activeLink.classList.add('fp-nav-link--active');
    activeLink.setAttribute('aria-current', 'location');
    inactiveLink.classList.remove('fp-nav-link--active');
    inactiveLink.removeAttribute('aria-current');
    queueMicrotask(() => document.getElementById(headingId)?.focus?.({ preventScroll: false }));
  };
  gamesNavLink.addEventListener('click', () => setActiveNav(gamesNavLink, recentNavLink, 'fp-games-heading'));
  recentNavLink.addEventListener('click', () => setActiveNav(recentNavLink, gamesNavLink, 'fp-recent-heading'));
  const menu = el('nav', { className: 'fp-side-nav', 'aria-label': 'Main navigation' },
    gamesNavLink,
    recentNavLink,
    has('OPEN_SETUP') ? el('button', { className: 'fp-nav-link', type: 'button', dataset: { focusId: 'nav:OPEN_SETUP' }, onClick: () => launch('OPEN_SETUP') }, createIcon('settings', 20), el('span', {}, 'Caregiver space')) : null,
    el('div', { className: 'fp-sidebar-note' }, el('span', { className: 'fp-sidebar-dot' }), el('span', {}, 'A calm moment, together'))
  );
  return [
    createTopBar({ brandText: strings.appName, actions: [createButton({ label: 'Caregiver space', focusId: 'action:OPEN_SETUP', icon: 'settings', variant: 'subtle', onClick: () => launch('OPEN_SETUP') })] }),
    createNoticeBanner(view),
    el('div', { className: 'fp-dashboard', dataset: { homeDashboard: 'true' } },
      el('aside', { className: 'fp-dashboard-sidebar' }, el('p', { className: 'fp-sidebar-label' }, 'Your space'), menu),
      el('div', { className: 'fp-dashboard-main' },
        el('section', { className: 'fp-welcome-banner', 'aria-labelledby': 'fp-welcome-heading' },
          el('div', { className: 'fp-welcome-copy' }, el('p', { className: 'fp-eyebrow' }, 'A little joy, every day'), el('h1', { id: 'fp-welcome-heading', className: 'fp-welcome-title', tabindex: '-1', dataset: { focusTarget: 'prompt' } }, 'Good to see you.'), el('p', { className: 'fp-welcome-subtitle' }, 'Choose a familiar game. There’s no rush — we can take it one step at a time.')),
          el('div', { className: 'fp-welcome-art', 'aria-hidden': 'true' }, el('span', { className: 'fp-sun' }), el('span', { className: 'fp-leaf fp-leaf--one' }), el('span', { className: 'fp-leaf fp-leaf--two' }), el('span', { className: 'fp-art-pot' }))
        ),
        createAudioPanel(view, strings, dispatch, { showWhenIdle: true }),
        el('section', { id: 'games', className: 'fp-games-section', 'aria-labelledby': 'fp-games-heading' },
          el('div', { className: 'fp-section-heading' }, el('div', {}, el('p', { className: 'fp-eyebrow' }, 'Made for you'), el('h2', { id: 'fp-games-heading', className: 'fp-dashboard-heading', tabindex: '-1' }, 'Pick a happy moment')), el('span', { className: 'fp-section-caption' }, 'Four gentle ways to play')),
          el('div', { className: 'fp-games-grid' }, cards.map(gameTile))
        ),
        el('section', { id: 'recent', className: 'fp-recent-section', 'aria-labelledby': 'fp-recent-heading' },
          el('div', { className: 'fp-section-heading' }, el('div', {}, el('p', { className: 'fp-eyebrow' }, 'Your journey'), el('h2', { id: 'fp-recent-heading', className: 'fp-dashboard-heading', tabindex: '-1' }, 'Recent moments')),
            has('OPEN_SETUP') ? createButton({ label: 'View care notes', focusId: 'recent:OPEN_SETUP', icon: 'repeat', variant: 'subtle', onClick: () => launch('OPEN_SETUP') }) : null),
          recent.length ? el('div', { className: 'fp-recent-list' }, recent.map((item, i) => el('article', { className: 'fp-recent-item' }, el('span', { className: `fp-recent-marker fp-recent-marker--${i % 3}` }, createIcon('check', 18)), el('div', {}, el('h3', { className: 'fp-recent-title' }, item.routineTitle || 'A familiar moment'), el('p', { className: 'fp-recent-meta' }, `${item.localDate || 'Recently'} · ${item.outcome === 'finished' ? 'Completed together' : 'Took a gentle pause'}`)), el('span', { className: 'fp-recent-tag' }, item.outcome === 'finished' ? 'Lovely work' : 'All in good time')))) : el('p', { className: 'fp-empty-history' }, 'Your played games will appear here. Every moment counts, at your own pace.')
        ),
        el('p', { className: 'fp-footer-note' }, 'Made with care for the people who matter most.')
      )
    )
  ];
}

function renderLegacyHome(view, strings, dispatch) {
  const topActions = [];
  if (hasAction(view, 'OPEN_SETUP')) {
    topActions.push(
      createButton({
        label: strings.home.setupLabel,
        icon: 'settings',
        variant: 'subtle',
        focusId: 'action:OPEN_SETUP',
        onClick: () => dispatch({ type: 'OPEN_SETUP' })
      })
    );
  }

  const routines = Array.isArray(view?.data?.routines) ? view.data.routines : [];
  let selectedRoutineId = view?.data?.routine?.id || routines[0]?.id || '';
  const hasVoicePref = hasAction(view, 'SET_VOICE_PREFERENCE');
  const voicePrefEnabled = Boolean(view?.data?.voicePreference);
  const canSelectRoutine = hasAction(view, 'SELECT_ROUTINE');

  const primaryActions = [];
  if (hasAction(view, 'PLAY')) {
    primaryActions.push(
      createButton({
        label: strings.home.playLabel,
        icon: 'play',
        variant: 'primary',
        focusId: 'action:PLAY',
        onClick: () =>
          dispatch(
            selectedRoutineId
              ? { type: 'PLAY', payload: { routineId: selectedRoutineId } }
              : { type: 'PLAY' }
          )
      })
    );
  }
  if (hasAction(view, 'LATER')) {
    primaryActions.push(
      createButton({
        label: strings.home.laterLabel,
        focusId: 'action:LATER',
        onClick: () => dispatch({ type: 'LATER' })
      })
    );
  }

  return [
    createTopBar({
      brandText: strings.appName,
      actions: topActions
    }),
    createNoticeBanner(view),
    el(
      'section',
      { className: 'fp-card', 'aria-labelledby': 'fp-home-prompt' },
      el(
        'div',
        { className: 'fp-screen-header' },
        el(
          'h1',
          {
            id: 'fp-home-prompt',
            className: 'fp-prompt-heading',
            tabindex: '-1',
            dataset: { focusTarget: 'prompt' }
          },
          view?.prompt || strings.home.greeting
        ),
        el('p', { className: 'fp-subtitle' }, strings.home.subtitle)
      ),
      canSelectRoutine || routines.length > 1
        ? el(
            'div',
            { className: 'fp-field' },
            el('label', { className: 'fp-label', for: 'fp-home-activity' }, strings.home.activityLabel),
            el(
              'select',
              {
                id: 'fp-home-activity',
                className: 'fp-select',
                dataset: { focusId: 'home:activity' },
                onChange: (e) => {
                  selectedRoutineId = e.target.value;
                  if (canSelectRoutine) {
                    dispatch({ type: 'SELECT_ROUTINE', payload: { routineId: e.target.value } });
                  }
                }
              },
              routines.map((r) =>
                el('option', { value: r.id, selected: r.id === selectedRoutineId }, r.title || r.id)
              )
            )
          )
        : null,
      hasAction(view,'START_LISTEN') ? el('p', {className:'fp-help-text'}, 'Tap Listen and say the name of a game.') : null,
      createAudioPanel(view, strings, dispatch),
      hasVoicePref
        ? el(
            'label',
            { className: 'fp-check-row' },
            el('input', {
              type: 'checkbox',
              className: 'fp-checkbox',
              checked: voicePrefEnabled,
              dataset: { focusId: 'pref:voice' },
              onChange: (e) =>
                dispatch({ type: 'SET_VOICE_PREFERENCE', payload: { enabled: e.target.checked } })
            }),
            el('span', {}, strings.caregiver.voicePreferenceLabel)
          )
        : null,
      primaryActions.length > 0
        ? el('div', { className: 'fp-actions-primary' }, primaryActions)
        : null
    ),
    hasAction(view,'OPEN_SETUP') ? el('section', {className:'fp-card'},
      el('h2', {className:'fp-section-title'}, 'Whose Voice?'),
      el('p', {className:'fp-subtitle'}, hasAction(view,'PLAY_VOICE') ? 'Listen to someone you know and choose their name.' :
        view.data?.speakerCount === 1 ? 'One voice is ready. Add a recording from one more person to play.' :
        'Add a short recording from each of two people your family knows.'),
      createButton({label:hasAction(view,'PLAY_VOICE') ? 'Play Whose Voice?' : 'Set up recordings',
        onClick:() => dispatch({type:hasAction(view,'PLAY_VOICE') ? 'PLAY_VOICE' : 'OPEN_VOICES'})}),
      hasAction(view,'PLAY_VOICE') ? createButton({label:'Manage recordings', onClick:() => dispatch({type:'OPEN_VOICES'})}) : null) : null,
    ...routines.filter(r => r.id === 'zz-find-or-do').map(r =>
      el('section', {className:'fp-card'},
        el('h2', {className:'fp-section-title'}, r.title),
        createButton({label:'Play ' + r.title, focusId:'action:PLAY_TASK', onClick:() => dispatch({type:'PLAY_TASK'})}))),
    hasAction(view, 'OPEN_FAMILY') ? el('section', {className:'fp-card'},
      el('h2', {className:'fp-section-title'}, 'Who’s This?'),
      el('p', {className:'fp-subtitle'}, hasAction(view,'PLAY_FAMILY') ? 'Recognize someone in a family photo.' :
        view.data?.people?.length === 1 ? 'One photo is ready. Add a photo of one more person to play.' :
        'Add a photo of each of two people your family knows.'),
      createButton({label:hasAction(view,'PLAY_FAMILY') ? 'Play Who’s This?' : 'Set up family photos',
        focusId:'action:family', onClick:() => dispatch({type:hasAction(view,'PLAY_FAMILY') ? 'PLAY_FAMILY' : 'OPEN_FAMILY'})})
    ) : null,
    createSosStrip(view, strings, dispatch)
  ];
}

function renderInvitation(view, strings, dispatch) {
  const topActions = [];
  if (hasAction(view, 'OPEN_SETUP')) {
    topActions.push(
      createButton({
        label: strings.home.setupLabel,
        icon: 'settings',
        variant: 'subtle',
        focusId: 'action:OPEN_SETUP',
        onClick: () => dispatch({ type: 'OPEN_SETUP' })
      })
    );
  }

  const speaker = typeof view?.speakerLabel === 'string' ? view.speakerLabel.trim() : '';
  const headingText = view?.title || strings.invitation.heading;
  const promptText = view?.prompt || strings.invitation.missedMessage;
  const activeTask = view?.data?.activeTaskReminder;
  const schedTime = activeTask?.scheduledTime || (view?.data?.schedule?.enabled ? view.data.schedule.localTime : '');
  const nowHhMm = (() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  })();
  const isSilentMissed = Boolean(schedTime && nowHhMm > schedTime && view?.audioState !== 'speaking');
  const timingBadgeText = isSilentMissed
    ? `Waiting quietly from ${schedTime} today`
    : schedTime
      ? `Scheduled for ${schedTime}`
      : '';

  const primaryActions = [];
  if (hasAction(view, 'PLAY_TASK')) {
    primaryActions.push(
      createButton({
        label: 'Start this task',
        icon: 'play',
        variant: 'primary',
        focusId: 'action:PLAY_TASK',
        onClick: () => dispatch({ type: 'PLAY_TASK' })
      })
    );
  } else if (hasAction(view, 'PLAY')) {
    primaryActions.push(
      createButton({
        label: strings.invitation.playNowLabel,
        icon: 'play',
        variant: 'primary',
        focusId: 'action:PLAY',
        onClick: () => dispatch({ type: 'PLAY' })
      })
    );
  }

  const secondaryActions = [];
  if (hasAction(view, 'LATER')) {
    secondaryActions.push(
      createButton({
        label: strings.invitation.laterLabel,
        focusId: 'action:LATER',
        onClick: () => dispatch({ type: 'LATER' })
      })
    );
  }
  if (hasAction(view, 'DISMISS')) {
    secondaryActions.push(
      createButton({
        label: strings.invitation.dismissLabel,
        focusId: 'action:DISMISS',
        onClick: () => dispatch({ type: 'DISMISS' })
      })
    );
  }
  if (hasAction(view, 'REPEAT')) {
    secondaryActions.push(
      createButton({
        label: strings.round.repeatLabel,
        icon: 'repeat',
        focusId: 'action:REPEAT',
        onClick: () => dispatch({ type: 'REPEAT' })
      })
    );
  }

  return [
    createTopBar({
      brandText: strings.appName,
      actions: topActions
    }),
    createNoticeBanner(view),
    el(
      'section',
      { className: 'fp-card', 'aria-labelledby': 'fp-invite-prompt' },
      speaker
        ? el(
            'div',
            { className: 'fp-speaker-banner' },
            createIcon('speaker', 20),
            el('span', {}, `${strings.invitation.recordedByPrefix} ${speaker}`)
          )
        : null,
      timingBadgeText
        ? el('p', { className: 'fp-help-text', dataset: { region: 'invite-timing' } }, timingBadgeText)
        : null,
      headingText && headingText !== strings.invitation.heading
        ? el('p', { className: 'fp-subtitle' }, headingText)
        : !speaker && headingText
          ? el('p', { className: 'fp-subtitle' }, headingText)
          : null,
      el(
        'h1',
        {
          id: 'fp-invite-prompt',
          className: 'fp-prompt-heading',
          tabindex: '-1',
          dataset: { focusTarget: 'prompt' }
        },
        promptText
      ),
      createAudioPanel(view, strings, dispatch, { showWhenIdle: true }),
      primaryActions.length > 0
        ? el('div', { className: 'fp-actions-primary' }, primaryActions)
        : null,
      secondaryActions.length > 0
        ? el('div', { className: 'fp-actions-row' }, secondaryActions)
        : null
    )
  ];
}

function renderProgressIndicator(roundIndex, roundCount) {
  if (!Number.isInteger(roundIndex) || !Number.isInteger(roundCount) || roundCount <= 0) {
    return null;
  }
  const dots = [];
  for (let i = 0; i < roundCount; i += 1) {
    const cls = ['fp-progress-dot'];
    if (i < roundIndex) cls.push('fp-progress-dot--done');
    if (i === roundIndex) cls.push('fp-progress-dot--active');
    dots.push(el('span', { className: cls.join(' '), 'aria-hidden': 'true' }));
  }
  return el(
    'div',
    { className: 'fp-progress-row' },
    el('span', { className: 'fp-progress-pill' }, `Round ${roundIndex + 1} of ${roundCount}`),
    roundCount > 1 ? el('span', { className: 'fp-progress-dots', 'aria-hidden': 'true' }, dots) : null
  );
}

function renderRound(view, strings, dispatch) {
  const topActions = [];
  if (hasAction(view, 'PAUSE')) {
    topActions.push(
      createButton({
        label: strings.round.pauseLabel,
        icon: 'pause',
        variant: 'subtle',
        focusId: 'action:PAUSE',
        onClick: () => dispatch({ type: 'PAUSE' })
      })
    );
  }
  if (hasAction(view, 'END')) {
    topActions.push(
      createButton({
        label: strings.round.finishLabel,
        icon: 'stop',
        variant: 'stop',
        focusId: 'action:END',
        onClick: () => dispatch({ type: 'END' })
      })
    );
  }

  const canChoose = hasAction(view, 'CHOOSE');
  const canContinue = hasAction(view, 'CONTINUE');
  const offerHints = hasAction(view, 'ACCEPT_HINTS') || hasAction(view, 'DECLINE_HINTS');
  const promptText = view?.prompt || '';

  const helperButtons = [];
  if (hasAction(view, 'HINT')) {
    helperButtons.push(
      createButton({
        label: strings.round.hintLabel,
        icon: 'hint',
        focusId: 'action:HINT',
        onClick: () => dispatch({ type: 'HINT' })
      })
    );
  }
  if (hasAction(view, 'REPEAT')) {
    helperButtons.push(
      createButton({
        label: strings.round.repeatLabel,
        icon: 'repeat',
        focusId: 'action:REPEAT',
        onClick: () => dispatch({ type: 'REPEAT' })
      })
    );
  }
  if (hasAction(view, 'SHOW')) {
    helperButtons.push(
      createButton({
        label: strings.round.showLabel,
        icon: 'show',
        focusId: 'action:SHOW',
        onClick: () => dispatch({ type: 'SHOW' })
      })
    );
  }
  if (hasAction(view, 'SKIP')) {
    helperButtons.push(
      createButton({
        label: strings.round.skipLabel,
        icon: 'skip',
        focusId: 'action:SKIP',
        onClick: () => dispatch({ type: 'SKIP' })
      })
    );
  }

  const hintText = typeof view?.hint === 'string' ? view.hint.trim() : '';
  const roundPhoto = typeof view?.data?.photo === 'string' ? view.data.photo.trim() : '';

  return [
    createTopBar({
      brandText: view?.title || strings.appName,
      actions: topActions
    }),
    createNoticeBanner(view),
    el(
      'section',
      { className: `fp-card${view?.feedback ? ' fp-card--success' : ''}`, 'aria-labelledby': 'fp-round-prompt' },

      renderProgressIndicator(view?.data?.roundIndex, view?.data?.roundCount),
      el(
        'h1',
        {
          id: 'fp-round-prompt',
          className: 'fp-prompt-heading',
          tabindex: '-1',
          dataset: { focusTarget: 'prompt' }
        },
        promptText
      ),
      view?.feedback ? el('div', { className: 'fp-success-feedback', role: 'status', 'aria-live': 'polite' },
        el('span', { className: 'fp-success-mark', 'aria-hidden': 'true' }, createIcon('check', 24)),
        el('div', {}, el('strong', {}, 'Lovely work!'), el('p', {}, view.caption))) : null,
      roundPhoto

        ? el(
            'div',
            { className: 'fp-photo-preview-box' },
            el('img', { className: 'fp-photo-preview-img', src: roundPhoto, alt: 'Family photo for this round' })
          )
        : null,
      createAudioPanel(view, strings, dispatch, {
        showWhenIdle: hasAction(view, 'START_LISTEN') || hasAction(view, 'FINISH_SPEAKING')
      }),
      hintText
        ? el(
            'div',
            { className: 'fp-hint-box', role: 'note' },
            el('p', { className: 'fp-hint-title' }, createIcon('hint', 18), strings.round.hintHeading),
            el('p', { className: 'fp-hint-text' }, hintText)
          )
        : null,
      offerHints
        ? el(
            'div',
            { className: 'fp-offer-box' },
            !promptText
              ? el('p', { className: 'fp-subtitle' }, strings.assistance.offerHintsPrompt)
              : null,
            el(
              'div',
              { className: 'fp-actions-row' },
              hasAction(view, 'ACCEPT_HINTS')
                ? createButton({
                    label: strings.assistance.acceptHintsLabel,
                    icon: 'hint',
                    variant: 'primary',
                    focusId: 'action:ACCEPT_HINTS',
                    onClick: () => dispatch({ type: 'ACCEPT_HINTS' })
                  })
                : null,
              hasAction(view, 'DECLINE_HINTS')
                ? createButton({
                    label: strings.assistance.declineHintsLabel,
                    focusId: 'action:DECLINE_HINTS',
                    onClick: () => dispatch({ type: 'DECLINE_HINTS' })
                  })
                : null
            )
          )
        : null,
      createChoiceCards({
        choices: view?.choices,
        highlightedChoiceId: view?.highlightedChoiceId,
        interactive: canChoose,
        suggestedLabel: strings.round.suggestedTag,
        onChoose: (choiceId) => dispatch({ type: 'CHOOSE', payload: { choiceId } })
      }),
      canContinue
        ? el(
            'div',
            { className: 'fp-actions-primary' },
            createButton({
              label: strings.round.continueLabel,
              icon: 'play',
              variant: 'primary',
              focusId: 'action:CONTINUE',
              onClick: () => dispatch({ type: 'CONTINUE' })
            })
          )
        : null,
      helperButtons.length > 0
        ? el(
            'div',
            { className: 'fp-helper-tray' },
            el('p', { className: 'fp-helper-label' }, strings.round.helperTrayLabel),
            el('div', { className: 'fp-actions-row' }, helperButtons)
          )
        : null
    )
  ];
}

function renderPaused(view, strings, dispatch) {
  const actions = [];
  if (hasAction(view, 'RESUME')) {
    actions.push(
      createButton({
        label: strings.paused.resumeLabel,
        icon: 'play',
        variant: 'primary',
        focusId: 'action:RESUME',
        onClick: () => dispatch({ type: 'RESUME' })
      })
    );
  }
  if (hasAction(view, 'REPEAT')) {
    actions.push(
      createButton({
        label: strings.round.repeatLabel,
        icon: 'repeat',
        focusId: 'action:REPEAT',
        onClick: () => dispatch({ type: 'REPEAT' })
      })
    );
  }
  if (hasAction(view, 'END')) {
    actions.push(
      createButton({
        label: strings.paused.finishLabel,
        icon: 'stop',
        variant: 'stop',
        focusId: 'action:END',
        onClick: () => dispatch({ type: 'END' })
      })
    );
  }

  return [
    createTopBar({
      brandText: view?.title || strings.appName
    }),
    createNoticeBanner(view),
    el(
      'section',
      { className: 'fp-card', 'aria-labelledby': 'fp-paused-prompt' },
      el('div', { className: 'fp-celebration-badge', 'aria-hidden': 'true' }, createIcon('pause', 26)),
      el(
        'h1',
        {
          id: 'fp-paused-prompt',
          className: 'fp-prompt-heading',
          tabindex: '-1',
          dataset: { focusTarget: 'prompt' }
        },
        view?.prompt || strings.paused.heading
      ),
      el('p', { className: 'fp-subtitle' }, strings.paused.prompt),
      createAudioPanel(view, strings, dispatch, { showWhenIdle: true }),
      actions.length > 0 ? el('div', { className: 'fp-actions-primary' }, actions) : null
    )
  ];
}

function renderSummary(view, strings, dispatch) {
  const topActions = [];
  if (hasAction(view, 'OPEN_SETUP')) {
    topActions.push(
      createButton({
        label: strings.home.setupLabel,
        icon: 'settings',
        variant: 'subtle',
        focusId: 'action:OPEN_SETUP',
        onClick: () => dispatch({ type: 'OPEN_SETUP' })
      })
    );
  }

  const summary = view?.data?.summary || {};
  const outcomeKey = summary.outcome;
  const outcomeLabel =
    (outcomeKey && strings.summary.outcome?.[outcomeKey]) || outcomeKey || '';

  const rows = [];
  if (summary.result) rows.push([summary.selfReported ? 'Your activity update' : 'This round',
    {independent:summary.selfReported ? 'Reported done' : 'Recognized independently',
     assisted:summary.selfReported ? 'Reported done with help' : 'Recognized with help', skipped:'Skipped',stopped:'Ended early'}[summary.result]]);
  if (summary.routineTitle) {
    rows.push([strings.summary.routineLabel, summary.routineTitle]);
  }
  if (summary.localDate) {
    rows.push([strings.summary.dateLabel, summary.localDate]);
  }
  if (summary.attemptedRounds !== undefined && summary.attemptedRounds !== null) {
    rows.push([strings.summary.roundsAttempted, String(summary.attemptedRounds)]);
  }
  if (summary.hintsRequested !== undefined && summary.hintsRequested !== null) {
    rows.push([strings.summary.hintsRequested, String(summary.hintsRequested)]);
  }
  if (outcomeLabel) {
    rows.push([strings.summary.outcomeLabel, outcomeLabel]);
  }

  const routineId = view?.data?.routine?.id || '';
  const actions = [];
  if (hasAction(view, 'PLAY')) {
    actions.push(
      createButton({
        label: strings.summary.playAgainLabel,
        icon: 'play',
        variant: 'primary',
        focusId: 'action:PLAY',
        onClick: () =>
          dispatch(routineId ? { type: 'PLAY', payload: { routineId } } : { type: 'PLAY' })
      })
    );
  }
  if (hasAction(view, 'HOME')) {
    actions.push(
      createButton({
        label: strings.summary.doneLabel,
        icon: 'home',
        focusId: 'action:HOME',
        onClick: () => dispatch({ type: 'HOME' })
      })
    );
  }

  return [
    createTopBar({
      brandText: strings.appName,
      actions: topActions
    }),
    createNoticeBanner(view),
    el(
      'section',
      { className: 'fp-card', 'aria-labelledby': 'fp-summary-heading' },
      el('div', { className: 'fp-celebration-badge', 'aria-hidden': 'true' }, createIcon('check', 28)),
      el(
        'h1',
        {
          id: 'fp-summary-heading',
          className: 'fp-prompt-heading',
          tabindex: '-1',
          dataset: { focusTarget: 'prompt' }
        },
        view?.title || strings.summary.heading
      ),
      view?.prompt ? el('p', { className: 'fp-subtitle' }, view.prompt) : null,
      createAudioPanel(view, strings, dispatch),
      rows.length > 0
        ? el(
            'dl',
            { className: 'fp-summary-list' },
            rows.map(([label, val]) =>
              el(
                'div',
                { className: 'fp-summary-item' },
                el('dt', {}, label),
                el('dd', {}, val)
              )
            )
          )
        : null,
      actions.length > 0 ? el('div', { className: 'fp-actions-primary' }, actions) : null
    )
  ];
}

function renderSos(view, strings, dispatch) {
  const s = strings.sos;
  const sos = view?.data?.sos || {};
  const hasContact = Boolean(sos.hasContact);
  const topActions = [];
  if (hasAction(view, 'REPEAT')) {
    topActions.push(
      createButton({
        label: strings.round.repeatLabel,
        icon: 'repeat',
        variant: 'subtle',
        focusId: 'action:REPEAT',
        onClick: () => dispatch({ type: 'REPEAT' })
      })
    );
  }

  const bodyNodes = [];
  if (hasContact) {
    bodyNodes.push(
      el(
        'div',
        { className: 'fp-sos-contact-box' },
        el('span', { className: 'fp-stat-label' }, s.contactingPrefix),
        el('strong', { className: 'fp-prompt-heading' }, sos.contactName),
        el('span', { className: 'fp-sos-phone' }, sos.contactPhone)
      ),
      el(
        'div',
        { className: 'fp-hint-box' },
        el('p', { className: 'fp-hint-title' }, s.messagePreviewLabel),
        el('p', { className: 'fp-hint-text' }, sos.messageText)
      )
    );

    if (hasAction(view, 'SOS_CALL') && sos.telHref) {
      bodyNodes.push(
        el(
          'div',
          { className: 'fp-sos-action-group' },
          el(
            'a',
            {
              href: sos.telHref,
              className: 'fp-btn fp-btn--sos-call',
              dataset: { focusId: 'action:SOS_CALL' },
              onClick: () => dispatch({ type: 'SOS_CALL', payload: { fromLink: true } })
            },
            createIcon('phone', 24),
            el('span', {}, `${s.callLabel} ${sos.contactName}`)
          ),
          el('p', { className: 'fp-help-text' }, s.callNote)
        )
      );
    }

    if (hasAction(view, 'SOS_SMS') && sos.smsHref) {
      bodyNodes.push(
        el(
          'div',
          { className: 'fp-sos-action-group' },
          el(
            'a',
            {
              href: sos.smsHref,
              className: 'fp-btn',
              dataset: { focusId: 'action:SOS_SMS' },
              onClick: () => dispatch({ type: 'SOS_SMS', payload: { fromLink: true } })
            },
            createIcon('message', 22),
            el('span', {}, `${s.smsLabel} (${sos.contactName})`)
          ),
          el('p', { className: 'fp-help-text' }, s.smsNote)
        )
      );
    }

    if (hasAction(view, 'SOS_WHATSAPP') && sos.whatsappHref) {
      bodyNodes.push(
        el(
          'div',
          { className: 'fp-sos-action-group' },
          el(
            'a',
            {
              href: sos.whatsappHref,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'fp-btn fp-btn--sos-whatsapp',
              dataset: { focusId: 'action:SOS_WHATSAPP' },
              onClick: () => dispatch({ type: 'SOS_WHATSAPP', payload: { fromLink: true } })
            },
            createIcon('message', 22),
            el('span', {}, `${s.whatsappLabel} (${sos.contactName})`)
          ),
          el('p', { className: 'fp-help-text' }, s.whatsappNote),
          !sos.hasCountryCode ? el('p', { className: 'fp-field-error' }, s.countryCodeNote) : null
        )
      );
    }
  } else {
    bodyNodes.push(
      el(
        'div',
        { className: 'fp-error-banner', role: 'alert' },
        s.missingTitle
      ),
      el('p', { className: 'fp-subtitle' }, s.missingBody),
      hasAction(view, 'OPEN_SETUP')
        ? createButton({
            label: s.goToSetupLabel,
            icon: 'settings',
            variant: 'primary',
            focusId: 'action:OPEN_SETUP',
            onClick: () => dispatch({ type: 'OPEN_SETUP' })
          })
        : null
    );
  }

  return [
    createTopBar({
      brandText: view?.title || strings.appName,
      actions: topActions
    }),
    createNoticeBanner(view),
    el(
      'section',
      { className: 'fp-card fp-sos-card', 'aria-labelledby': 'fp-sos-heading' },
      el(
        'h1',
        {
          id: 'fp-sos-heading',
          className: 'fp-prompt-heading',
          tabindex: '-1',
          dataset: { focusTarget: 'prompt' }
        },
        view?.prompt || s.heading
      ),
      createAudioPanel(view, strings, dispatch),
      ...bodyNodes,
      hasAction(view, 'CANCEL_SOS')
        ? createButton({
            label: s.cancelLabel,
            variant: 'stop',
            focusId: 'action:CANCEL_SOS',
            onClick: () => dispatch({ type: 'CANCEL_SOS' })
          })
        : null
    )
  ];
}

function renderFamilySetup(view, strings, dispatch) {
  const topActions = [];
  if (hasAction(view, 'OPEN_SETUP')) {
    topActions.push(
      createButton({
        label: strings.home.setupLabel,
        icon: 'settings',
        variant: 'subtle',
        focusId: 'action:OPEN_SETUP',
        onClick: () => dispatch({ type: 'OPEN_SETUP' })
      })
    );
  }
  if (hasAction(view, 'HOME')) {
    topActions.push(
      createButton({
        label: strings.caregiver.backHomeLabel,
        icon: 'home',
        variant: 'subtle',
        focusId: 'action:HOME',
        onClick: () => dispatch({ type: 'HOME' })
      })
    );
  }

  const fakeState = { draftWhosThis: null, whosThisDraftItem: null };
  const section = buildWhosThisSection({
    cgState: fakeState,
    getView: () => view,
    getStringsNow: () => strings,
    getDispatch: () => dispatch
  });

  return [
    createTopBar({
      brandText: view?.title || strings.appName,
      actions: topActions
    }),
    createNoticeBanner(view),
    el(
      'div',
      { className: 'fp-screen-header' },
      el(
        'h1',
        {
          className: 'fp-prompt-heading',
          tabindex: '-1',
          dataset: { focusTarget: 'prompt' }
        },
        view?.prompt || strings.caregiver.whosThis.heading
      )
    ),
    section,
    hasAction(view, 'PLAY_FAMILY')
      ? el(
          'div',
          { className: 'fp-actions-primary' },
          createButton({
            label: 'Play Who’s This?',
            icon: 'play',
            variant: 'primary',
            focusId: 'action:PLAY_FAMILY',
            onClick: () => dispatch({ type: 'PLAY_FAMILY' })
          })
        )
      : null
  ];
}

const voiceSetupDraft = { speakerLabel: '', consent: false, error: '' };

export function buildPlayerScreen(view, strings, dispatch) {
  switch (view?.screen) {
    case 'voiceSetup': {
      const nameErrorId = 'fp-vs-name-err';
      const nameErrNode = el('p', { id: nameErrorId, className: 'fp-field-error', role: 'alert' }, voiceSetupDraft.error);
      const name = el('input', {
        id: 'fp-vs-name',
        className: `fp-input${voiceSetupDraft.error ? ' fp-input--error' : ''}`,
        maxlength: 80,
        value: voiceSetupDraft.speakerLabel,
        placeholder: 'e.g. Meera',
        'aria-invalid': voiceSetupDraft.error ? 'true' : undefined,
        onInput: (e) => {
          voiceSetupDraft.speakerLabel = e.target.value;
          if (voiceSetupDraft.error) {
            voiceSetupDraft.error = '';
            name.classList.remove('fp-input--error');
            name.removeAttribute('aria-invalid');
            nameErrNode.textContent = '';
          }
        }
      });
      const consent = el('input', {
        id: 'fp-vs-consent',
        type: 'checkbox',
        className: 'fp-checkbox',
        checked: voiceSetupDraft.consent,
        onChange: (e) => {
          voiceSetupDraft.consent = e.target.checked;
          if (voiceSetupDraft.error) {
            voiceSetupDraft.error = '';
            nameErrNode.textContent = '';
          }
        }
      });
      const vBtn = (label, type, slotId, { focusId, variant } = {}) =>
        createButton({
          label,
          variant,
          focusId: focusId || (slotId ? `voice:${type}:${slotId}` : `voice:${type}`),
          onClick: () => dispatch({ type, payload: slotId ? { slotId } : {} })
        });
      const draft = view.data.sampleDraft;
      const samples = Array.isArray(view.data.samples) ? view.data.samples : [];
      return [
        createTopBar({
          brandText: 'Familiar Play',
          actions: [
            vBtn('Caregiver setup', 'OPEN_SETUP', null, { focusId: 'action:OPEN_SETUP', variant: 'subtle' }),
            vBtn('Elder home', 'HOME', null, { focusId: 'action:HOME', variant: 'subtle' })
          ]
        }),
        el(
          'section',
          { className: 'fp-card' },
          el('h1', { className: 'fp-prompt-heading', tabindex: -1, dataset: { focusTarget: 'prompt' } }, 'Family recordings'),
          el('a', { className: 'fp-btn fp-btn--subtle', href: '/src/ui/family-voice.html', dataset: { focusId: 'voice:generated-studio' } }, 'Manage generated family voice'),
          createNoticeBanner(view),
          createAudioPanel(view, strings, dispatch, { showWhenIdle: true }),
          el('p', { className: 'fp-subtitle' }, 'Ask each speaker to say “It is good to hear from you today.” Two different voices unlock the game.'),
          hasAction(view, 'STOP_RECORD')
            ? vBtn('Stop recording', 'STOP_RECORD', null, { focusId: 'voice:record-toggle', variant: 'danger' })
            : el(
                'form',
                {
                  style: 'display:flex;flex-direction:column;gap:12px;',
                  onSubmit: (e) => {
                    e.preventDefault();
                    const speaker = voiceSetupDraft.speakerLabel.trim();
                    if (!speaker || !voiceSetupDraft.consent) {
                      voiceSetupDraft.error = strings.errors.missingSpeakerOrConsent;
                      nameErrNode.textContent = voiceSetupDraft.error;
                      if (!speaker) {
                        name.classList.add('fp-input--error');
                        name.setAttribute('aria-invalid', 'true');
                        name.focus();
                      } else {
                        consent.focus();
                      }
                      return;
                    }
                    voiceSetupDraft.error = '';
                    dispatch({ type: 'RECORD', payload: { speakerLabel: speaker, consent: voiceSetupDraft.consent } });
                  }
                },
                el('div', { className: 'fp-field' }, el('label', { className: 'fp-label', for: 'fp-vs-name' }, 'Speaker name'), name),
                el('label', { className: 'fp-check-row', for: 'fp-vs-consent' }, consent, el('span', {}, 'The speaker agrees to save their voice for this game.')),
                nameErrNode,
                el('div', { className: 'fp-actions-row' }, el('button', { type: 'submit', className: 'fp-btn fp-btn--primary', dataset: { focusId: 'voice:record-toggle' } }, 'Record voice'))
              ),
          draft || hasAction(view, 'SAVE_CLIP')
            ? el(
                'div',
                { className: 'fp-actions-row' },
                draft ? vBtn('Preview new recording', 'PREVIEW_CLIP', draft, { focusId: 'voice:preview-draft' }) : null,
                hasAction(view, 'SAVE_CLIP')
                  ? createButton({
                      label: 'Save recording',
                      icon: 'check',
                      variant: 'primary',
                      focusId: 'voice:save-draft',
                      onClick: () => {
                        voiceSetupDraft.speakerLabel = '';
                        voiceSetupDraft.consent = false;
                        voiceSetupDraft.error = '';
                        dispatch({ type: 'SAVE_CLIP', payload: { slotId: draft } });
                      }
                    })
                  : null
              )
            : null,
          samples.length === 0
            ? el('p', { className: 'fp-help-text' }, 'No family recordings saved yet. Record two different speakers above to unlock Whose Voice?.')
            : el(
                'div',
                { className: 'fp-people-list' },
                samples.map((c) =>
                  el(
                    'div',
                    { className: 'fp-actions-row' },
                    vBtn('Listen to ' + c.speakerLabel, 'PREVIEW_CLIP', c.id),
                    vBtn('Remove ' + c.speakerLabel, 'DELETE_CLIP', c.id, { variant: 'stop' })
                  )
                )
              ),
          hasAction(view, 'PLAY_VOICE') ? vBtn('Play Whose Voice?', 'PLAY_VOICE', null, { focusId: 'action:PLAY_VOICE', variant: 'primary' }) : null
        )
      ];
    }
    case 'home':
      return renderHome(view, strings, dispatch);
    case 'invitation':
      return renderInvitation(view, strings, dispatch);
    case 'round':
    case 'feedback':
      return renderRound(view, strings, dispatch);
    case 'paused':
      return renderPaused(view, strings, dispatch);
    case 'summary':
      return renderSummary(view, strings, dispatch);
    case 'sos':
      return renderSos(view, strings, dispatch);
    case 'familySetup':
      return renderFamilySetup(view, strings, dispatch);
    default:
      return renderHome(view, strings, dispatch);
  }
}
