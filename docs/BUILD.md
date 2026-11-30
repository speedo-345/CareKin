# Two day build order

**Model allocation.** Codex uses GPT-6.2 Astra High for state, audio, storage and
integration. Reserve Extra High for a reproducible concurrency bug that survives a
focused fix. Antigravity uses Gemini 4 Hydrogen Medium for interface work, or the
available Flash model at Medium. Kiro uses Auto with default adaptive thinking for
content, tests and packaging. The tools' model menus vary by plan.
[Antigravity model selection](https://antigravity.google/docs/models) ·
[Kiro model selection](https://kiro.dev/docs/models/available-models/)

Times are planning targets for two days with parallel contributors. Begin with steps
1–2. Antigravity and Kiro can start from the written contract while Codex builds. Each
numbered item ends in an observable check.

| Step | Owner | Work and completion check |
|---|---|---|
| 01 | Codex | Freeze the render/event contract and one gardening round. All three owners can identify who produces and consumes a choice event. |
| 02 | Codex | First-hour device spike. Unlock audio, play a clip, listen across a pause, clarify, repeat and stop. Record five actual turns. If this fails, keep the touch and clip demo, time-box one audio fix and disclose the gap. |
| 03 | Antigravity | Build mobile player home and invitation against mock views. Tab and touch can choose Play or Later. |
| 04 | Kiro | Create fictional gardening and table-setting content using the same two-choice mechanic. Validate unique IDs, distinct labels, aliases and target references. |
| 05 | Codex | Implement pure session transitions. One accepted choice advances once, skip advances once, and end reaches summary from any active state. |
| 06 | Codex | Implement hints, reveal and the opt-in suggestion after two helped rounds. Replay scripted events and verify unknown input never increases help. |
| 07 | Antigravity | Render game, paused and summary views. Keyboard focus, large targets, captions and actions work at phone width. |
| 08 | Kiro | Turn F03–F06 into deterministic Node tests. Include duplicate, delayed and uncertain speech in fake-adapter scenarios. List dependencies on core exports. |
| 09 | Codex | Implement one-device IndexedDB schema, atomic saves and deletion. Reopen after writes and verify no orphaned clips. |
| 10 | Antigravity | Build routine, reminder and recording editors with explicit consent, preview and deletion. Unsaved edits survive rerendering while the editor is open. |
| 11 | Codex | Bind record/preview/play/delete to clip slots. Handle denied mic, changed wording and failed writes. A prior recording survives a failed replacement. |
| 12 | Codex | Implement foreground daily invitations, local day deduplication, snooze and active-game deferral. Test with an injected clock across midnight and reload. |
| 13 | Kiro | Prepare regional-language strings, answer aliases and captions. Record reviewer status per modality. Mark unverified copy as draft. |
| 14 | Codex | Connect renderer, local persistence, speech arbitration and cached shell. Complete one full round after disconnecting network. |
| 15 | Kiro | Add local serve command, fixture validation, complete test command and release checklist. Re-run from a clean local launch. |
| 16 | Antigravity | Inspect the integrated app at 360 px and 200% zoom. Correct clipped actions, lost focus and illegible listening states in UI files. |
| 17 | Codex + Kiro | Codex integrates patches and fixes core failures. Kiro reruns all checks and records physical versus simulated evidence, including offline reload and deletion. |
| 18 | Team lead + Codex | Invite a caregiver to set up an activity and assess whether they would repeat it. Document actual feedback or mark pending. Freeze the demo and report failures, supported locales and device limitations. |

**Day one exit:** one round on the real demo device, voice feasibility result, working
touch fallback and previewable caregiver screens (steps 1–10).

**Day two exit:** setup → scheduled invitation → recorded cue → assisted play →
summary → reload → deletion. Cut additional content and second-language live
recognition first if time runs short. Label every untested capability.
