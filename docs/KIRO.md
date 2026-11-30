# Kiro brief

## Current assignment

Use Auto with default effort. Own reusable demo content for Whose Voice? and What Comes Next? Supply fictional speaker names and short original recording scripts, plus familiar two- or three-step sequences with spoken prompts, choices and hints. Identify existing assets that fit. Store the materials under content/fixtures/ and list the paths here. Antigravity owns verification and tests/QA-RESULTS.md.

Work in the familiar-play project folder. Use Auto with default adaptive thinking.
Own `content/**`, `tests/**` and `scripts/**`.

## Your responsibilities

1. **Content** (`content/en.json`, `content/as.json`): two fictional low-risk routines
   (gardening and setting a table) with up to three two-choice rounds each. Plausible
   adult wording, stable IDs, distinct choices, a specific hint and accepted phrases.
   Validate IDs, targets, duplicate aliases and local asset references. Mark Assamese
   as `reviewed: false` until a named fluent reviewer checks it.

2. **Tests** (`tests/`): Node built-in tests traceable to F01–F12. Content validation
   runs before core arrives. Exercise real production exports once available.

3. **Scripts and packaging** (`scripts/`): localhost static server, explicit launch/
   test/demo commands, and a release checklist in `tests/RELEASE.md`.

## Content schema

Each locale file follows this shape:

\`\`\`json
{
  "locale": "en",
  "reviewed": { "text": true, "recordedVoice": false, "liveRecognition": false,
                "reviewer": null },
  "strings": { ... },
  "commands": { "PLAY": ["play", "yes"], ... },
  "routines": [ { routine shape from contract } ]
}
\`\`\`

## Test boundary

The test boundary is `src/core/session.mjs` with `createSession(routine, options)` and
`transition(state, event)`. Both are pure. Tests that depend on this export are marked
pending until the file exists.

## Fake adapters

You may supply fake adapters under `tests/fakes/`. They must not be imported by
production code.

## Evidence standard

A synthetic event is not device verification. Browser checklist items in
`tests/RELEASE.md` require a named tester and a real device (or identified emulator).
