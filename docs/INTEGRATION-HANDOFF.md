# Foreground assistant integration

The v0 dashboard and caregiver workflows use the same entry point as the voice assistant. Run `npm run dev` and open the local URL printed by the server. Enable voice assistant and say “Hey App, play this activity”. After playback, say “pause”, then “Stop”. A custom wake phrase is stored on this browser. Start dictation captures a page-local transcript. The caregiver text-field dictation capsule continues to insert text into the selected field. Recognition observes the existing cloud-consent preference.

An outstanding daily routine invitation can be restored on same-tab reload without a second audible notification. Caregiver-assigned task reminders continue to use their own ledger.

Verification included 176 Node tests, 205 content checks, and the local Chrome walkthrough with synthetic speech. Repeat the browser run with `node contracts/browser-check.mjs http://127.0.0.1:8011 --assistant` against a local server on that port. Physical microphone quality, actual wake accuracy, and audible responses remain device checks. Recognition stops when the tab is hidden.
