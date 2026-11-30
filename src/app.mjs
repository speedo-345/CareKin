import {render} from './ui/render.mjs'
import {createSession, transition} from './core/session.mjs'
import {slotsFor} from './core/routine.mjs'
import {localDay} from './core/reminders.mjs'
import {makeView} from './core/view.mjs'
import {openDevice} from './data/database.mjs'
import {approvedClip} from './data/clips.mjs'
import {createAudio, matchIntent} from './audio/turns.mjs'
import {foregroundListener, afterWake, wantsGameMenu} from './audio/assistant.mjs'
import {familyGame, familyRound} from './core/family.mjs'
import {loadPacks, selectPack, availableLocales, mergeStrings, commandsFor, speechLocale} from './core/locales.mjs'
import {taskGame, taskTemplate, prepareTask} from './core/activity-task.mjs'
import {voiceGame, voiceRound} from './core/voice-game.mjs'
import {sequenceGame, sequenceTemplate, sequenceRound} from './core/sequence-game.mjs'

const VOICE_COMMAND_FALLBACKS = {
  ASK_GAME: ['play a game', 'choose a game', 'which games', 'games'],
  OPEN_GAMES: ['open games', 'go to games', 'game section', 'main games'],
  OPEN_RECENT: ['recent activity', 'open recent activity', 'show recent games', 'recent games'],
  OPEN_SETUP: ['caregiver space', 'open caregiver space', 'caregiver setup', 'open settings'],
  SOS: ['sos', 's o s', 'emergency', 'call caregiver', 'call for help', 'help now'],
  CANCEL_SOS: ['cancel', 'go back', 'never mind', 'close sos'],
  SOS_CALL: ['call', 'phone call', 'call now'],
  SOS_SMS: ['sms', 'text', 'text message', 'send sms', 'send text'],
  SOS_WHATSAPP: ['whatsapp', 'send whatsapp']
}

function withVoiceCommands(commands = {}, view) {
  const merged = {...VOICE_COMMAND_FALLBACKS}
  for (const [key, value] of Object.entries(commands)) {
    merged[key] = Array.isArray(value) && merged[key] ? [...new Set([...value, ...merged[key]])] : value
  }
  const routineTitle = view?.data?.routine?.title
  const spokenGames = {
    PLAY: [routineTitle, routineTitle && `play ${routineTitle}`, 'play this activity'],
    PLAY_SEQUENCE: ['what comes next', 'play what comes next', 'sequence game'],
    PLAY_TASK: ['find it or do it', 'play find it or do it', 'play a task'],
    PLAY_FAMILY: ["who's this", 'play family photos', 'play the photo game'],
    PLAY_VOICE: ['whose voice', 'play whose voice', 'voice game']
  }
  for (const [action, aliases] of Object.entries(spokenGames)) {
    if (!view?.actions?.includes(action)) continue
    merged[action] = [...new Set([...(merged[action] || []), ...aliases.filter(Boolean)])]
  }
  return merged
}

export async function start(root, {clock = () => new Date(), draw = render, pack: suppliedPack, packs, repository, audioFactory = createAudio} = {}) {
  packs ??= suppliedPack ? {en:suppliedPack} : await loadPacks(fetch, '../../content')
  const english = packs.en
  const db = repository || await openDevice([...english.routines, taskTemplate, sequenceTemplate])
  const snapshot = await db.snapshot()
  // Kiro: persisted caregiver locale, gated by the pack's text review.
  const chosen = snapshot.settings.profile?.locale || 'en'
  const locale = packs[chosen]?.reviewed?.text === true || chosen === 'en' ? chosen : 'en'
  const pack = selectPack(packs, locale)
  const model = {screen: 'home', snapshot, locale, packs, pack,
    strings: mergeStrings(pack.strings, english.strings), commands: commandsFor(pack, english),
    localeOptions: availableLocales(packs), routine: snapshot.routines.find(r => r.id === snapshot.settings.schedule.routineId) || snapshot.routines[0],
    audioState: 'idle', session: null, notice: '', draft: null, summary: null, confirmClear: false, caregiverTab: null, focusField: null, taskOffer: null}
  let generation = 0, queued = false, working = false, checking = false, offer, sessionId, sessionEpoch, disposed = false, sosReturnScreen = 'home', feedbackTimer
  // Restore the visible invitation in the same tab without claiming or speaking twice.
  const stored = snapshot.settings
  try {
    const ledger = stored.ledger
    if (stored.schedule.enabled && ledger?.status === 'offered' &&
        sessionStorage.getItem('fp-invitation') === [localDay(clock()), stored.scheduleVersion, ledger.claimId].join('/')) {
      offer = {ledger, epoch:stored.epoch, version:stored.scheduleVersion, routineId:stored.schedule.routineId}
      model.screen = 'invitation'
    }
  } catch {}
  let dictationTarget = null
  const isTextTarget = target => target?.matches?.('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="tel"], input[type="url"]')
  const rememberDictationTarget = event => {
    if (root.contains(event.target) && isTextTarget(event.target)) dictationTarget = event.target
  }
  document.addEventListener('focusin', rememberDictationTarget)
  const signal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('familiar-play-device') : null
  const audio = audioFactory({getFamilyVoice: () => model.snapshot.settings.voiceEnabled && model.snapshot.settings.familyVoice, onState: state => { model.audioState = state; paint() },
    onIssue: message => { model.notice = message; paint() }})
  const panel = root.ownerDocument?.getElementById('voice-assistant')
  const field = id => panel.querySelector('#' + id)
  let enabled = false, awake = false, dictating = false, pending, transcript = '', response = ''
  let onlineForSession = false, retryDictation = false
  const assistant = foregroundListener({
    options: () => ({ready: !disposed && !working && !document.hidden && ['idle','unavailable'].includes(model.audioState),
      locale: speechLocale(model.locale), cloudConsent: onlineForSession || model.snapshot.settings.cloudConsent}),
    issue(message, canUseOnline) {
      retryDictation = dictating
      stopAssistant(message)
      field('assistant-online-option').hidden = !canUseOnline
    },
    heard(words, confidence) {
      if (!enabled || !words) return
      let command = words
      if (!awake) {
        command = afterWake(words, field('wake-phrase').value)
        if (command === null) return
        awake = true
      }
      if (/^stop[.!?]?$/i.test(command)) return stopAssistant('Assistant stopped.')
      transcript += (transcript ? ' ' : '') + words
      field('assistant-transcript').textContent = transcript
      if (dictating) return
      if (!command) return reply('I’m listening. What would you like to do?')
      if (response && /^(repeat response|repeat that|say that again)[.!?]?$/i.test(command)) return reply(response)
      const view = makeView(model)
      if (pending && /^confirm[.!?]?$/i.test(command) && !(confidence < 0.65)) {
        const action = pending
        pending = null
        return void dispatch(action)
      }
      pending = null
      const commands = withVoiceCommands(model.commands, view)
      for (const [action, phrases] of Object.entries({OPEN_GAMES:['open my games','i want to play a game'],
        PLAY_TASK:['start my task','play my task'], HOME:['go home'], HINT:['give me a hint']}))
        commands[action] = [...(commands[action] || []), ...phrases]
      if (/^(show my tasks|what do i have scheduled today|what is next)[?.!]?$/i.test(command)) {
        const schedule = model.snapshot.settings.schedule
        const tasks = (model.snapshot.settings.assignedTasks || []).filter(task => task.title)
        if (tasks.length) return reply(tasks.map(task => task.title + (task.reminderEnabled ? ' at ' + task.scheduledTime : '')).join('. ') + '.')
        const routine = model.snapshot.routines.find(item => item.id === schedule.routineId)
        return reply(schedule.enabled ? (routine?.title || 'Your activity') + ' is scheduled for ' + schedule.localTime + '.' : 'You have no daily activity scheduled.')
      }
      const action = matchIntent(wantsGameMenu(command) ? 'open games' : command, view, commands, confidence)
      if (['UNKNOWN','SILENCE'].includes(action.type)) return reply('I heard you. Which activity or control did you mean?')
      if (['END','DISMISS','SOS_CALL','SOS_SMS','SOS_WHATSAPP','SKIP'].includes(action.type)) {
        pending = action
        return reply('Say confirm to ' + command + ', or give another command.')
      }
      void dispatch(action)
    }
  })
  function reply(text) {
    response = text
    field('assistant-repeat').disabled = false
    field('assistant-status').textContent = text
    assistant.pause()
    audio.speak(text, speechLocale(model.locale))
    paint()
  }
  function stopAssistant(message) {
    enabled = awake = dictating = onlineForSession = false
    pending = null
    assistant.stop()
    audio.cancel()
    if (!panel) return
    field('assistant-online-option').hidden = true
    field('assistant-stop').disabled = true
    field('assistant-start').disabled = false
    field('assistant-dictate').disabled = false
    field('assistant-status').textContent = message
  }
  if (panel) {
    const wake = field('wake-phrase')
    try { wake.value = localStorage.getItem('fp-wake') || 'Hey App' } catch {}
    wake.onchange = () => {
      wake.value = wake.value.trim() || 'Hey App'
      try { localStorage.setItem('fp-wake', wake.value) } catch {}
    }
    const enable = (dictate, useOnline = false) => {
      onlineForSession = useOnline
      field('assistant-online-option').hidden = true
      audio.cancel()
      audio.unlock()
      enabled = true
      awake = dictating = dictate
      field('assistant-start').disabled = true
      field('assistant-dictate').disabled = true
      field('assistant-stop').disabled = false
      field('assistant-status').textContent = dictate ? 'Dictating. Say Stop to finish.' : 'Listening for ' + wake.value
      assistant.start()
    }
    field('assistant-start').onclick = () => enable(false)
    field('assistant-dictate').onclick = () => enable(true)
    field('assistant-online').onclick = () => enable(retryDictation, true)
    field('assistant-stop').onclick = () => stopAssistant('Assistant stopped.')
    field('assistant-repeat').onclick = () => reply(response)
  }
  function clearAssistant() {
    if (!panel) return
    stopAssistant('')
    field('assistant-transcript').textContent = transcript = response = ''
    field('assistant-repeat').disabled = true
    field('wake-phrase').value = 'Hey App'
    try { localStorage.removeItem('fp-wake') } catch {}
  }
  function paint() {
    if (queued || disposed) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (disposed || working) return
      if (panel) {
        field('assistant-mic').textContent = enabled ?
          (model.audioState === 'speaking' ? 'Microphone paused during playback' : 'Voice session active') : ''
        field('assistant-start').disabled = field('assistant-dictate').disabled = enabled || model.audioState === 'recording'
      }
      if (enabled) {
        if (['idle','unavailable'].includes(model.audioState)) assistant.resume()
        else assistant.pause()
      }
      const view = makeView(model)
      const rendered = generation
      draw(root, view, event => {
        if (rendered !== generation || !view.actions.includes(event?.type)) return
        dispatch(event)
      })
    })
  }
  function change(screen) {
    pending = null
    assistant.pause()
    clearTimeout(feedbackTimer)
    feedbackTimer = null
    audio.cancel()
    model.screen = screen
    model.notice = ''
    model.draft = null
    model.confirmClear = false
    generation++
  }
  function chooseRoutine(id) {
    model.routine = model.snapshot.routines.find(r => r.id === id) || model.routine
  }
  function say() {
    const view = makeView(model)
    if (model.screen === 'invitation' && model.taskOffer?.task) {
      const taskSlot = {id: `task/${model.taskOffer.task.id}/reminder`, routineId: taskGame, locale: view.locale, caption: view.caption || view.prompt}
      const taskClip = approvedClip(taskSlot, model.snapshot.clips, true)
      audio.speak(view.caption || view.prompt, speechLocale(view.locale), taskClip?.blob)
      return
    }
    if (model.screen === 'feedback' && model.session) {
      const praiseSlot = slotsFor(model.session.routine).find(slot => slot.id.endsWith('/praise'))
      const praiseClip = approvedClip(praiseSlot, model.snapshot.clips, model.snapshot.settings.voiceEnabled)
      audio.speak(view.caption, speechLocale(view.locale), praiseClip?.blob, () => dispatch({type:'FEEDBACK_COMPLETE'}))
      const generatingVoice = !praiseClip && model.snapshot.settings.voiceEnabled && model.snapshot.settings.familyVoice
      feedbackTimer = setTimeout(() => dispatch({type:'FEEDBACK_COMPLETE'}), generatingVoice ? 245000 : 6500)
      return
    }
    if (model.screen === 'round' && model.session.routine.id === voiceGame && model.session.assist !== 'shown') {
      const round = model.session.routine.rounds[0]
      const recording = model.snapshot.clips.find(c => c.id === round.clipId && c.consent && c.previewed && c.speakerLabel === round.speakerLabel)
      if (!recording) { model.notice = 'This recording changed. End this round and play again.'; return }
      audio.speak(round.transcript, view.locale, recording.blob, () => audio.speak(view.hint || view.prompt, view.locale))
      return
    }
    const slots = slotsFor(model.session?.routine || model.routine)
    const slot = model.screen === 'invitation' ? slots[0] : model.session?.assist === 'hint' && model.screen === 'round' ? slots[model.session.roundIndex + 1] : null
    const clip = approvedClip(slot, model.snapshot.clips, model.snapshot.settings.voiceEnabled)
    audio.speak(view.caption || view.prompt, speechLocale(view.locale), clip?.blob)
  }
  async function refresh() {
    model.snapshot = await db.snapshot()
    if (!model.session || model.session.phase === 'summary') chooseRoutine(model.routine.id)
  }
  async function changed() {
    await refresh()
    signal?.postMessage('changed')
  }
  async function tick() {
    if (disposed || checking || working || model.screen !== 'home' || document.hidden) return
    checking = true
    const at = generation
    try {
      const claim = await db.claim(clock(), {unlocked: audio.unlocked, visible: !document.hidden})
      if (claim) {
        try { await refresh() } catch (error) { await db.release(claim); throw error }
        if (at !== generation || working || disposed || document.hidden || !model.snapshot.settings.schedule.enabled ||
            model.snapshot.settings.epoch !== claim.epoch || model.snapshot.settings.scheduleVersion !== claim.version) {
          await db.release(claim)
          return
        }
        offer = claim
        try { sessionStorage.setItem('fp-invitation', [localDay(clock()), claim.version, claim.ledger.claimId].join('/')) } catch {}
        model.taskOffer = null
        chooseRoutine(claim.routineId)
        change('invitation')
        if (claim.audible) say()
        paint()
        return
      }
      const taskClaim = await db.claimTaskReminder?.(clock(), {unlocked: audio.unlocked, visible: !document.hidden})
      if (!taskClaim) return
      try { await refresh() } catch (error) { await db.releaseTaskReminder?.(taskClaim); throw error }
      if (at !== generation || working || disposed || document.hidden ||
          model.snapshot.settings.epoch !== taskClaim.epoch || model.snapshot.settings.scheduleVersion !== taskClaim.version) {
        await db.releaseTaskReminder?.(taskClaim)
        return
      }
      model.taskOffer = taskClaim
      change('invitation')
      say()
      try {
        if (typeof globalThis.Notification === 'function' && globalThis.Notification.permission === 'granted') {
          new globalThis.Notification(`Familiar Play · ${taskClaim.task.title}`, {body: taskClaim.task.prompt})
        }
      } catch {}
      paint()
    } catch { model.notice = 'The reminder could not be checked on this device.'; paint() }
    finally { checking = false }
  }
  async function dispatch(event) {
    if (working || disposed) return
    const view = makeView(model)
    const {type} = event
    const p = event.payload ?? event
    if (!view.actions.includes(type)) return
    assistant.pause()
    pending = null
    clearTimeout(feedbackTimer)
    feedbackTimer = null
    if (type !== 'FINISH_SPEAKING' && type !== 'STOP_RECORD' && !audio.unlocked) audio.unlock()
    model.notice = ''
    const at = type === 'FINISH_SPEAKING' ? generation : ++generation
    working = true
    try {
      switch (type) {
        case 'SELECT_ROUTINE':
          audio.cancel()
          model.draft = null
          chooseRoutine(p.routineId)
          break
        case 'FINISH_SPEAKING': audio.finish(); break
        case 'STOP_RECORD': audio.stopRecord(); break
        case 'STOP_DICTATION': audio.stopDictation(); break
        case 'START_DICTATION': {
          const target = dictationTarget
          if (!target || !root.contains(target) || !target.isConnected || target.disabled || target.readOnly || !target.getClientRects().length) {
            model.notice = 'Tap or focus a text field before starting dictation.'
            break
          }
          const initialValue = target.value
          const start = target.selectionStart ?? initialValue.length
          const end = target.selectionEnd ?? start
          const before = initialValue.slice(0, start)
          const after = initialValue.slice(end)
          let inserted = '', hasInserted = false, lastValue = initialValue
          audio.dictate(view.locale, model.snapshot.settings.cloudConsent, text => {
            if (!target.isConnected || target.value !== lastValue) {
              model.notice = 'Dictation paused because the text field changed.'
              audio.stopDictation()
              paint()
              return
            }
            const leadingSpace = before && !/\s$/.test(before) ? ' ' : ''
            const trailingSpace = after && !/^\s/.test(after) ? ' ' : ''
            const next = text ? `${leadingSpace}${text}${trailingSpace}` : ''
            target.setRangeText(next, start, hasInserted ? start + inserted.length : end, 'end')
            inserted = next
            hasInserted = true
            target.dispatchEvent(new Event('input', {bubbles: true}))
            lastValue = target.value
          })
          break
        }
        case 'ENABLE_SPEECH': {
          await db.setPreference('cloudConsent', true)
          await changed()
          const nextView = makeView(model)
          audio.listen(nextView, withVoiceCommands(model.commands || pack.commands, nextView), true, result => {
            if (disposed || at !== generation) return
            if (['UNKNOWN','SILENCE'].includes(result.type)) {
              model.notice = model.strings.clarify || model.strings.round?.clarifyPrompt || 'Try again or touch a picture.'
              paint()
            } else queueMicrotask(() => { if (at === generation) dispatch(result) })
          })
          break
        }
        case 'START_LISTEN':
          audio.listen(view, withVoiceCommands(model.commands || pack.commands, view), model.snapshot.settings.cloudConsent, result => {
            if (disposed || at !== generation) return
            if (['UNKNOWN','SILENCE'].includes(result.type)) {
              model.notice = model.strings.clarify || model.strings.round?.clarifyPrompt || 'Try again or touch a picture.'
              paint()
            } else queueMicrotask(() => { if (at === generation) dispatch(result) })
          })
          break
        case 'REPEAT': say(); break
        case 'OPEN_VOICES':
          model.session = null
          change('voiceSetup')
          break
        case 'OPEN_FAMILY':
          model.session = null
          change('familySetup')
          break
        case 'ASK_GAME':
        case 'OPEN_GAMES':
          if (offer) await db.respond(offer, false, clock())
          offer = null
          model.session = null
          change('home')
          model.notice = 'Which game would you like to play? Say a game name, or choose one below.'
          audio.speak(model.notice, speechLocale(view.locale))
          queueMicrotask(() => document.getElementById('games')?.scrollIntoView?.({behavior:'smooth', block:'start'}))
          break
        case 'OPEN_RECENT':
          queueMicrotask(() => document.getElementById('recent')?.scrollIntoView?.({behavior:'smooth', block:'start'}))
          break
        case 'SAVE_PERSON':
          await db.savePerson(p, model.snapshot.settings.epoch)
          await changed()
          model.notice = 'Photo saved.'
          break
        case 'SAVE_PROFILE':
          await db.saveProfile(p.profile)
          await changed()
          // Kiro: apply the newly persisted locale, still gated by review.
          const nextLocale = model.snapshot.settings.profile?.locale || 'en'
          if (nextLocale !== model.locale) {
            model.locale = model.packs[nextLocale]?.reviewed?.text === true || nextLocale === 'en' ? nextLocale : 'en'
            model.pack = selectPack(model.packs, model.locale)
            model.strings = mergeStrings(model.pack.strings, model.packs.en.strings)
            model.commands = commandsFor(model.pack, model.packs.en)
            model.routine = model.snapshot.routines.find(r => r.locale === model.locale) || model.routine
          }
          model.notice = 'Care preferences saved.'
          break
        case 'SAVE_FOLLOWUP_NOTE':
          await db.saveNote(p.note, model.snapshot.settings.epoch)
          await changed()
          model.notice = 'Clinician follow-up note saved.'
          break
        case 'SET_REPORT_RANGE':
          model.reportRange = p
          break
        case 'REMOVE_PERSON':
          await db.removePerson(p.id)
          await changed()
          model.notice = 'Person removed.'
          break
        case 'SAVE_TASKS':
          await db.saveTasks?.(p.tasks)
          await changed()
          model.notice = 'Everyday tasks and reminders saved.'
          break
        case 'PLAY_SEQUENCE':
        case 'PLAY_TASK':
        case 'PLAY_VOICE':
        case 'PLAY_FAMILY':
        case 'PLAY': {
          if (offer) await db.respond(offer, false, clock())
          offer = null
          const activeTaskId = model.taskOffer?.taskId || p.taskId || null
          if (model.taskOffer) await db.respondTaskReminder?.(model.taskOffer, false, clock())
          model.taskOffer = null
          if (p.routineId) chooseRoutine(p.routineId)
          if (type === 'PLAY_TASK') chooseRoutine(taskGame)
          if (type === 'PLAY_SEQUENCE') chooseRoutine(sequenceGame)
          {
            const useFamily = type === 'PLAY_FAMILY' || (model.screen === 'summary' && model.summary?.gameId === familyGame)
            const useSequence = type === 'PLAY_SEQUENCE' || (model.screen === 'summary' && model.summary?.gameId === sequenceGame)
            let routine = useFamily ? familyRound(model.snapshot.people, model.snapshot.settings.familyProgress) : model.routine
            if (useSequence) {
              const baseSeq = model.snapshot.routines.find(r => r.id === sequenceGame) || sequenceTemplate
              routine = sequenceRound(baseSeq, model.snapshot.settings.sequenceProgress)
            }
            if (type === 'PLAY_VOICE' || (model.screen === 'summary' && model.summary?.gameId === voiceGame))
              routine = voiceRound(model.snapshot.clips, model.snapshot.settings.voiceProgress)
            if (routine.id === taskGame) {
              routine = prepareTask(routine, model.snapshot.settings.taskProgress?.level, model.snapshot.settings.assignedTasks, activeTaskId)
              model.taskResults = []
            }
            model.session = createSession(routine)
            change('round')
          }
          sessionId = crypto.randomUUID()
          sessionEpoch = model.snapshot.settings.epoch
          say()
          break
        }
        case 'LATER': case 'DISMISS': {
          if (model.taskOffer) {
            await db.respondTaskReminder?.(model.taskOffer, type === 'LATER', clock())
            const snoozed = type === 'LATER'
            model.taskOffer = null
            change('home')
            model.notice = snoozed ? 'We’ll remind you again in ten minutes.' : 'Task reminder dismissed for now.'
            break
          }
          if (!offer && type === 'LATER' && model.snapshot.settings.schedule.enabled) {
            offer = await db.claim(clock(), {visible: true})
          }
          if (offer) await db.respond(offer, type === 'LATER', clock())
          const snoozed = !!offer && type === 'LATER'
          offer = null
          change('home')
          model.notice = snoozed ? 'We’ll ask again in ten minutes.' : 'You can play whenever you like.'
          break
        }
        case 'HOME': case 'OPEN_SETUP':
          if (offer) await db.respond(offer, false, clock())
          offer = null
          model.taskOffer = null
          if (type === 'OPEN_SETUP' && model.screen === 'sos') {
            model.caregiverTab = 'overview'
            model.focusField = 'sosPhone'
          } else {
            model.caregiverTab = null
            model.focusField = null
          }
          model.session = null
          change(type === 'HOME' ? 'home' : 'caregiver')
          break
        case 'SOS':
          sosReturnScreen = model.screen === 'sos' ? sosReturnScreen : model.screen
          change('sos')
          say()
          break
        case 'CANCEL_SOS':
          change(sosReturnScreen || 'home')
          if (model.screen === 'round' || model.screen === 'paused') say()
          break
        case 'SOS_CALL':
        case 'SOS_SMS':
        case 'SOS_WHATSAPP': {
          const sos = view.data?.sos
          if (!sos?.hasContact) {
            model.notice = 'No SOS phone number is saved yet. Ask your caregiver to add one in Caregiver setup.'
            break
          }
          const href = type === 'SOS_CALL' ? sos.telHref : type === 'SOS_SMS' ? sos.smsHref : sos.whatsappHref
          if (type === 'SOS_WHATSAPP' && typeof navigator !== 'undefined' && navigator.onLine === false) {
            model.notice = 'You appear to be offline. WhatsApp needs internet access — please use Call or SMS instead.'
            break
          }
          if (!p.fromLink && href && typeof globalThis.location !== 'undefined') {
            try {
              if (type === 'SOS_WHATSAPP' && typeof globalThis.open === 'function') globalThis.open(href, '_blank', 'noopener,noreferrer')
              else if (typeof globalThis.document?.createElement === 'function') {
                const a = globalThis.document.createElement('a')
                a.href = href
                if (type === 'SOS_WHATSAPP') { a.target = '_blank'; a.rel = 'noopener noreferrer' }
                a.click()
              }
            } catch {}
          }
          model.notice =
            type === 'SOS_CALL'
              ? `Opening your phone dialer to call ${sos.contactName} (${sos.contactPhone}). Press Call in the phone app if prompted.`
              : type === 'SOS_SMS'
                ? `Opening your Messages app with a pre-filled text to ${sos.contactName} (${sos.contactPhone}). Tap Send in Messages to deliver it.`
                : `Opening WhatsApp with a pre-filled message to ${sos.contactName}. Tap Send in WhatsApp to deliver it.`
          break
        }
        case 'PREVIEW_INVITE':
          offer = null
          chooseRoutine(p.routineId || model.snapshot.settings.schedule.routineId)
          change('invitation')
          say()
          break
        case 'SAVE_ROUTINE':
          await db.saveRoutine(p.routine)
          change(model.snapshot.routines.some(r => r.id === p.routine.id) ? 'caregiver' : 'home')
          await changed()
          chooseRoutine(p.routine.id)
          model.notice = 'Activity saved.'
          break
        case 'SAVE_SCHEDULE':
          audio.cancel()
          offer = null
          await db.saveSchedule({enabled: p.enabled, localTime: p.localTime, routineId: p.routineId})
          await changed()
          model.notice = 'Reminder saved.'
          break
        case 'SET_VOICE_PREFERENCE': case 'SET_CLOUD_CONSENT':
          audio.cancel()
          await db.setPreference(type === 'SET_CLOUD_CONSENT' ? 'cloudConsent' : 'voiceEnabled', p.enabled)
          await changed()
          break
        case 'RECORD': {
          const slot = model.screen === 'voiceSetup'
            ? {id:'voice/' + crypto.randomUUID(), routineId:voiceGame, locale:view.locale, caption:'It is good to hear from you today.'}
            : p.slotId?.startsWith('task/')
              ? {id: p.slotId, routineId: taskGame, locale: view.locale, caption: p.caption || 'Task reminder'}
              : slotsFor(model.routine).find(s => s.id === p.slotId)
          if (!slot || p.consent !== true || !p.speakerLabel?.trim()) throw Error('Enter the speaker’s name and confirm their recording permission.')
          model.draft = null
          model.recordSlot = slot.id
          const epoch = model.snapshot.settings.epoch
          // The audio adapter releases a stream arriving after navigation or cancellation.
          void audio.record(blob => {
            model.draft = {...slot, blob, epoch, speakerLabel: p.speakerLabel.trim(), consent: true, previewed: false}
            model.notice = 'Listen to the recording before saving it.'
            paint()
          })
          break
        }
        case 'PREVIEW_CLIP': {
          const clip = model.draft?.id === p.slotId ? model.draft : model.snapshot.clips.find(c => c.id === p.slotId)
          if (!clip) throw Error('Record this message first.')
          audio.speak(clip.caption, clip.locale, clip.blob, () => {
            if (model.draft === clip) { clip.previewed = true; paint() }
          })
          break
        }
        case 'SAVE_CLIP':
          if (model.draft?.id !== p.slotId) throw Error('Preview the new recording first.')
          await db.saveClip(model.draft)
          model.draft = null
          await changed()
          model.notice = 'Recording approved and saved.'
          break
        case 'DELETE_CLIP': case 'DELETE_PROFILE':
          audio.cancel()
          model.draft = null
          if (type === 'DELETE_CLIP') await db.deleteClip(p.slotId)
          else await db.deleteProfile(p.profileId)
          await changed()
          model.notice = 'Recording data deleted.'
          break
        case 'CLEAR_DATA':
          audio.cancel()
          model.confirmClear = true
          break
        case 'CONFIRM_CLEAR':
          audio.cancel()
          await db.clear()
          clearAssistant()
          model.session = model.summary = offer = null
          change('home')
          await changed()
          model.routine = model.snapshot.routines[0]
          model.notice = 'Personal data cleared.'
          break
        default: {
          const old = model.session
          const task = old.routine.id === taskGame
          const help = task && type === 'CHOOSE' && p.choiceId === 'task-help'
          const next = transition(old, help ? {type:'HINT'} : event)
          if (next === old) break
          if (task && (next.roundIndex !== old.roundIndex || next.phase === 'summary')) {
            model.taskResults.push(type === 'END' ? 'stopped' : type === 'SKIP' ? 'skipped' :
              old.assist === 'none' ? 'independent' : 'assisted')
          }
          audio.cancel()
          model.session = next
          model.screen = next.phase
          if (next.phase === 'summary') {
            const now = clock()
            model.summary = {id: sessionId, routineTitle: next.routine.title, localDate: localDay(now), endedAt: now.getTime(),
              attemptedRounds: next.attemptedRounds, hintsRequested: next.hintsRequested, outcome: next.outcome}
            if ([familyGame,voiceGame,sequenceGame].includes(next.routine.id)) {
              const result = type === 'END' ? 'stopped' : type === 'SKIP' ? 'skipped' : old.assist === 'none' ? 'independent' : 'assisted'
              Object.assign(model.summary, {gameId:next.routine.id, result, personId:old.routine.rounds[0].speakerKey || old.routine.rounds[0].targetId || old.routine.rounds[0].id})
            }
            if (task) Object.assign(model.summary, {gameId:taskGame, selfReported:true, steps:model.taskResults,
              result:model.taskResults.includes('stopped') ? 'stopped' : model.taskResults.includes('skipped') ? 'skipped' :
                model.taskResults.includes('assisted') ? 'assisted' : 'independent'})
            await db.saveSummary(model.summary, sessionEpoch)
            await changed()
          } else if (next.phase === 'round' || next.phase === 'feedback') say()
        }
      }
    } catch (error) { model.notice = error.message || 'The change could not be saved.' }
    finally {
      working = false
      paint()
    }
  }
  const voiceShortcut = event => {
    if (event.altKey && event.shiftKey && event.code === 'Space' && !event.repeat) {
      event.preventDefault()
      dispatch({type: model.audioState === 'dictating' ? 'STOP_DICTATION' : 'START_DICTATION'})
    }
  }
  document.addEventListener('keydown', voiceShortcut)
  if (signal) signal.onmessage = async () => {
    audio.cancel()
    model.draft = null
    const epoch = model.snapshot.settings.epoch
    await refresh()
    if (epoch !== model.snapshot.settings.epoch) {
      clearAssistant()
      model.session = model.summary = offer = null
      model.routine = model.snapshot.routines[0]
      change('home')
    } else if (offer && offer.version !== model.snapshot.settings.scheduleVersion) {
      offer = null
      change('home')
    }
    paint()
  }
  const visibility = () => {
    if (document.hidden) {
      if (enabled) stopAssistant('Assistant stopped while the app was hidden.')
      else audio.cancel()
    } else void tick()
  }
  document.addEventListener('visibilitychange', visibility)
  const timer = setInterval(tick, 5000)
  paint()
  void tick()
  return {tick, dispatch, dispose() {
    disposed = true
    assistant.stop()
    clearTimeout(feedbackTimer)
    clearInterval(timer)
    document.removeEventListener('visibilitychange', visibility)
    document.removeEventListener('focusin', rememberDictationTarget)
    document.removeEventListener('keydown', voiceShortcut)
    dictationTarget = null
    signal?.close()
    audio.cancel()
    db.close()
  }}
}

const root = globalThis.document?.querySelector('main#app')
if (root) {
  start(root).catch(() => { root.textContent = 'Familiar Play could not open local storage or load the activity. Allow site storage and reload on localhost or HTTPS.' })
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../sw.mjs', import.meta.url), {type:'module'}).catch(() => {
    document.getElementById('offline-status')?.replaceChildren('Offline setup is unavailable.')
  })
}
