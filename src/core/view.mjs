import {slotsFor} from './routine.mjs'
import {approvedClip} from '../data/clips.mjs'
import {taskGame} from './activity-task.mjs'
import {buildSosTargets} from './sos.mjs'
import {speakers, voiceGame} from './voice-game.mjs'
import {sequenceGame} from './sequence-game.mjs'

function buildDoctorReportData(summaries = [], notes = []) {
  const ordered = [...summaries].sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0))
  const byDate = new Map()
  const counts = {independent: 0, assisted: 0, skipped: 0, stopped: 0, selfReported: 0}

  const activities = ordered.map(s => {
    const date = s.localDate || 'Unknown'
    if (!byDate.has(date)) byDate.set(date, {date, independent: 0, assisted: 0, skipped: 0, stopped: 0})
    const bucket = byDate.get(date)
    const steps = Array.isArray(s.steps) ? s.steps : []
    const isStopped = s.outcome === 'stopped' || s.result === 'stopped' || steps.includes('stopped')
    const isSkipped = !isStopped && (s.result === 'skipped' || steps.includes('skipped') || (s.outcome === 'finished' && Number(s.attemptedRounds || 0) === 0 && !s.selfReported))
    const isAssisted = !isStopped && !isSkipped && (s.result === 'assisted' || steps.includes('assisted') || Number(s.hintsRequested || 0) > 0)

    if (isStopped) { counts.stopped += 1; bucket.stopped += 1 }
    else if (isSkipped) { counts.skipped += 1; bucket.skipped += 1 }
    else if (isAssisted) { counts.assisted += 1; bucket.assisted += 1 }
    else { counts.independent += 1; bucket.independent += 1 }

    if (s.selfReported) counts.selfReported += 1

    return {
      id: s.id,
      localDate: date,
      routineTitle: s.routineTitle || 'Activity',
      gameId: s.gameId || null,
      attemptedRounds: Number(s.attemptedRounds || 0),
      hintsRequested: Number(s.hintsRequested || 0),
      outcome: s.outcome || 'finished',
      result: s.result || (isStopped ? 'stopped' : isSkipped ? 'skipped' : isAssisted ? 'assisted' : 'independent'),
      selfReported: Boolean(s.selfReported),
      steps
    }
  })

  const observations = [...notes]
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map(n => ({
      id: n.id,
      date: n.date || '',
      category: n.category || 'Hospital follow-up',
      authorName: n.authorName || '',
      clinicianAuthored: Boolean(n.clinicianAuthored),
      text: n.text || ''
    }))

  const trend = [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  return {
    isPreview: false,
    caregiverAuthorized: true,
    hasSavedData: activities.length > 0 || observations.length > 0,
    trend,
    counts,
    activities,
    observations
  }
}

export function makeView(model) {
  const {screen, snapshot, session, draft, audioState} = model
  const routine = session?.routine || model.routine
  const {settings, clips, routines, summaries, notes = []} = snapshot
  const slots = slotsFor(routine).map(slot => {
    const clip = approvedClip(slot, clips)
    return {...slot, speakerLabel: clip?.speakerLabel, profileId: clip?.profileId,
      staged: draft?.id === slot.id, previewed: draft?.id === slot.id && draft.previewed}
  })
  const round = session?.routine.rounds[session.roundIndex]
  const locale = model.locale || snapshot.settings.profile?.locale || routine.locale
  const view = {screen, locale, title: routine.title, prompt: '', choices: [], hint: '',
    highlightedChoiceId: null, speakerLabel: '', caption: '', audioState, actions: [],
    data: {routine, routines, slots, schedule: settings.schedule, voicePreference: settings.voiceEnabled,
      summaries: [...summaries].sort((a,b) => b.endedAt - a.endedAt), recentSummaries: [...summaries].sort((a,b) => b.endedAt - a.endedAt).slice(0, 3), activeRecordingSlotId: model.recordSlot,
      voiceProfile: clips.length ? {id: clips[0].profileId, speakerLabel: clips[0].speakerLabel} : null,
      clipSlots: slots.map((s,i) => ({slotId:s.id, label:s.id.endsWith('/praise') ? 'Praise after a correct answer' : i ? 'Hint for round ' + i : 'Invitation message',
        caption:s.caption, hasClip:!!s.speakerLabel, hasPendingClip:s.staged})),
      cloudConsent: Boolean(model.onlineSpeech || settings.cloudConsent),
      speechNeedsConsent: audioState === 'unavailable' && !(model.onlineSpeech || settings.cloudConsent),
      assignedTasks: settings.assignedTasks || [],
      activeTaskReminder: model.taskOffer?.task || null,
      notice: model.notice, confirmingClear: model.confirmClear,
      summary: model.summary || [...summaries].sort((a,b) => b.endedAt - a.endedAt)[0],
      strings: model.strings, locales: model.localeOptions}}
  function cue(slot) {
    view.caption = slot.caption
    view.speakerLabel = settings.voiceEnabled && slot.speakerLabel ? slot.speakerLabel : ''
  }
  view.data.people = snapshot.people || []
  if (screen === 'home' || screen === 'voiceSetup') view.data.speakerCount = speakers(clips).length
  view.data.whosThis = view.data.people
  view.data.profile = settings.profile || {}
  view.data.sos = buildSosTargets(settings.profile, routine?.title)
  view.data.doctorReport = buildDoctorReportData(summaries, notes)
  if (model.caregiverTab) view.data.activeCaregiverTab = model.caregiverTab
  if (model.focusField) view.data.focusField = model.focusField
  switch (screen) {
    case 'home':
      view.prompt = 'Would you like to play?'
      view.actions = ['PLAY','LATER','SOS','OPEN_SETUP','OPEN_VOICES','OPEN_FAMILY','SET_VOICE_PREFERENCE','START_LISTEN','ASK_GAME','OPEN_GAMES','OPEN_RECENT']
      if (routines.length > 1) view.actions.push('SELECT_ROUTINE')
      if (routines.some(r => r.id === sequenceGame)) view.actions.push('PLAY_SEQUENCE')
      if (routines.some(r => r.id === taskGame)) view.actions.push('PLAY_TASK')
      if (view.data.people.length >= 2) view.actions.push('PLAY_FAMILY')
      if (view.data.speakerCount >= 2) view.actions.push('PLAY_VOICE')
      break
    case 'invitation':
      if (model.taskOffer?.task) {
        const task = model.taskOffer.task
        const taskSlot = {id: `task/${task.id}/reminder`, routineId: taskGame, locale, caption: task.voiceMessage || task.prompt}
        const taskClip = approvedClip(taskSlot, clips)
        view.title = task.title
        view.caption = task.voiceMessage || `${task.title}: ${task.prompt}`
        view.speakerLabel = taskClip?.speakerLabel || 'Caregiver reminder'
        view.prompt = `${task.title}: ${task.prompt}`
        view.actions = ['PLAY_TASK','LATER','DISMISS','SOS','REPEAT','START_LISTEN','OPEN_GAMES']
      } else {
        cue(slots[0])
        view.prompt = view.caption
        view.actions = ['PLAY','LATER','DISMISS','SOS','REPEAT','START_LISTEN','OPEN_GAMES']
      }
      break
    case 'round': case 'feedback':
      view.data.photo = round.photo
      view.data.roundIndex = session.roundIndex
      view.data.roundCount = session.routine.rounds.length
      view.prompt = session.phase === 'feedback' ? "That's right! You're doing great." : session.offerHints ? 'Start this round with a hint?' : round.prompt
      view.choices = session.offerHints ? [] : round.choices.map(c => ({...c, image: c.image && 'content/' + c.image}))
      view.actions = session.phase === 'feedback' ? ['FEEDBACK_COMPLETE','SKIP','END','SOS'] : ['REPEAT','SKIP','PAUSE','END','SOS','START_LISTEN']
      if (session.phase === 'feedback') {
        view.feedback = true
        view.caption = "That's right! You're doing great. Let's keep going."
        view.highlightedChoiceId = round.targetId
      }
      if (session.phase !== 'feedback') {
        if (session.offerHints) view.actions.push('ACCEPT_HINTS','DECLINE_HINTS')
        else if (session.assist === 'shown') {
          view.highlightedChoiceId = round.targetId
          view.caption = 'The answer is ' + round.choices.find(c => c.id === round.targetId).label + '.'
          view.actions.push('CONTINUE')
        } else {
          view.actions.push('CHOOSE','HINT','SHOW')
          if (session.assist === 'hint') {
            view.highlightedChoiceId = round.targetId
            cue(slots[session.roundIndex + 1])
            view.hint = view.caption
          }
        }
      }
      if (routine.id === taskGame && session.phase !== 'feedback') {
        view.actions = view.actions.filter(action => action !== 'SHOW')
        view.highlightedChoiceId = null
      }
      if (routine.id === voiceGame && session.assist === 'none' && session.phase !== 'feedback') view.caption = round.transcript
      break
    case 'paused':
      view.prompt = 'Take your time.'
      view.actions = ['RESUME','END','SOS','START_LISTEN']
      break
    case 'summary':
      view.prompt = model.summary.outcome === 'finished' ? 'Your round is complete.' : 'You’ve finished for now.'
      view.actions = ['PLAY','HOME','SOS','OPEN_SETUP','OPEN_GAMES','START_LISTEN']
      break
    case 'sos':
      view.title = view.data.sos.hasContact ? 'SOS — Contact caregiver' : 'SOS — Contact needed'
      if (view.data.sos.hasContact) {
        view.prompt = `Contact ${view.data.sos.contactName} (${view.data.sos.contactPhone})?`
        view.caption = `${view.prompt} Choose Call, SMS, WhatsApp, or Cancel.`
        view.actions = ['SOS_CALL','SOS_SMS','SOS_WHATSAPP','CANCEL_SOS','REPEAT','START_LISTEN']
      } else {
        view.prompt = 'No SOS phone number is saved yet.'
        view.caption = 'Ask your caregiver to add an SOS phone number in Caregiver setup.'
        view.actions = ['OPEN_SETUP','CANCEL_SOS','REPEAT']
      }
      break
    case 'caregiver':
      view.title = 'Activity setup'
      view.actions = model.confirmClear ? ['CONFIRM_CLEAR','OPEN_SETUP'] :
        ['HOME','SELECT_ROUTINE','SAVE_ROUTINE','SAVE_SCHEDULE','SAVE_TASKS','OPEN_VOICES','SET_VOICE_PREFERENCE','SET_CLOUD_CONSENT','PREVIEW_INVITE','CLEAR_DATA']
      if (!model.confirmClear) {
        view.actions.push('OPEN_FAMILY','SAVE_PERSON','REMOVE_PERSON','SAVE_PROFILE','SAVE_FOLLOWUP_NOTE','SET_REPORT_RANGE')
        if (audioState === 'recording') view.actions.push('STOP_RECORD')
        else view.actions.push('RECORD', 'PREVIEW_CLIP', 'DELETE_CLIP')
        view.actions.push('DELETE_PROFILE')
        if (draft?.previewed) view.actions.push('SAVE_CLIP')
      }
      break
    case 'voiceSetup':
      view.title = 'Family recordings'
      view.data.samples = clips.filter(c => c.routineId === voiceGame)
      view.data.sampleDraft = draft?.id
      view.actions = ['HOME','OPEN_SETUP']
      if (audioState === 'recording') view.actions.push('STOP_RECORD')
      else view.actions.push('RECORD','PREVIEW_CLIP','DELETE_CLIP')
      if (draft?.previewed) view.actions.push('SAVE_CLIP')
      if (view.data.speakerCount >= 2) view.actions.push('PLAY_VOICE')
      break
    case 'familySetup':
      view.title = 'Family photos'
      view.actions = ['SAVE_PERSON','REMOVE_PERSON','HOME','OPEN_SETUP','REPEAT']
      view.prompt = 'Add a photo and the name your family uses for each person.'
      if (view.data.people.length >= 2) view.actions.push('PLAY_FAMILY')
      break
  }
  if (audioState === 'listening') view.actions = [...view.actions.filter(t => t !== 'START_LISTEN'), 'FINISH_SPEAKING']
  if (audioState === 'unavailable' && !(model.onlineSpeech || settings.cloudConsent) && view.actions.includes('START_LISTEN')) view.actions.push('ENABLE_SPEECH')
  if (['caregiver', 'voiceSetup', 'familySetup'].includes(screen)) view.actions.push('START_DICTATION', 'STOP_DICTATION')
  view.data.usingDeviceVoice = audioState === 'speaking' && !view.speakerLabel && screen !== 'caregiver'
  return view
}
