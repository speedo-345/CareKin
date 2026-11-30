/**
 * Intent matching tests (F06)
 *
 * Tests src/audio/turns.mjs#matchIntent — the pure function that maps a
 * recognised speech string to a command or choice event.
 *
 * Requirements traced:
 *   F06 — match localized accepted choice phrases and commands only
 *          against the current prompt; ambiguous answers request
 *          clarification (UNKNOWN); uncertain confidence is UNKNOWN;
 *          silence is SILENCE.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { matchIntent } from '../src/audio/turns.mjs';

const VIEW = {
  screen: 'round',
  locale: 'en',
  choices: [
    { id: 'choice-watering-can', label: 'The little watering can', aliases: ['watering can', 'the can', 'little can'] },
    { id: 'choice-trowel', label: 'The small trowel', aliases: ['trowel', 'the trowel', 'small trowel'] },
  ],
  actions: ['CHOOSE', 'HINT', 'REPEAT', 'SHOW', 'SKIP', 'END'],
};

const COMMANDS = {
  HINT: ['hint', 'help'],
  REPEAT: ['again', 'say that again', 'repeat'],
  SHOW: ['show me', 'show'],
  SKIP: ['skip', 'next'],
  END: ['finish', 'stop', 'done'],
};

describe('F06 — choice phrase matching', () => {
  test('exact choice label match', () => {
    const result = matchIntent('The little watering can', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'CHOOSE');
    assert.equal(result.payload.choiceId, 'choice-watering-can');
  });

  test('alias match works', () => {
    const result = matchIntent('watering can', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'CHOOSE');
    assert.equal(result.payload.choiceId, 'choice-watering-can');
  });

  test('second choice alias match works', () => {
    const result = matchIntent('small trowel', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'CHOOSE');
    assert.equal(result.payload.choiceId, 'choice-trowel');
  });

  test('case-insensitive matching', () => {
    const result = matchIntent('WATERING CAN', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'CHOOSE');
  });

  test('punctuation and extra whitespace are normalised', () => {
    const result = matchIntent('  the little watering can! ', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'CHOOSE');
    assert.equal(result.payload.choiceId, 'choice-watering-can');
  });
});

describe('F06 — command matching', () => {
  test('hint command matches', () => {
    const result = matchIntent('hint', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'HINT');
  });

  test('repeat command matches', () => {
    const result = matchIntent('say that again', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'REPEAT');
  });

  test('skip command matches', () => {
    const result = matchIntent('skip', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'SKIP');
  });

  test('end command matches', () => {
    const result = matchIntent('finish', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'END');
  });

  test('game request and game-section navigation only match when the view allows them', () => {
    const home = {...VIEW, actions: ['ASK_GAME', 'OPEN_GAMES', 'OPEN_RECENT', 'OPEN_SETUP', 'PLAY', 'PLAY_TASK']};
    const commands = {
      ...COMMANDS,
      ASK_GAME: ['play a game'],
      OPEN_GAMES: ['go to games'],
      OPEN_RECENT: ['recent activity'],
      OPEN_SETUP: ['caregiver space'],
      PLAY: ['garden moments', 'play garden moments'],
      PLAY_TASK: ['find it or do it', 'play a task']
    };
    assert.equal(matchIntent('play a game', home, commands, 1).type, 'ASK_GAME');
    assert.equal(matchIntent('go to games', home, commands, 1).type, 'OPEN_GAMES');
    assert.equal(matchIntent('recent activity', home, commands, 1).type, 'OPEN_RECENT');
    assert.equal(matchIntent('caregiver space', home, commands, 1).type, 'OPEN_SETUP');
    assert.equal(matchIntent('play garden moments', home, commands, 1).type, 'PLAY');
    assert.equal(matchIntent('Find It or Do It', home, commands, 1).type, 'PLAY_TASK');
    assert.equal(matchIntent('play a game', VIEW, commands, 1).type, 'UNKNOWN');
  });
});

describe('F06 — ambiguity and uncertainty', () => {
  test('silence (empty text) returns SILENCE', () => {
    const result = matchIntent('', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'SILENCE');
  });

  test('whitespace-only text returns SILENCE', () => {
    const result = matchIntent('   ', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'SILENCE');
  });

  test('low confidence returns UNKNOWN even for a known phrase', () => {
    const result = matchIntent('watering can', VIEW, COMMANDS, 0.4);
    assert.equal(result.type, 'UNKNOWN');
  });

  test('unrecognised phrase returns UNKNOWN', () => {
    const result = matchIntent('the weather is lovely today', VIEW, COMMANDS, 1);
    assert.equal(result.type, 'UNKNOWN');
  });

  test('phrase matching multiple choices returns UNKNOWN (clarify)', () => {
    // A phrase that would match both choices is impossible with distinct
    // aliases, but a phrase matching one choice AND one command is ambiguous.
    // Build a pathological commands map where "can" is also a command alias.
    const ambiguousCommands = { ...COMMANDS, SHOW: ['the can'] };
    const result = matchIntent('the can', VIEW, ambiguousCommands, 1);
    // "can" is an alias for choice-watering-can AND the SHOW command
    assert.equal(result.type, 'UNKNOWN', 'ambiguous match resolves to UNKNOWN');
  });

  test('command not in view.actions is not matched', () => {
    // PAUSE is not in the current view actions — its alias should not fire
    const commandsWithPause = { ...COMMANDS, PAUSE: ['hold on'] };
    const result = matchIntent('hold on', VIEW, commandsWithPause, 1);
    // "hold on" matches PAUSE which is not allowed in this view
    assert.notEqual(result.type, 'PAUSE');
  });

  test('choice not in current view is not matched', () => {
    const otherView = {
      ...VIEW,
      choices: [
        { id: 'choice-glass', label: 'Glass', aliases: ['the glass', 'cup'] },
        { id: 'choice-plate', label: 'Plate', aliases: ['the plate', 'dish'] },
      ],
    };
    // Saying "watering can" while the table round is active
    const result = matchIntent('watering can', otherView, COMMANDS, 1);
    assert.equal(result.type, 'UNKNOWN', 'stale round phrase not matched against new round');
  });

  test('confusion, unmapped destinations (relaxation/back/schedule), and destructive voice safety', () => {
    const home = {
      ...VIEW,
      choices: [],
      actions: ['ASK_GAME', 'OPEN_GAMES', 'OPEN_RECENT', 'OPEN_SETUP', 'PLAY', 'PLAY_SEQUENCE', 'PLAY_TASK']
    };
    const homeCommands = {
      ...COMMANDS,
      ASK_GAME: ['play a game', 'choose a game'],
      OPEN_GAMES: ['open games', 'go to games'],
      OPEN_RECENT: ['recent activity'],
      OPEN_SETUP: ['caregiver space'],
      PLAY_SEQUENCE: ['what comes next', 'sequence game'],
      PLAY_TASK: ['find it or do it', 'play a task'],
      CONFIRM_CLEAR: ['yes clear everything', 'clear all data']
    };
    // Unsupported or ambiguous phrasing never mis-routes
    assert.equal(matchIntent('relaxation music please', home, homeCommands, 1).type, 'UNKNOWN');
    assert.equal(matchIntent('today schedule', home, homeCommands, 1).type, 'UNKNOWN');
    assert.equal(matchIntent('go back', home, homeCommands, 1).type, 'UNKNOWN');
    assert.equal(matchIntent('next task', home, homeCommands, 1).type, 'UNKNOWN');
    // Destructive actions never trigger when excluded from view.actions
    assert.equal(matchIntent('yes clear everything', home, homeCommands, 1).type, 'UNKNOWN');
    // Caps Lock / ALL CAPS spoken input still matches case-insensitively
    assert.equal(matchIntent('WHAT COMES NEXT', home, homeCommands, 0.9).type, 'PLAY_SEQUENCE');
  });
});
