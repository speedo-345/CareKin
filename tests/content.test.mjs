/**
 * Content validation tests (Step 04 / F01, F10)
 *
 * These tests run with zero dependencies on src/. They validate the structural
 * and semantic correctness of content/*.json before any core code arrives.
 *
 * Requirements traced:
 *   F01 — unique IDs, distinct choices, valid targetId, non-empty hints/prompts
 *   F10 — locale field present, reviewed flag present, commands present
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));
const root = join(__dir, '..');

function loadLocale(filename) {
  const raw = readFileSync(join(root, 'content', filename), 'utf8');
  return JSON.parse(raw);
}

const LOCALE_FILES = ['en.json', 'as.json'];
const REQUIRED_COMMAND_KEYS = [
  'PLAY', 'LATER', 'DISMISS', 'HINT', 'REPEAT', 'SHOW', 'SKIP',
  'PAUSE', 'RESUME', 'END', 'CONTINUE', 'ACCEPT_HINTS', 'DECLINE_HINTS',
  'FINISH_SPEAKING',
];

for (const filename of LOCALE_FILES) {
  describe(`content/${filename}`, () => {
    let pack;

    test('parses as valid JSON', () => {
      pack = loadLocale(filename);
      assert.ok(pack, 'pack is truthy');
    });

    test('has required top-level fields', () => {
      pack = pack ?? loadLocale(filename);
      assert.ok(typeof pack.locale === 'string' && pack.locale.length > 0,
        'locale is a non-empty string');
      assert.ok(typeof pack.reviewed === 'object' && pack.reviewed !== null,
        'reviewed block is present');
      assert.ok(typeof pack.reviewed.text === 'boolean',
        'reviewed.text is boolean');
      assert.ok(typeof pack.reviewed.recordedVoice === 'boolean',
        'reviewed.recordedVoice is boolean');
      assert.ok(typeof pack.reviewed.liveRecognition === 'boolean',
        'reviewed.liveRecognition is boolean');
      assert.ok(typeof pack.strings === 'object', 'strings block is present');
      assert.ok(typeof pack.commands === 'object', 'commands block is present');
      assert.ok(Array.isArray(pack.routines), 'routines is an array');
    });

    test('commands contains all required action types', () => {
      pack = pack ?? loadLocale(filename);
      for (const key of REQUIRED_COMMAND_KEYS) {
        assert.ok(Array.isArray(pack.commands[key]) && pack.commands[key].length > 0,
          `commands.${key} is a non-empty array`);
      }
    });

    test('command aliases are non-empty strings', () => {
      pack = pack ?? loadLocale(filename);
      for (const [action, aliases] of Object.entries(pack.commands)) {
        for (const alias of aliases) {
          assert.ok(typeof alias === 'string' && alias.trim().length > 0,
            `commands.${action} alias "${alias}" is a non-empty string`);
        }
      }
    });

    test('routines have unique IDs', () => {
      pack = pack ?? loadLocale(filename);
      const ids = pack.routines.map(r => r.id);
      const unique = new Set(ids);
      assert.equal(unique.size, ids.length,
        `duplicate routine IDs: ${ids.filter((id, i) => ids.indexOf(id) !== i).join(', ')}`);
    });

    test('each routine has required fields', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        assert.ok(typeof routine.id === 'string' && routine.id.length > 0,
          `routine.id is non-empty`);
        assert.ok(typeof routine.title === 'string' && routine.title.length > 0,
          `routine ${routine.id}: title is non-empty`);
        assert.ok(typeof routine.locale === 'string',
          `routine ${routine.id}: locale is present`);
        assert.ok(Array.isArray(routine.rounds) && routine.rounds.length >= 1
          && routine.rounds.length <= 3,
          `routine ${routine.id}: rounds is array of 1–3`);
      }
    });

    test('rounds have unique IDs within each routine', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        const ids = routine.rounds.map(r => r.id);
        const unique = new Set(ids);
        assert.equal(unique.size, ids.length,
          `routine ${routine.id}: duplicate round IDs`);
      }
    });

    test('all round IDs are globally unique across the pack', () => {
      pack = pack ?? loadLocale(filename);
      const all = pack.routines.flatMap(r => r.rounds.map(rd => rd.id));
      const unique = new Set(all);
      assert.equal(unique.size, all.length,
        `duplicate round IDs across routines: ${all.filter((id, i) => all.indexOf(id) !== i).join(', ')}`);
    });

    test('each round has required fields', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        for (const round of routine.rounds) {
          assert.ok(typeof round.id === 'string' && round.id.length > 0,
            `round.id is non-empty`);
          assert.ok(typeof round.prompt === 'string' && round.prompt.trim().length > 0,
            `round ${round.id}: prompt is non-empty`);
          assert.ok(typeof round.hint === 'string' && round.hint.trim().length > 0,
            `round ${round.id}: hint is non-empty`);
          assert.ok(typeof round.targetId === 'string' && round.targetId.length > 0,
            `round ${round.id}: targetId is non-empty`);
          assert.ok(Array.isArray(round.choices) && round.choices.length === 2,
            `round ${round.id}: exactly two choices`);
        }
      }
    });

    test('each round has exactly two distinct choices', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        for (const round of routine.rounds) {
          const labels = round.choices.map(c => c.label.toLowerCase().trim());
          assert.notEqual(labels[0], labels[1],
            `round ${round.id}: choices must have distinct labels`);
          const ids = round.choices.map(c => c.id);
          assert.notEqual(ids[0], ids[1],
            `round ${round.id}: choices must have distinct IDs`);
        }
      }
    });

    test('targetId matches one of the two choice IDs in each round', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        for (const round of routine.rounds) {
          const choiceIds = round.choices.map(c => c.id);
          assert.ok(choiceIds.includes(round.targetId),
            `round ${round.id}: targetId "${round.targetId}" not in choices [${choiceIds.join(', ')}]`);
        }
      }
    });

    test('all choice IDs are globally unique across the pack', () => {
      pack = pack ?? loadLocale(filename);
      const all = pack.routines
        .flatMap(r => r.rounds.flatMap(rd => rd.choices.map(c => c.id)));
      const unique = new Set(all);
      assert.equal(unique.size, all.length,
        `duplicate choice IDs: ${all.filter((id, i) => all.indexOf(id) !== i).join(', ')}`);
    });

    test('each choice has non-empty label and at least one alias', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        for (const round of routine.rounds) {
          for (const choice of round.choices) {
            assert.ok(typeof choice.label === 'string' && choice.label.trim().length > 0,
              `choice ${choice.id}: label is non-empty`);
            assert.ok(Array.isArray(choice.aliases) && choice.aliases.length >= 1,
              `choice ${choice.id}: at least one alias`);
          }
        }
      }
    });

    test('no duplicate aliases within a round (case-insensitive)', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        for (const round of routine.rounds) {
          const all = round.choices.flatMap(c => c.aliases.map(a => a.toLowerCase().trim()));
          const unique = new Set(all);
          assert.equal(unique.size, all.length,
            `round ${round.id}: duplicate aliases across choices: ` +
            all.filter((a, i) => all.indexOf(a) !== i).join(', '));
        }
      }
    });

    test('image references (if present) point to plausible paths', () => {
      pack = pack ?? loadLocale(filename);
      for (const routine of pack.routines) {
        for (const round of routine.rounds) {
          for (const choice of round.choices) {
            if (choice.image !== undefined) {
              assert.ok(typeof choice.image === 'string' && choice.image.length > 0,
                `choice ${choice.id}: image is a non-empty string`);
              assert.ok(
                choice.image.startsWith('assets/') || choice.image.startsWith('/assets/'),
                `choice ${choice.id}: image path should start with assets/ — got "${choice.image}"`
              );
            }
          }
        }
      }
    });

    test('Assamese pack is marked reviewed:false for all modalities (until reviewer signs off)', () => {
      if (filename !== 'as.json') return;
      pack = pack ?? loadLocale(filename);
      assert.equal(pack.reviewed.text, false,
        'as.json: reviewed.text must remain false until a named reviewer approves');
      assert.equal(pack.reviewed.recordedVoice, false,
        'as.json: reviewed.recordedVoice is false');
      assert.equal(pack.reviewed.liveRecognition, false,
        'as.json: reviewed.liveRecognition is false');
    });
  });
}
