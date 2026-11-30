import {shuffled} from './family.mjs'

export const sequenceGame = 'zz-next-step'
const choice = (id, label, object, aliases = []) => ({
  id,
  label,
  aliases,
  image: 'assets/images/' + object + '.svg'
})

export const sequenceTemplate = {
  id: sequenceGame,
  title: 'What Comes Next?',
  locale: 'en',
  invitation: 'Shall we put the steps of an everyday activity in order?',
  rounds: [
    {
      id: 'paint',
      prompt: 'You set a blank canvas on the easel and squeeze paint onto the palette. What comes next?',
      hint: 'The brush needs paint before you can make a mark.',
      targetId: 'dip',
      choices: [
        choice('dip', 'Dip the brush in paint', 'paintbrush', ['dip the brush', 'paintbrush', 'brush']),
        choice('hang', 'Hang the finished painting', 'easel', ['hang painting', 'easel', 'hang it'])
      ]
    },
    {
      id: 'tea',
      prompt: 'The tea has brewed in the pot and your cup is ready on the table. What comes next?',
      hint: 'Bring the brewed tea from the pot into your cup first.',
      targetId: 'pour-tea',
      choices: [
        choice('pour-tea', 'Pour tea into the cup', 'glass', ['pour tea', 'pour into cup', 'pour it']),
        choice('wash-pot', 'Put away the teapot', 'plate', ['put away teapot', 'wash pot', 'put away'])
      ]
    },
    {
      id: 'drink',
      prompt: 'You want a cool drink of water. You set an empty glass on a coaster. What comes next?',
      hint: 'Fill the empty glass before taking a sip.',
      targetId: 'pour',
      choices: [
        choice('pour', 'Pour the water', 'glass', ['pour water', 'fill the glass', 'pour']),
        choice('sip', 'Take a sip', 'coaster', ['sip', 'drink it', 'coaster'])
      ]
    }
  ]
}

export function sequenceRound(routine, progress = {}) {
  const pool = shuffled(routine.rounds)
  const step = pool.find(r => r.id !== progress.lastPerson) || pool[0]
  const choices = shuffled(step.choices)
  const level = progress.level ?? 0
  const prompt = [
    step.prompt,
    level === 0 ? step.hint : '',
    level < 2 ? choices.map(c => c.label).join(' or ') + '?' : ''
  ].filter(Boolean).join(' ')
  return {...routine, startWithHints: false, rounds: [{...step, choices, prompt}]}
}
