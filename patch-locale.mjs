import { readFileSync, writeFileSync } from "node:fs"

// ---- app.mjs patches ----------------------------------------------------
const appPath = "src/app.mjs"
let app = readFileSync(appPath, "utf8")

const sub = (from, to, label) => {
  if (!app.includes(from)) { console.error("MISS: " + label); process.exitCode = 1; return }
  app = app.replace(from, to)
  console.log("ok: " + label)
}

sub(
  "import {familyGame, familyRound} from './core/family.mjs'",
  "import {familyGame, familyRound} from './core/family.mjs'\nimport {loadPacks, selectPack, availableLocales, mergeStrings, commandsFor, speechLocale} from './core/locales.mjs'",
  "import locales adapter")

sub(
  "export async function start(root, {clock = () => new Date(), draw = render, pack, repository, audioFactory = createAudio} = {}) {\n  pack ??= await fetch(new URL('../content/en.json', import.meta.url)).then(r => {\n    if (!r.ok) throw Error('The activity could not load.')\n    return r.json()\n  })\n  const db = repository || await openDevice([...pack.routines, taskTemplate])",
  "export async function start(root, {clock = () => new Date(), draw = render, packs, repository, audioFactory = createAudio} = {}) {\n  packs ??= await loadPacks()\n  const english = packs.en\n  const db = repository || await openDevice([...english.routines, taskTemplate])",
  "load both packs")

sub(
  "  const snapshot = await db.snapshot()\n  const model = {screen: 'home', snapshot,",
  "  const snapshot = await db.snapshot()\n  // Kiro: persisted caregiver locale, gated by the pack's text review.\n  const chosen = snapshot.settings.profile?.locale || 'en'\n  const locale = packs[chosen]?.reviewed?.text === true || chosen === 'en' ? chosen : 'en'\n  const pack = selectPack(packs, locale)\n  const model = {screen: 'home', snapshot, locale, packs, pack,\n    strings: mergeStrings(pack.strings, english.strings), commands: commandsFor(pack, english),\n    localeOptions: availableLocales(packs),",
  "model locale wiring")

sub(
  "audio.speak(view.caption || view.prompt, view.locale, clip?.blob)",
  "audio.speak(view.caption || view.prompt, speechLocale(view.locale), clip?.blob)",
  "say uses speech locale")

sub(
  "audio.listen(view, pack.commands, model.snapshot.settings.cloudConsent, result => {",
  "audio.listen(view, model.commands, model.snapshot.settings.cloudConsent, result => {",
  "listen uses merged commands")

sub(
  "model.notice = pack.strings.clarify || 'Try again or touch a picture.'",
  "model.notice = model.strings.clarify || model.strings.round?.clarifyPrompt || 'Try again or touch a picture.'",
  "clarify notice fallback")

sub(
  "        case 'SAVE_PROFILE':\n          await db.saveProfile(p.profile)\n          await changed()\n          model.notice = 'Care preferences saved.'\n          break",
  "        case 'SAVE_PROFILE':\n          await db.saveProfile(p.profile)\n          await changed()\n          // Kiro: apply the newly persisted locale, still gated by review.\n          const nextLocale = model.snapshot.settings.profile?.locale || 'en'\n          if (nextLocale !== model.locale) {\n            model.locale = model.packs[nextLocale]?.reviewed?.text === true || nextLocale === 'en' ? nextLocale : 'en'\n            model.pack = selectPack(model.packs, model.locale)\n            model.strings = mergeStrings(model.pack.strings, model.packs.en.strings)\n            model.commands = commandsFor(model.pack, model.packs.en)\n            model.routine = model.snapshot.routines.find(r => r.locale === model.locale) || model.routine\n          }\n          model.notice = 'Care preferences saved.'\n          break",
  "persisted locale on save")

writeFileSync(appPath, app, "utf8")
console.log("app.mjs patched")

// ---- view.mjs patches ---------------------------------------------------
const viewPath = "src/core/view.mjs"
let view = readFileSync(viewPath, "utf8")
const subv = (from, to, label) => {
  if (!view.includes(from)) { console.error("MISS view: " + label); process.exitCode = 1; return }
  view = view.replace(from, to)
  console.log("ok view: " + label)
}

subv(
  "  const view = {screen, locale: routine.locale, title: routine.title, prompt: '', choices: [], hint: '',",
  "  const locale = snapshot.settings.profile?.locale || routine.locale\n  const view = {screen, locale, title: routine.title, prompt: '', choices: [], hint: '',",
  "view locale from settings")

subv(
  "      summary: model.summary || [...summaries].sort((a,b) => b.endedAt - a.endedAt)[0]}}",
  "      summary: model.summary || [...summaries].sort((a,b) => b.endedAt - a.endedAt)[0],\n      strings: model.strings, locales: model.localeOptions}}",
  "inject strings and locales")

writeFileSync(viewPath, view, "utf8")
console.log("view.mjs patched")
