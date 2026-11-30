import {validateRoutine, slotsFor} from '../core/routine.mjs'
import {dueInvitation, snoozeInvitation, validSchedule} from '../core/reminders.mjs'
import {sameSlot} from './clips.mjs'
import {validatePerson, nextProgress, familyGame} from '../core/family.mjs'
import {taskGame, normalizeAssignedTasks, dueTaskReminder} from '../core/activity-task.mjs'
import {normalizeSosPhone} from '../core/sos.mjs'
import {voiceGame} from '../core/voice-game.mjs'
import {sequenceGame} from '../core/sequence-game.mjs'

const stores = ['routines', 'clips', 'settings', 'summaries', 'people', 'notes']
const request = operation => new Promise((resolve, reject) => {
  operation.onsuccess = () => resolve(operation.result)
  operation.onerror = () => reject(operation.error)
})
function defaults(routineId) {
  return {id: 'device', schedule: {enabled: false, localTime: '17:00', routineId},
    ledger: null, scheduleVersion: 0, voiceEnabled: false, cloudConsent: false, epoch: crypto.randomUUID()}
}
export async function openDevice(seeds, {factory = indexedDB, name = 'familiar-play'} = {}) {
  seeds.forEach(validateRoutine)
  const opening = factory.open(name, 3)
  opening.onupgradeneeded = () => {
    for (const store of stores) if (!opening.result.objectStoreNames.contains(store)) opening.result.createObjectStore(store, {keyPath: 'id'})
  }
  const db = await request(opening)
  db.onversionchange = () => db.close()
  async function transaction(names, mode, perform) {
    const tx = db.transaction(names, mode)
    const finished = new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error || Error('Local changes could not be saved.'))
    })
    // Attach immediately, including when the failed request also rejects perform().
    finished.catch(() => {})
    try {
      const result = await perform(Object.fromEntries(names.map(key => [key, tx.objectStore(key)])))
      await finished
      return result
    } catch (error) {
      try { tx.abort() } catch {}
      await finished.catch(() => {})
      throw error
    }
  }
  const write = (names, fn) => transaction(names, 'readwrite', fn)
  const device = settings => request(settings.get('device'))
  const seed = ({settings, routines}) => {
    for (const routine of seeds) routines.put(routine)
    settings.put(defaults(seeds[0].id))
  }
  await write(['settings', 'routines'], async tables => {
    const config = await device(tables.settings)
    if (!config) {
      seed(tables)
      return
    }
    const savedIds = new Set(await request(tables.routines.getAllKeys()))
    for (const routine of seeds) {
      if (!savedIds.has(routine.id)) tables.routines.add(routine)
    }
  })
  return {
    close: () => db.close(),
    snapshot: () => transaction(stores, 'readonly', async tables => {
      const [settings, routines, clips, summaries, people, notes] = await Promise.all([device(tables.settings),
        ...['routines', 'clips', 'summaries', 'people', 'notes'].map(key => request(tables[key].getAll()))])
      return {settings, routines, clips, summaries, people, notes}
    }),
    savePerson: (p, epoch) => write(['people','settings'], async ({people,settings}) => {
      if ((await device(settings)).epoch !== epoch) throw Error('Reopen setup to add a photo.')
      const person = {id:p.id || crypto.randomUUID(), name:p.name.trim(), nickname:p.nickname?.trim() || '', relation:p.relation?.trim() || '', photo:p.photo}
      if (!/^[a-zA-Z0-9_-]+$/.test(person.id)) throw Error('Reopen the photo editor.')
      validatePerson(person, await request(people.getAll()))
      people.put(person)
    }),
    removePerson: id => write(['people'], ({people}) => people.delete(id)),
    setFamilyVoice: (voice, epoch, operation = "save", selectedId = null) => write(['settings'], async ({settings}) => {
      const config = await device(settings)
      if (config.epoch !== epoch) throw Error('Device data changed. Reopen voice setup.')
      const voices = config.familyVoices || (config.familyVoice ? [{...config.familyVoice,id:config.familyVoice.id || 'original'}] : [])
      let familyVoices = voices
      let familyVoice
      if (operation === 'save') {
        familyVoice = {...voice,id:crypto.randomUUID()}
        familyVoices = [...voices,familyVoice]
      } else if (operation === 'delete') {
        familyVoices = voices.filter(item => item.id !== selectedId)
        familyVoice = familyVoices.find(item => item.id === config.familyVoice?.id) || familyVoices[0] || null
      } else {
        familyVoice = voices.find(item => item.id === selectedId) || null
      }
      settings.put({...config, familyVoices, familyVoice, voiceEnabled:!!familyVoice})
    }),
    saveProfile: profile => write(['settings'], async ({settings}) => {
      if (!profile.preferredName?.trim()) throw Error('Enter a preferred name.')
      if (profile.sosContactPhone?.trim() && !normalizeSosPhone(profile.sosContactPhone).valid) {
        throw Error('Enter a valid SOS phone number (7 to 15 digits, e.g. +91 98000 11223).')
      }
      const config = await device(settings)
      const level = ['easy_familiar','standard','multi_step'].indexOf(profile.startingLevel)
      if (level < 0) throw Error('Select a starting level.')
      if (config.profile?.startingLevel !== profile.startingLevel) {
        config.familyProgress = {level, streak:0}
        config.taskProgress = {level, streak:0}
        config.voiceProgress = {level, streak:0}
        config.sequenceProgress = {level, streak:0}
      }
      settings.put({...config, profile})
    }),
    saveTasks: tasks => write(['settings'], async ({settings}) => {
      const clean = normalizeAssignedTasks(tasks)
      const config = await device(settings)
      const nextLedger = {}
      for (const t of clean) {
        if (config.taskLedger?.[t.id]) nextLedger[t.id] = config.taskLedger[t.id]
      }
      settings.put({...config, assignedTasks: clean, taskLedger: nextLedger, scheduleVersion: config.scheduleVersion + 1})
    }),
    saveRoutine: routine => write(['routines', 'clips'], async ({routines, clips}) => {
      validateRoutine(routine)
      if (!seeds.some(seed => seed.locale === routine.locale)) throw Error('Choose an installed language.')
      const slots = slotsFor(routine)
      for (const clip of await request(clips.getAll())) {
        if (clip.routineId === routine.id && !slots.some(slot => sameSlot(slot, clip))) clips.delete(clip.id)
      }
      routines.put(routine)
    }),
    saveClip: clip => write(['clips', 'routines', 'settings'], async ({clips, routines, settings}) => {
      const config = await device(settings)
      const routine = await request(routines.get(clip.routineId))
      const voiceSample = clip.routineId === voiceGame && clip.id.startsWith('voice/')
      const taskVoice = clip.routineId === taskGame && clip.id.startsWith('task/')
      if (config.epoch !== clip.epoch || (!voiceSample && !taskVoice && (!routine || !slotsFor(routine).some(slot => sameSlot(slot, clip))))) throw Error('The words changed. Please record the current caption.')
      if (!clip.consent || !clip.previewed || !clip.speakerLabel?.trim() || !(clip.blob instanceof Blob) || !clip.blob.size) throw Error('Record with permission and preview the clip before approving it.')
      clips.put({...clip, profileId: clip.speakerLabel.trim()})
    }),
    deleteClip: id => write(['clips'], ({clips}) => clips.delete(id)),
    deleteProfile: id => write(['clips'], async ({clips}) => {
      for (const clip of await request(clips.getAll())) if (clip.profileId === id) clips.delete(clip.id)
    }),
    setPreference: (key, enabled) => write(['settings'], async ({settings}) => {
      if (!['voiceEnabled', 'cloudConsent'].includes(key) || typeof enabled !== 'boolean') throw Error('Check the preference.')
      settings.put({...await device(settings), [key]: enabled})
    }),
    saveSchedule: schedule => write(['settings', 'routines'], async ({settings, routines}) => {
      if (!validSchedule(schedule) || !await request(routines.get(schedule.routineId))) throw Error('Choose an activity and a valid local time.')
      const config = await device(settings)
      const ledger = config.ledger?.status === 'snoozed' ? {...config.ledger, status:'dismissed'} : config.ledger
      settings.put({...config, schedule, scheduleVersion: config.scheduleVersion + 1, ledger})
    }),
    claim: (now, env) => write(['settings'], async ({settings}) => {
      const config = await device(settings)
      const offer = dueInvitation(config.schedule, config.ledger, now, env)
      if (!offer) return null
      const ledger = {...offer.ledger, claimId:crypto.randomUUID()}
      settings.put({...config, ledger})
      return {...offer, ledger, previous:config.ledger, routineId: config.schedule.routineId, version: config.scheduleVersion, epoch: config.epoch}
    }),
    release: offer => write(['settings'], async ({settings}) => {
      const config = await device(settings)
      if (config.ledger?.claimId === offer.ledger.claimId && config.ledger.status === 'offered')
        settings.put({...config, ledger:offer.previous})
    }),
    respond: (offer, later, now) => write(['settings'], async ({settings}) => {
      const config = await device(settings)
      if (config.epoch !== offer.epoch || config.scheduleVersion !== offer.version || config.ledger?.claimId !== offer.ledger.claimId || config.ledger.status !== 'offered') return
      settings.put({...config, ledger: later ? snoozeInvitation(config.ledger.day, now) : {...config.ledger, status: 'dismissed'}})
    }),
    claimTaskReminder: (now, env) => write(['settings'], async ({settings}) => {
      const config = await device(settings)
      const offer = dueTaskReminder(config.assignedTasks, config.taskLedger, now, env)
      if (!offer) return null
      const ledgerEntry = {...offer.ledgerEntry, claimId: crypto.randomUUID()}
      const previousEntry = config.taskLedger?.[offer.task.id] || null
      settings.put({...config, taskLedger: {...(config.taskLedger || {}), [offer.task.id]: ledgerEntry}})
      return {
        kind: 'task-reminder',
        task: offer.task,
        taskId: offer.task.id,
        routineId: taskGame,
        ledgerEntry,
        previousEntry,
        version: config.scheduleVersion,
        epoch: config.epoch,
        audible: offer.audible
      }
    }),
    releaseTaskReminder: offer => write(['settings'], async ({settings}) => {
      const config = await device(settings)
      const current = config.taskLedger?.[offer.taskId]
      if (current?.claimId === offer.ledgerEntry.claimId && current.status === 'offered') {
        const nextLedger = {...(config.taskLedger || {})}
        if (offer.previousEntry) nextLedger[offer.taskId] = offer.previousEntry
        else delete nextLedger[offer.taskId]
        settings.put({...config, taskLedger: nextLedger})
      }
    }),
    respondTaskReminder: (offer, later, now) => write(['settings'], async ({settings}) => {
      const config = await device(settings)
      const current = config.taskLedger?.[offer.taskId]
      if (config.epoch !== offer.epoch || config.scheduleVersion !== offer.version || current?.claimId !== offer.ledgerEntry.claimId || current.status !== 'offered') return
      const nextEntry = later ? snoozeInvitation(current.day, now) : {...current, status: 'dismissed'}
      settings.put({...config, taskLedger: {...(config.taskLedger || {}), [offer.taskId]: nextEntry}})
    }),
    saveSummary: (summary, epoch) => write(['summaries','settings'], async ({summaries,settings}) => {
      const config = await device(settings)
      if (config.epoch !== epoch || await request(summaries.get(summary.id))) return
      const key = { [familyGame]:'familyProgress', [taskGame]:'taskProgress', [voiceGame]:'voiceProgress', [sequenceGame]:'sequenceProgress' }[summary.gameId]
      if (key) {
        config[key] = nextProgress(config[key], summary.result, summary.stepId || summary.personId)
        summary.nextLevel = config[key].level
        settings.put(config)
      }
      summaries.put(summary)
    }),
    saveNote: (note, epoch) => write(['notes', 'settings'], async ({notes, settings}) => {
      const config = await device(settings)
      if (epoch !== undefined && config.epoch !== epoch) throw Error('Reopen setup to save a follow-up note.')
      if (!note?.clinicianAuthored || !note?.authorName?.trim()) throw Error('Enter the clinician name for a hospital follow-up note.')
      if (!note?.text?.trim()) throw Error('Enter the follow-up note text.')
      notes.put({
        id: note.id || crypto.randomUUID(),
        date: String(note.date || '').trim(),
        category: String(note.category || 'Hospital follow-up').trim(),
        authorName: note.authorName.trim(),
        authorRole: 'clinician',
        clinicianAuthored: true,
        text: note.text.trim(),
        createdAt: note.createdAt || Date.now()
      })
    }),
    clear: () => write(stores, tables => {
      for (const key of stores) tables[key].clear()
      seed(tables)
    })
  }
}
