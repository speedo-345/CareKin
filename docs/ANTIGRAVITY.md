# Antigravity brief

## Current assignment

Own all verification for the remaining build. Start with Game 2 in tests/QA-RESULTS.md. Run npm test, npm run validate and the existing contracts/browser-check.mjs against the local server. Exercise the new game through the actual UI. Add focused regression tests when needed. Write results, reproduction steps, and unverified physical-device checks in tests/QA-RESULTS.md. Append a section for each later feature when it lands. Report production bugs for Codex to fix. Use Gemini 4 Hydrogen at Medium.

Work in the familiar-play project folder. Use Gemini 4 Hydrogen Medium (or available
Flash model at Medium). Own `index.html` and `src/ui/**`. Codex owns `src/app.mjs` integration.

## Your interface contract

Read [contracts/README.md](../contracts/README.md). You export
`render(root, view, dispatch)` from `src/ui/render.mjs`. Codex calls it. The view
shape and dispatch types are defined in the contract. You receive a plain view object
and return nothing — side effects through dispatch only.

## Steps you own

| Step | Work |
|---|---|
| 03 | Build mobile player home and invitation against mock views. Tab and touch can choose Play or Later. |
| 07 | Render game, paused and summary views. Keyboard focus, large targets, captions and actions work at phone width. |
| 10 | Build routine, reminder and recording editors with explicit consent, preview and deletion. Unsaved edits survive rerendering while the editor is open. |
| 16 | Inspect the integrated app at 360 px and 200% zoom. Correct clipped actions, lost focus and illegible listening states in UI files. |

## Accessibility requirements (F11)

- One primary action per screen.
- Minimum 48 CSS px touch target for every player action.
- Visible keyboard focus indicator.
- Captions displayed beside audio (not hidden by default).
- Large readable text; layout must not break or scroll horizontally at 360 CSS px wide.
- 200% zoom must not clip primary actions.
- Focus moves to the new prompt after navigation and stays stable on repeat.

## UI preview

Provide a standalone `src/ui/preview.mjs` that imports the renderer with mock state
and logs dispatched actions. Production views never import a fixture.

## Content note

Seed content lives in `content/en.json` (Kiro's work). Your mock states may reference
the same routine and choice IDs defined there so preview and content stay in sync.
