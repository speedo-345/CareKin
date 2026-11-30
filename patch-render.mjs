import { readFileSync, writeFileSync } from "node:fs"
const path = "src/ui/render.mjs"
const src = readFileSync(path, "utf8")
const oldFn = `function applyVisionClasses(shell, view) {
  const vision = view?.data?.profile?.visionSupport;
  shell.classList.toggle('fp-shell--extra-large', vision === 'extra_large');
  shell.classList.toggle('fp-shell--high-contrast', vision === 'high_contrast');
}`
const newFn = `function applyVisionClasses(shell, view) {
  const vision = view?.data?.profile?.visionSupport;
  const hearing = view?.data?.profile?.hearingSupport;
  shell.classList.toggle('fp-shell--extra-large', vision === 'extra_large');
  shell.classList.toggle('fp-shell--high-contrast', vision === 'high_contrast');
  // Kiro: hearing accommodation — captions-first shows caption panel permanently.
  shell.classList.toggle('fp-shell--captions-first', hearing === 'captions_first');
}`
if (!src.includes(oldFn)) { console.error("MISS: applyVisionClasses not found as expected"); process.exit(1) }
writeFileSync(path, src.replace(oldFn, newFn), "utf8")
console.log("ok: render.mjs hearing class applied")
