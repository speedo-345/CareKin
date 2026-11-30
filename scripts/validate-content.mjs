/**
 * Standalone content validator (also runs as part of npm test).
 *
 * This script can be run directly to give a human-readable report:
 *   node scripts/validate-content.mjs
 *
 * Exit code 0 = all checks pass. Non-zero = at least one failure.
 *
 * The same logic is covered by tests/content.test.mjs for CI. This
 * script is a quick command-line convenience.
 */

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));
const root = join(__dir, '..');

let failures = 0;
let passes = 0;

function pass(msg) { console.log(`  ✓ ${msg}`); passes++; }
function fail(msg) { console.error(`  ✗ ${msg}`); failures++; }
function check(cond, passMsg, failMsg) { cond ? pass(passMsg) : fail(failMsg); }

function validatePack(filename) {
  console.log(`\ncontent/${filename}`);
  let pack;
  try {
    pack = JSON.parse(readFileSync(join(root, 'content', filename), 'utf8'));
    pass('parses as valid JSON');
  } catch (e) {
    fail(`JSON parse error: ${e.message}`);
    return;
  }

  check(typeof pack.locale === 'string' && pack.locale.length > 0, 'locale present', 'locale missing');
  check(typeof pack.reviewed === 'object', 'reviewed block present', 'reviewed block missing');
  check(typeof pack.reviewed?.text === 'boolean', 'reviewed.text is boolean', 'reviewed.text not boolean');
  check(Array.isArray(pack.routines) && pack.routines.length > 0, 'routines array non-empty', 'routines missing or empty');

  const REQUIRED_COMMANDS = ['PLAY','LATER','DISMISS','HINT','REPEAT','SHOW','SKIP',
    'PAUSE','RESUME','END','CONTINUE','ACCEPT_HINTS','DECLINE_HINTS','FINISH_SPEAKING'];
  for (const k of REQUIRED_COMMANDS) {
    check(Array.isArray(pack.commands?.[k]) && pack.commands[k].length > 0,
      `commands.${k} present`, `commands.${k} missing or empty`);
  }

  const allRoundIds = [];
  const allChoiceIds = [];

  for (const routine of pack.routines) {
    check(routine.id?.length > 0, `routine ${routine.id}: id present`, `routine missing id`);
    check(routine.title?.length > 0, `routine ${routine.id}: title present`, `routine ${routine.id}: title missing`);
    check(Array.isArray(routine.rounds) && routine.rounds.length >= 1 && routine.rounds.length <= 3,
      `routine ${routine.id}: 1–3 rounds`, `routine ${routine.id}: rounds out of range`);

    for (const round of routine.rounds) {
      check(round.id?.length > 0, `round ${round.id}: id present`, `round missing id`);
      check(round.prompt?.trim().length > 0, `round ${round.id}: prompt present`, `round ${round.id}: prompt missing`);
      check(round.hint?.trim().length > 0, `round ${round.id}: hint present`, `round ${round.id}: hint missing`);
      check(round.targetId?.length > 0, `round ${round.id}: targetId present`, `round ${round.id}: targetId missing`);
      check(Array.isArray(round.choices) && round.choices.length === 2, `round ${round.id}: exactly 2 choices`, `round ${round.id}: not 2 choices`);

      if (Array.isArray(round.choices) && round.choices.length === 2) {
        const ids = round.choices.map(c => c.id);
        const labels = round.choices.map(c => c.label?.toLowerCase().trim());
        check(ids[0] !== ids[1], `round ${round.id}: distinct choice IDs`, `round ${round.id}: duplicate choice IDs`);
        check(labels[0] !== labels[1], `round ${round.id}: distinct choice labels`, `round ${round.id}: duplicate choice labels`);
        check(ids.includes(round.targetId), `round ${round.id}: targetId matches a choice`, `round ${round.id}: targetId not in choices`);

        const allAliases = round.choices.flatMap(c => c.aliases?.map(a => a.toLowerCase().trim()) ?? []);
        const uniqueAliases = new Set(allAliases);
        check(uniqueAliases.size === allAliases.length, `round ${round.id}: no duplicate aliases`, `round ${round.id}: duplicate aliases`);
      }

      allRoundIds.push(round.id);
      allChoiceIds.push(...(round.choices?.map(c => c.id) ?? []));
    }
  }

  const uniqueRoundIds = new Set(allRoundIds);
  check(uniqueRoundIds.size === allRoundIds.length, 'all round IDs globally unique', 'duplicate round IDs found');
  const uniqueChoiceIds = new Set(allChoiceIds);
  check(uniqueChoiceIds.size === allChoiceIds.length, 'all choice IDs globally unique', 'duplicate choice IDs found');

  if (filename === 'as.json') {
    check(pack.reviewed.text === false,
      'as.json: reviewed.text is false (draft)',
      'as.json: reviewed.text must stay false until reviewer signs off');
  }
}

validatePack('en.json');
validatePack('as.json');

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures > 0 ? 1 : 0);
