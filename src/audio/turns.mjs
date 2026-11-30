import {normalize} from '../core/routine.mjs'

export function matchIntent(text, view, commands, confidence) {
  const heard = normalize(text)
  if (!heard) return {type: 'SILENCE'}
  if (Number.isFinite(confidence) && confidence < 0.65) return {type: 'UNKNOWN'}
  const answer = heard.replace(/^please /, '').replace(/ please$/, '')
    .replace(/^(?:i (?:would |d )?(?:use|choose)|i think it is|it is|it s) /, '')
  const withoutArticle = phrase => phrase.replace(/^(?:the|a|an) /, '')
  const accepts = alias => withoutArticle(normalize(alias)) === withoutArticle(answer)
  const matches = []
  if (view.actions.includes('CHOOSE')) for (const choice of view.choices || []) {
    if ([choice.label, ...(choice.aliases || [])].some(accepts))
      matches.push({type: 'CHOOSE', payload: {choiceId: choice.id}})
  }
  for (const type of view.actions) {
    if (commands[type]?.some(alias => normalize(alias) === answer)) matches.push({type})
  }
  return matches.length === 1 ? matches[0] : {type: 'UNKNOWN'}
}

export function createAudio({host = globalThis, getFamilyVoice = () => null, onState, onIssue, pauseMs = 2300}) {
  let turn = 0, cleanup = () => {}, finish = null, stopCapture = null
  let player, unlocked = false
  const cancel = () => {
    ++turn
    const release = cleanup
    cleanup = () => {}
    finish = stopCapture = null
    release()
    onState('idle')
    return turn
  }
  const fail = (token, message) => {
    if (token !== turn) return
    cancel()
    onState('unavailable')
    onIssue(message)
  }
  const unlock = () => {
    if (unlocked || !host.Audio) return
    player ??= new host.Audio()
    // A one-sample silent local WAV primes this same element in the user gesture.
    player.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACAAA=='
    const token = turn
    player.play().then(() => { unlocked = true }).catch(() => {
      if (token === turn) unlocked = false
    })
  }
  function speak(caption, locale, blob, onComplete = () => {}) {
    const token = cancel()
    if (blob) {
      player ??= new host.Audio()
      const url = URL.createObjectURL(blob)
      cleanup = () => {
        player.onended = player.onerror = null
        player.pause()
        player.removeAttribute('src')
        player.load()
        URL.revokeObjectURL(url)
      }
      player.onended = () => { if (turn === token) { cancel(); onComplete() } }
      player.onerror = () => fail(token, 'The recording could not play. Its words are on screen.')
      player.src = url
      onState('speaking')
      player.play().then(() => { unlocked = true }).catch(() => fail(token, 'Tap Repeat to play the recording, or read its caption.'))
      return
    }
    const profile = getFamilyVoice()
    if (profile && ['localhost','127.0.0.1'].includes(host.location?.hostname) && caption && locale.split('-')[0] === 'en' && host.fetch) {
      const controller = new AbortController()
      cleanup = () => controller.abort()
      onState('speaking')
      host.fetch('/api/family-speech', {method:'POST', headers:{'Content-Type':'application/json','X-Familiar-Voice':'1'},
        body:JSON.stringify({text:caption, language:'en', sample:profile.sample}), signal:controller.signal})
        .then(response => { if (!response.ok) throw Error('Voice unavailable'); return response.blob() })
        .then(audio => { if (turn === token) speak(caption, locale, audio, onComplete) })
        .catch(() => {
          if (turn !== token) return
          onIssue('The local family voice is unavailable. Using the device voice.')
          deviceSpeech()
        })
      return
    }
    deviceSpeech()
    function deviceSpeech() {
    const synth = host.speechSynthesis
    const voices = synth?.getVoices?.() || []
    const langPrefix = String(locale || 'en').split('-')[0]
    const voice = voices.find(v => v.localService && v.lang?.split('-')[0] === langPrefix)
      || voices.find(v => v.lang?.split('-')[0] === langPrefix)
    if (!synth || !host.SpeechSynthesisUtterance || typeof synth.speak !== 'function' || (voices.length > 0 && !voice)) {
      const timer = setTimeout(() => { if (token === turn) { cancel(); onComplete() } }, 3500)
      cleanup = () => clearTimeout(timer)
      return
    }
    const message = new host.SpeechSynthesisUtterance(caption)
    if (voice) message.voice = voice
    message.lang = locale
    cleanup = () => { message.onend = message.onerror = null; synth.cancel() }
    message.onend = () => { if (token === turn) { cancel(); onComplete() } }
    message.onerror = () => fail(token, 'Device voice is unavailable. You can read the words on screen.')
    onState('speaking')
    synth.speak(message)
    }
  }
  function listen(view, commands, cloudConsent, emit) {
    const token = cancel()
    const Recognizer = host.SpeechRecognition || host.webkitSpeechRecognition
    if (!Recognizer) return fail(token, 'Speech input is unavailable here. You can touch a choice.')
    const recognition = new Recognizer()
    if (!cloudConsent && !('processLocally' in recognition)) return fail(token, 'Local speech input is unavailable. You can touch a choice or enable online speech in setup.')
    if ('processLocally' in recognition) recognition.processLocally = !cloudConsent
    recognition.lang = view.locale
    recognition.continuous = true
    recognition.interimResults = true
    let results = [], previous = [], timer, finishing = false
    const complete = () => {
      if (turn !== token) return
      const words = [...previous, ...results]
      const confidence = Math.min(1, ...words.map(r => r.confidence).filter(Number.isFinite))
      const event = words.some(r => !r.final) ? {type: 'UNKNOWN'} : matchIntent(words.map(r => r.text).join(' '), view, commands, confidence)
      cancel()
      emit(event)
    }
    cleanup = () => {
      clearTimeout(timer)
      recognition.onresult = recognition.onend = recognition.onerror = null
      try { recognition.abort() } catch {}
    }
    recognition.onresult = event => {
      if (turn !== token) return
      results = Array.from(event.results, r => ({text: r[0].transcript, confidence: r[0].confidence, final: r.isFinal}))
      if (finishing) return
      clearTimeout(timer)
      if (results.length && results.every(r => r.final)) timer = setTimeout(complete, pauseMs)
    }
    recognition.onend = () => {
      if (turn !== token) return
      if (finishing || !results.length) return complete()
      previous.push(...results)
      results = []
      // Some engines end at a short silence. Keep collecting during the grace period.
      clearTimeout(timer)
      timer = setTimeout(complete, pauseMs)
      try { recognition.start() } catch { complete() }
    }
    recognition.onerror = e => {
      if (turn !== token) return
      if (e.error === 'no-speech') { complete(); return }
      if (!cloudConsent && 'processLocally' in recognition && (e.error === 'language-not-supported' || e.error === 'service-not-allowed')) {
        fail(token, 'On-device offline speech is not installed in this browser. Tap "Enable browser speech" below to allow browser speech recognition, or touch a choice.')
        return
      }
      if (e.error === 'not-allowed') {
        fail(token, 'Microphone permission was blocked. Allow microphone access in your browser, or touch a choice.')
        return
      }
      fail(token, 'Listening is unavailable. Try again or touch a choice.')
    }
    finish = () => {
      finishing = true
      clearTimeout(timer)
      timer = setTimeout(complete, 350)
      try { recognition.stop() } catch { complete() }
    }
    try { recognition.start(); onState('listening') } catch { fail(token, 'The microphone could not start. You can touch a choice.') }
  }
  function dictate(locale, cloudConsent, onTranscript) {
    const token = cancel()
    const Recognizer = host.SpeechRecognition || host.webkitSpeechRecognition
    if (!Recognizer) return fail(token, 'Speech typing is unavailable here. You can type in the field instead.')
    const recognition = new Recognizer()
    if (!cloudConsent && !('processLocally' in recognition)) return fail(token, 'Speech typing needs local speech support or caregiver permission for online transcription.')
    if ('processLocally' in recognition) recognition.processLocally = !cloudConsent
    recognition.lang = locale
    recognition.continuous = true
    recognition.interimResults = true
    let committed = '', latestText = '', results = [], stopped = false, timeout
    const join = (...parts) => parts.map(part => part.trim()).filter(Boolean).join(' ')
    const complete = () => {
      if (turn !== token) return
      clearTimeout(timeout)
      const text = join(committed, latestText)
      cancel()
      if (text) onTranscript(text)
    }
    cleanup = () => {
      clearTimeout(timeout)
      recognition.onresult = recognition.onend = recognition.onerror = null
      try { recognition.abort() } catch {}
    }
    recognition.onresult = event => {
      if (turn !== token) return
      results = Array.from(event.results, result => ({
        text: result[0].transcript,
        final: result.isFinal
      }))
      const stopIndex = results.findIndex(result => result.final && normalize(result.text) === 'stop')
      if (stopIndex >= 0) {
        latestText = results.slice(0, stopIndex).map(result => result.text).join(' ')
        return complete()
      }
      latestText = results.map(result => result.text).join(' ').trim()
      const text = join(committed, latestText)
      if (text) onTranscript(text)
    }
    recognition.onend = () => {
      if (turn !== token) return
      const finalText = results.filter(result => result.final).map(result => result.text).join(' ')
      committed = join(committed, finalText || latestText)
      latestText = ''
      results = []
      if (stopped) return complete()
      try { recognition.start() } catch { complete() }
    }
    recognition.onerror = event => {
      if (turn !== token) return
      if (event.error === 'no-speech') return // onend restarts unless explicitly stopped
      if (!cloudConsent && 'processLocally' in recognition && (event.error === 'language-not-supported' || event.error === 'service-not-allowed')) {
        fail(token, 'On-device speech pack is not installed. Enable browser speech recognition in Caregiver setup or keep typing.')
        return
      }
      fail(token, event.error === 'not-allowed'
        ? 'Microphone permission was denied. Allow microphone access to dictate.'
        : 'Speech typing stopped. Try again or continue typing.')
    }
    finish = () => {
      stopped = true
      clearTimeout(timeout)
      timeout = setTimeout(complete, 1200)
      try { recognition.stop() } catch { complete() }
    }
    try { recognition.start(); onState('dictating') }
    catch { fail(token, 'The microphone could not start. Check browser permission and try again.') }
  }
  async function record(onReady) {
    const token = cancel()
    if (!host.navigator?.mediaDevices?.getUserMedia || !host.MediaRecorder) return fail(token, 'Recording requires a supported browser on localhost or HTTPS.')
    try {
      const stream = await host.navigator.mediaDevices.getUserMedia({audio: true})
      const release = () => stream.getTracks().forEach(track => track.stop())
      if (token !== turn) { release(); return }
      cleanup = release
      const recorder = new host.MediaRecorder(stream)
      const chunks = []
      cleanup = () => {
        recorder.onstop = recorder.onerror = recorder.ondataavailable = null
        if (recorder.state !== 'inactive') recorder.stop()
        release()
      }
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      recorder.onerror = () => fail(token, 'Recording failed. Try again when ready.')
      recorder.onstop = () => {
        if (token !== turn) return
        const blob = new Blob(chunks, {type: recorder.mimeType})
        if (!blob.size) return fail(token, 'The recording was empty. Please try again.')
        cancel()
        onReady(blob)
      }
      recorder.start()
      stopCapture = () => { if (recorder.state !== 'inactive') recorder.stop() }
      onState('recording')
    } catch { fail(token, 'Microphone access is unavailable. The previous recording is still saved.') }
  }
  return {unlock, cancel, speak, listen, dictate, record, finish: () => finish?.(), stopDictation: () => finish?.(), stopRecord: () => stopCapture?.(),
    get unlocked() { return unlocked }}
}
