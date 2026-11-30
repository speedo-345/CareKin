# content/fixtures/ — demo material for Whose Voice? and What Comes Next?

All data here is fictional. No real people, no real recordings. A consenting
team member records scripts from `whose-voice.json` for the demo.

## Whose Voice? — whose-voice.json

| Field | Purpose |
|---|---|
| `speakers[].id` | Stable fixture ID (`speaker-meera` …) |
| `speakers[].speakerLabel` | Name shown in the voice profile; also the recognizer's spoken-name key |
| `speakers[].aliases` | Accepted spoken phrases (must normalize distinctly) |
| `speakers[].relation` | Fictional relation shown in setup |
| `speakers[].scripts[]` | 6–12-word original recording scripts (invitation / reassurance / hint / praise) |

**Codex consumption:** clip slots come from `slotsFor(routine)`; record each
script via `RECORD` with `speakerLabel` from this file. `voiceRound(clips)` in
`src/core/voice-game.mjs` groups approved clips by speaker automatically.

## What Comes Next? — what-comes-next.json

Each entry in `sequences[]` is already a valid routine for
`validateRoutine(routine)` in `src/core/routine.mjs`: `id`, `title`, `locale`,
optional `invitation`, and 1–3 rounds with two choices, `targetId`, `hint`,
`aliases` and an existing local asset under `assets/images/`.

**Codex consumption:** seed via `openDevice([...routines])` or save through
`SAVE_ROUTINE`. `sequenceRound(routine, progress)` in
`src/core/sequence-game.mjs` picks one ordered step per play.

## Asset reuse

All image references point at existing files in `content/assets/images/`:
glass, plate, napkin, watering-can, basket, garden-gloves, sun-hat, trowel,
spray-bottle. No new assets required.

## Validation

`node scripts/validate-content.mjs` validates these fixtures alongside the
locale packs: unique IDs, distinct aliases, valid targets, complete
sequences, and existing asset paths.
