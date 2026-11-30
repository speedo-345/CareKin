import { readFileSync, writeFileSync } from "node:fs"
const css = readFileSync("src/ui/styles.css", "utf8")
const insert = css.indexOf(".fp-shell--high-contrast {")
const addition = `/* Hearing accommodation (F11) — captions-first keeps audio panel always visible
   and reduces icon-only audio cues in favour of readable text labels. */
.fp-shell--captions-first .fp-caption-text {
  display: block !important;
}
.fp-shell--captions-first .fp-audio-panel {
  border-left: 4px solid var(--fp-calm-border);
  background: var(--fp-calm-bg);
}
.fp-shell--captions-first .fp-audio-panel .fp-status-badge {
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--fp-calm-text);
}
/* Text-size safety for narrow-width + extra-large at 200% zoom (F11) */
@media (max-width: 400px) {
  .fp-shell--extra-large {
    padding: 10px;
    gap: 10px;
  }
  .fp-shell--extra-large .fp-card {
    padding: 16px 12px;
  }
}
`
const updated = css.slice(0, insert) + addition + css.slice(insert)
writeFileSync("src/ui/styles.css", updated, "utf8")
console.log("styles.css patched, length:", updated.length)
