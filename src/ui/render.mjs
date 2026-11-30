import { el, syncDictationCapsule } from './components.mjs';
import { getStrings } from './strings.mjs';
import { buildPlayerScreen } from './player-screens.mjs';
import { mountCaregiverScreen } from './caregiver-screen.mjs';
import {familyEditor} from './family-editor.mjs';

const rootStates = new WeakMap();

function applyVisionClasses(shell, view) {
  const vision = view?.data?.profile?.visionSupport;
  const hearing = view?.data?.profile?.hearingSupport;
  shell.classList.toggle('fp-shell--extra-large', vision === 'extra_large');
  shell.classList.toggle('fp-shell--high-contrast', vision === 'high_contrast');
  // Kiro: hearing accommodation — captions-first shows caption panel permanently.
  shell.classList.toggle('fp-shell--captions-first', hearing === 'captions_first');
}

function getPromptKey(view) {
  const screen = view?.screen || 'home';
  const routineId = view?.data?.routine?.id || '';
  const roundIndex = view?.data?.roundIndex ?? '';
  const prompt = view?.prompt || '';
  const title = view?.title || '';
  return `${screen}|${routineId}|${roundIndex}|${prompt}|${title}`;
}

const FOCUS_SWAP_FALLBACKS = {
  'action:START_LISTEN': ['action:FINISH_SPEAKING', 'action:ENABLE_SPEECH'],
  'action:FINISH_SPEAKING': ['action:START_LISTEN', 'action:ENABLE_SPEECH'],
  'action:ENABLE_SPEECH': ['action:FINISH_SPEAKING', 'action:START_LISTEN'],
  'action:CLEAR_DATA': ['action:CONFIRM_CLEAR'],
  'action:CANCEL_CLEAR': ['action:CLEAR_DATA'],
  'action:CONFIRM_CLEAR': ['action:CLEAR_DATA']
};

function findFocusTargetById(shell, previousFocusId) {
  if (!previousFocusId) return null;
  const candidates = [previousFocusId, ...(FOCUS_SWAP_FALLBACKS[previousFocusId] || [])];
  for (const id of candidates) {
    const match = shell.querySelector(`[data-focus-id="${CSS.escape(id)}"]`);
    if (match && !match.disabled) return match;
  }
  return null;
}

/**
 * Renders the current Familiar Play view into `root` and wires interactions to `dispatch`.
 * Preserves caregiver draft edits and focus during status rerenders, and moves focus
 * to the new prompt on screen/round navigation while keeping focus stable on repeat.
 */
export function render(root, view, dispatch) {
  if (!root) {
    throw new Error('render(root, view, dispatch) requires a valid DOM root element.');
  }

  const safeView = view && typeof view === 'object' ? view : { screen: 'home', actions: [] };
  const safeDispatch = typeof dispatch === 'function' ? dispatch : () => {};
  const strings = getStrings(safeView);
  const screen = safeView.screen || 'home';
  const locale = safeView.locale || 'en';
  if (screen === 'familySetup') {
    rootStates.delete(root);
    familyEditor(root, safeView, safeDispatch);
    syncDictationCapsule(root, safeView, safeDispatch);
    return;
  }

  let state = rootStates.get(root);
  if (!state) {
    state = {
      mountedScreen: null,
      lastPromptKey: null,
      shell: null,
      caregiver: null
    };
    rootStates.set(root, state);
  }

  // Caregiver editor stays mounted across rerenders so typing, cursor and unsaved edits survive
  if (screen === 'caregiver' && state.mountedScreen === 'caregiver' && state.caregiver?.updateInPlace) {
    state.shell.setAttribute('lang', locale);
    applyVisionClasses(state.shell, safeView);
    state.caregiver.updateInPlace(safeView, strings, safeDispatch);
    syncDictationCapsule(state.shell, safeView, safeDispatch);
    return;
  }

  if (state.mountedScreen === 'caregiver' && screen !== 'caregiver') {
    state.caregiver?.cleanup?.();
  }

  const wasInsideRoot = root.contains(document.activeElement);
  const previousFocusId = wasInsideRoot ? document.activeElement?.dataset?.focusId : null;

  const shell = el('div', {
    className: 'fp-shell',
    lang: locale,
    dataset: { screen }
  });
  applyVisionClasses(shell, safeView);
  shell.classList.toggle('fp-shell--dashboard', screen === 'home');

  if (screen === 'caregiver') {
    mountCaregiverScreen(shell, state, safeView, strings, safeDispatch);
    syncDictationCapsule(shell, safeView, safeDispatch);
    root.replaceChildren(shell);
    state.shell = shell;
    state.mountedScreen = 'caregiver';
    state.lastPromptKey = getPromptKey(safeView);
    const focusTarget =
      safeView?.data?.focusField === 'sosPhone'
        ? shell.querySelector('#fp-ob-sos-phone')
        : shell.querySelector('[data-focus-target="prompt"]');
    focusTarget?.focus({ preventScroll: false });
    return;
  }

  state.caregiver = null;
  const children = buildPlayerScreen(safeView, strings, safeDispatch);
  shell.replaceChildren(...children.filter(Boolean));
  syncDictationCapsule(shell, safeView, safeDispatch);
  root.replaceChildren(shell);
  state.shell = shell;
  state.mountedScreen = screen;

  const nextPromptKey = getPromptKey(safeView);
  const isSamePrompt = nextPromptKey === state.lastPromptKey;
  state.lastPromptKey = nextPromptKey;

  if (isSamePrompt && previousFocusId) {
    const sameControl = findFocusTargetById(shell, previousFocusId);
    if (sameControl) {
      sameControl.focus({ preventScroll: true });
      return;
    }
  }

  if (!isSamePrompt) {
    const promptTarget = shell.querySelector('[data-focus-target="prompt"]');
    promptTarget?.focus({ preventScroll: false });
  }
}
