/**
 * Localization adapter (Kiro-owned).
 *
 * Loads every installed locale pack, gates unreviewed packs out of the
 * caregiver selector, merges strings with English fallback, and maps a
 * locale to BCP-47 tags for speech synthesis and recognition.
 */

const ENGLISH = 'en'

const LABELS = { en: 'English', as: 'Assamese' }

/** BCP-47 tags used for speech synthesis and recognition. */
export function speechLocale(locale) {
  const base = String(locale || ENGLISH).split('-')[0]
  return base === 'as' ? 'as-IN' : base === 'en' ? 'en-IN' : `${base}-IN`
}

/** Loads every pack under content/. A missing file degrades to null. */
export async function loadPacks(fetcher = fetch, base = 'content') {
  const names = [ENGLISH, 'as']
  const packs = {}
  for (const name of names) {
    try {
      const response = await fetcher(new URL(`${base}/${name}.json`, import.meta.url))
      if (response.ok) packs[name] = await response.json()
    } catch { /* offline or missing pack — English fallback covers it */ }
  }
  if (!packs[ENGLISH]) throw Error('The English activity could not load.')
  return packs
}

/**
 * Selectable locale list for the caregiver. A pack appears only when its
 * text review is complete; review status per modality travels with it.
 */
export function availableLocales(packs) {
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
}

/** The pack for the selected locale, falling back to English. */
export function selectPack(packs, locale) {
  const base = String(locale || ENGLISH).split('-')[0]
  const pack = packs[base]
  if (base !== ENGLISH && (!pack || pack.reviewed?.text !== true)) return packs[ENGLISH]
  return pack || packs[ENGLISH]
}

function isPlain(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Deep merge: locale strings override English; missing keys fall back. */
export function mergeStrings(localeStrings, englishStrings) {
  if (!isPlain(localeStrings) || !isPlain(englishStrings)) return englishStrings || {}
  const merged = { ...englishStrings }
  for (const [key, value] of Object.entries(localeStrings)) {
    if (isPlain(value) && isPlain(merged[key])) merged[key] = mergeStrings(value, merged[key])
    else if (value !== undefined && value !== null && value !== '') merged[key] = value
  }
  return merged
}

/** Command aliases per action with English fallback per action key. */
export function commandsFor(pack, englishPack) {
  const merged = {}
  const actions = new Set([...Object.keys(englishPack?.commands || {}), ...Object.keys(pack?.commands || {})])
  for (const action of actions) {
    const local = pack?.commands?.[action]
    const fallback = englishPack?.commands?.[action] || []
    merged[action] = Array.isArray(local) && local.length ? local : fallback
  }
  return merged
}

/** Missing-string report between a pack and the English reference. */
export function missingStrings(pack, englishPack) {
  const gaps = []
  const walk = (localeValue, englishValue, path) => {
    for (const key of Object.keys(englishValue || {})) {
      const at = path ? `${path}.${key}` : key
      if (!(key in (localeValue || {}))) { gaps.push(at); continue }
      if (isPlain(englishValue[key])) walk(localeValue[key], englishValue[key], at)
    }
  }
  walk(pack?.strings, englishPack?.strings, '')
  return gaps
}
