export const normalize = text => String(text ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
const hasText = value => typeof value === 'string' && !!value.trim()
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]+$/.test(value)

export function validateRoutine(routine) {
  if (!routine || !validId(routine.id) || !hasText(routine.title) || !hasText(routine.locale)) throw Error('Enter a routine ID, title and language.')
  if (routine.invitation !== undefined && !hasText(routine.invitation)) throw Error('Enter the invitation words.')
  if (!Array.isArray(routine.rounds) || routine.rounds.length < 1 || routine.rounds.length > 3) throw Error('Choose one to three rounds.')
  const rounds = new Set()
  for (const [index, round] of routine.rounds.entries()) {
    const fail = field => { throw Error('Round ' + (index + 1) + ' · ' + field) }
    if (!validId(round.id) || rounds.has(round.id)) fail('Each round needs its own ID.')
    rounds.add(round.id)
    if (!hasText(round.prompt) || !hasText(round.hint)) fail('Enter a question and a hint.')
    const maxChoices = ['family-photos','family-voices'].includes(routine.id) ? 4 : 2
    if (!Array.isArray(round.choices) || round.choices.length < 2 || round.choices.length > maxChoices) fail('Check the number of choices.')
    const phrases = new Set()
    const ids = new Set()
    for (const choice of round.choices) {
      if (!validId(choice.id) || ids.has(choice.id)) fail('Each choice needs its own ID.')
      ids.add(choice.id)
      if (!hasText(choice.label) || !Array.isArray(choice.aliases)) fail('Check the choice label and accepted phrases.')
      if (choice.image && !/^assets\/images\/[a-zA-Z0-9_-]+\.(svg|png|jpe?g|webp)$/i.test(choice.image)) fail('Use a local picture from assets/images.')
      const words = [choice.label, ...choice.aliases]
      if (words.some(word => !hasText(word) || !normalize(word))) fail('Enter a word for every accepted phrase.')
      for (const phrase of new Set(words.map(normalize))) {
        if (phrases.has(phrase)) fail('Use distinct labels and accepted phrases for each choice.')
        phrases.add(phrase)
      }
    }
    if (!ids.has(round.targetId)) fail('Select an answer from the two choices.')
  }
  return routine
}

export function slotsFor(routine) {
  const slot = (suffix, caption) => ({id: routine.id + '/' + suffix, routineId: routine.id, caption, locale: routine.locale})
  return [slot('invitation', routine.invitation || 'Shall we play ' + routine.title + '?'),
    ...routine.rounds.map(round => slot(round.id + '/hint', round.hint)),
    slot('praise', "That's right! You're doing great. Let's keep going.")]
}
