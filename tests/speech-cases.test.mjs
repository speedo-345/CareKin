// Reference labels for transcripts. These examples do not measure audio transcription.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {matchIntent} from '../src/audio/turns.mjs'

const pack = JSON.parse(readFileSync(new URL('../content/en.json', import.meta.url)))
const cases = [
  ['round-gardening-water-en', 'I would use the watering can', 'choice-watering-can'],
  ['round-gardening-water-en', 'my basket please', 'choice-basket'],
  ['round-gardening-water-en', 'not the watering can', 'UNKNOWN'],
  ['round-gardening-gloves-en', 'I choose the gloves', 'choice-garden-gloves'],
  ['round-gardening-gloves-en', 'the hat or the gloves', 'UNKNOWN'],
  ['round-gardening-seeds-en', 'I’d use the trowel', 'choice-trowel-seeds'],
  ['round-table-drink-en', 'a glass', 'choice-glass'],
  ['round-table-drink-en', 'please give me a hint', 'HINT'],
  ['round-table-drink-en', 'not sure', 'UNKNOWN'],
  ['round-table-cutlery-en', 'I would choose the spoon', 'choice-spoon'],
  ['round-table-cutlery-en', 'fork', 'UNKNOWN', 0.2],
  ['round-table-napkin-en', 'the drinks mat', 'choice-coaster'],
  ['round-music-strum-en', 'I’d choose the guitar', 'choice-strum-guitar'],
  ['round-music-strum-en', 'a drum', 'choice-strum-drum'],
  ['round-music-strum-en', 'say it again please', 'REPEAT'],
  ['round-music-shake-en', 'the shakers', 'choice-shake-maracas'],
  ['round-music-shake-en', 'I would not use the shakers', 'UNKNOWN'],
  ['round-music-beat-en', 'the round drum', 'choice-beat-drum'],
  ['round-paint-stroke-en', 'the brush please', 'choice-stroke-brush'],
  ['round-paint-stroke-en', 'the brush', 'UNKNOWN', 0],
  ['round-paint-mix-en', 'I would use the mixing board', 'choice-mix-palette'],
  ['round-paint-mix-en', 'a guitar', 'UNKNOWN'],
  ['round-paint-stand-en', 'stop please', 'END'],
  ['round-paint-stand-en', '', 'SILENCE']
]
const rounds = pack.routines.flatMap(r => r.rounds)
for (const [id, words, expected, confidence = 0.9] of cases) {
  test(id + ' • ' + (words || '(silence)'), () => {
    const {choices} = rounds.find(r => r.id === id)
    const actions = ['CHOOSE', 'HINT', 'REPEAT', 'SHOW', 'SKIP', 'PAUSE', 'END']
    const result = matchIntent(words, {choices, actions, locale:'en'}, pack.commands, confidence)
    assert.equal(result.payload?.choiceId ?? result.type, expected)
  })
}
