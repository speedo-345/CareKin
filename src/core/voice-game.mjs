import {normalize} from './routine.mjs'
import {shuffled} from './family.mjs'

export const voiceGame = 'family-voices'
export function speakers(clips) {
  const groups = new Map()
  for (const clip of clips) {
    const key = normalize(clip.speakerLabel)
    if (!key || !clip.consent || !clip.previewed || !clip.blob?.size) continue
    if (!groups.has(key)) groups.set(key, {key, name:clip.speakerLabel, clips:[]})
    groups.get(key).clips.push(clip)
  }
  return [...groups.values()]
}
export function voiceRound(clips, progress = {}) {
  const pool = shuffled(speakers(clips))
  if (pool.length < 2) throw Error('Save recordings from two different speakers in Caregiver setup.')
  const level = progress.level ?? 0
  const target = pool.find(p => p.key !== progress.lastPerson) || pool[0]
  const clip = shuffled(target.clips)[0]
  const options = shuffled([target, ...pool.filter(p => p !== target).slice(0, level + 1)])
  const choices = options.map((p,i) => ({id:'speaker-' + i, label:p.name, aliases:[]}))
  const hint = 'Their name starts with ' + [...target.name][0] + '.'
  const prompt = 'Whose voice is this?' + (level === 0 ? ' ' + hint : '')
  return {id:voiceGame, title:'Whose Voice?', locale:clip.locale, rounds:[{
    id:'listen', prompt, hint, choices, clipId:clip.id, transcript:clip.caption, speakerKey:target.key,
    speakerLabel:clip.speakerLabel, targetId:choices[options.indexOf(target)].id
  }]}
}
