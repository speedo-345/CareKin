import {validateRoutine} from './routine.mjs'

export function createSession(routine, options = {}) {
  validateRoutine(routine)
  const autoHints = options.startWithHints ?? options.startWithHint ?? routine.startWithHints ?? false
  return {routine, roundIndex: 0, phase: 'round', assist: autoHints ? 'hint' : 'none',
    hintsRequested: 0, attemptedRounds: 0, tried: false, misses: 0, consecutiveHelpedRounds: 0,
    autoHints, offerHints: false, asked: false, outcome: null}
}

function advance(state) {
  const roundIndex = state.roundIndex + 1
  const consecutiveHelpedRounds = state.assist === 'none' ? 0 : state.consecutiveHelpedRounds + 1
  if (roundIndex === state.routine.rounds.length) return {...state, consecutiveHelpedRounds, phase: 'summary', outcome: 'finished'}
  const offerHints = consecutiveHelpedRounds >= 2 && !state.autoHints && !state.asked
  return {...state, roundIndex, phase: 'round', consecutiveHelpedRounds, tried: false, misses: 0, offerHints,
    asked: state.asked || offerHints, assist: state.autoHints ? 'hint' : 'none'}
}

export function transition(state, event) {
  if (state.phase === 'summary') return state
  if (event.type === 'END') return {...state, phase: 'summary', outcome: 'stopped'}
  if (state.phase === 'paused') return event.type === 'RESUME' ? {...state, phase: 'round'} : state
  if (state.phase === 'feedback') {
    if (event.type === 'FEEDBACK_COMPLETE' || event.type === 'SKIP') return advance(state)
    return state
  }
  if (event.type === 'PAUSE') return {...state, phase: 'paused'}
  if (event.type === 'SKIP') return advance(state)
  if (state.offerHints) {
    if (event.type === 'DECLINE_HINTS') return {...state, offerHints: false}
    if (event.type === 'ACCEPT_HINTS') return {...state, offerHints: false, assist: 'hint', autoHints: true}
    return state
  }
  if (state.assist === 'shown') return event.type === 'CONTINUE' ? advance(state) : state
  if (event.type === 'HINT') return {...state, assist: 'hint', hintsRequested: state.hintsRequested + 1}
  if (event.type === 'SHOW') return {...state, assist: 'shown'}
  if (event.type !== 'CHOOSE') return state
  const round = state.routine.rounds[state.roundIndex]
  const id = event.payload?.choiceId ?? event.choiceId
  if (!round.choices.some(choice => choice.id === id)) return state
  const attempted = {...state, tried: true, attemptedRounds: state.attemptedRounds + Number(!state.tried)}
  if (id === round.targetId) return {...attempted, phase: 'feedback'}
  return {...attempted, misses: state.misses + 1, assist: state.misses ? 'shown' : 'hint'}
}
