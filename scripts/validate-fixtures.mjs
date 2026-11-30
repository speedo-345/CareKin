import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { normalize } from "../src/core/routine.mjs"

const __dir = fileURLToPath(new URL(".", import.meta.url))
const root = join(__dir, "..")

let pass = 0, fail = 0
const ok = msg => { console.log("  ok: " + msg); pass++ }
const nok = msg => { console.error("  FAIL: " + msg); fail++ }
const check = (cond, passMsg, failMsg) => cond ? ok(passMsg) : nok(failMsg)

// --- Whose Voice? ---------------------------------------------------------
console.log("\ncontent/fixtures/whose-voice.json")
const wv = JSON.parse(readFileSync(join(root, "content/fixtures/whose-voice.json"), "utf8"))
check(Array.isArray(wv.speakers) && wv.speakers.length >= 2,
  "at least 2 speakers", "needs 2+ speakers for voiceRound")
const speakerNames = new Set()
for (const sp of wv.speakers) {
  check(typeof sp.speakerLabel === "string" && sp.speakerLabel.trim().length > 0,
    `speaker ${sp.id}: speakerLabel present`, `speaker ${sp.id}: speakerLabel missing`)
  check(Array.isArray(sp.aliases) && sp.aliases.length >= 1,
    `speaker ${sp.id}: at least one alias`, `speaker ${sp.id}: no aliases`)
  check(Array.isArray(sp.scripts) && sp.scripts.length >= 2,
    `speaker ${sp.id}: at least 2 scripts`, `speaker ${sp.id}: needs 2+ scripts`)
  if (sp.scripts) {
    for (const script of sp.scripts) {
      const words = script.trim().split(/\s+/).length
      check(words >= 4 && words <= 20,
        `speaker ${sp.id}: script "${script.slice(0,30)}…" length ok (${words} words)`,
        `speaker ${sp.id}: script out of 4-20 word range (${words} words): "${script.slice(0,40)}"`)
    }
  }
  const norm = normalize(sp.speakerLabel)
  check(!speakerNames.has(norm),
    `speaker ${sp.id}: distinct normalized name "${norm}"`,
    `speaker ${sp.id}: duplicate normalized name "${norm}"`)
  speakerNames.add(norm)
}

// --- What Comes Next? -----------------------------------------------------
console.log("\ncontent/fixtures/what-comes-next.json")
const wcn = JSON.parse(readFileSync(join(root, "content/fixtures/what-comes-next.json"), "utf8"))
check(Array.isArray(wcn.sequences) && wcn.sequences.length >= 1,
  "at least 1 sequence", "needs 1+ sequences")

const { validateRoutine } = await import(join(root, "src/core/routine.mjs"))
const allChoiceIds = new Set()
for (const seq of wcn.sequences) {
  try {
    validateRoutine(seq)
    ok(`sequence ${seq.id}: validateRoutine passes`)
  } catch (e) {
    nok(`sequence ${seq.id}: validateRoutine throws: ${e.message}`)
  }
  for (const round of seq.rounds || []) {
    for (const choice of round.choices || []) {
      check(!allChoiceIds.has(choice.id),
        `choice ${choice.id}: globally unique`,
        `choice ${choice.id}: duplicate ID`)
      allChoiceIds.add(choice.id)
      if (choice.image) {
        const img = choice.image
        check(img.startsWith("assets/images/"),
          `choice ${choice.id}: image path valid (${img})`,
          `choice ${choice.id}: image must start with assets/images/, got "${img}"`)
      }
    }
  }
}

console.log("\n" + pass + " passed, " + fail + " failed")
process.exit(fail > 0 ? 1 : 0)
