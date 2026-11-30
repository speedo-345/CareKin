import {normalize} from './routine.mjs'

export const familyGame = 'family-photos'

export function validatePerson(person, others) {
  const names = [person.name, person.nickname].filter(Boolean).map(normalize)
  if (!normalize(person.name) || names.some(name => !name)) throw Error('Enter a name that can be spoken.')
  if (others.some(p => p.id !== person.id && [p.name, p.nickname].filter(Boolean).some(n => names.includes(normalize(n)))))
    throw Error('Choose a distinct name or nickname so spoken answers are clear.')
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(person.photo) || person.photo.length > 12000000)
    throw Error('Choose a readable photo first.')
}

export function shuffled(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function familyRound(people, progress = {}) {
  if (people.length < 2) throw Error('Add photos of two people to play.')
  const pool = shuffled(people)
  const target = pool.find(p => p.id !== progress.lastPerson) || pool[0]
  const level = progress.level ?? 0
  const options = shuffled([target, ...pool.filter(p => p !== target).slice(0, level + 1)])
  const hint = 'Their name starts with ' + [...target.name][0] + '.'
  let prompt = 'Who is in this photo?'
  if (level === 0) prompt += ' ' + hint
  if (level < 2) prompt += ' Is it ' + options.map(p => p.name).join(' or ') + '?'
  return {id:familyGame, title:'Who’s This?', locale:'en', rounds:[{
    id:'recognize', prompt, hint, photo:target.photo, targetId:target.id,
    choices:options.map(p => ({id:p.id, label:p.name, aliases:p.nickname ? [p.nickname] : []}))
  }]}
}

export function nextProgress(previous = {}, result, personId) {
  let {level = 0, streak = 0} = previous
  if (result === 'independent') streak = Math.max(0, streak) + 1
  if (result === 'assisted') streak = Math.min(0, streak) - 1
  if (Math.abs(streak) >= 2) {
    level = Math.max(0, Math.min(2, level + Math.sign(streak)))
    streak = 0
  }
  return {level, streak, lastPerson:personId}
}
