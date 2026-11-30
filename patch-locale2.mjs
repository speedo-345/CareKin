import { readFileSync, writeFileSync } from "node:fs"
const path = "src/core/locales.mjs"
let src = readFileSync(path, "utf8")
const before = src
src = src.replace(
`export function availableLocales(packs) {
  return Object.values(packs)
    .filter(pack => pack && pack.locale)
    .map(pack => ({
      locale: pack.locale,
      label: LABELS[pack.locale] || pack.locale,
      reviewedText: pack.reviewed?.text === true,
      recordedVoice: pack.reviewed?.recordedVoice === true,
      liveRecognition: pack.reviewed?.liveRecognition === true,
      selectable: pack.locale === ENGLISH || pack.reviewed?.text === true
    }))
}`,
`export function availableLocales(packs) {
  return Object.values(packs)
    .filter(pack => pack && pack.locale)
    .map(pack => {
      const reviewedText = pack.reviewed?.text === true
      return {
        locale: pack.locale,
        label: LABELS[pack.locale] || pack.locale,
        // 'reviewed' is the filter key the caregiver locale selector uses (F10).
        reviewed: reviewedText,
        reviewedText,
        recordedVoice: pack.reviewed?.recordedVoice === true,
        liveRecognition: pack.reviewed?.liveRecognition === true,
        selectable: pack.locale === ENGLISH || reviewedText
      }
    })
}`)
if (src === before) { console.error("MISS: availableLocales block unchanged"); process.exit(1) }
writeFileSync(path, src, "utf8")
console.log("ok: availableLocales emits reviewed filter key")
