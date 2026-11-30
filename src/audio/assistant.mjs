import {normalize} from '../core/routine.mjs'

// Only one live recognizer may deliver events. Navigation and playback detach it.
export function foregroundListener({host = globalThis, options, heard, issue}) {
  let current, retry, enabled = false, emptyEnds = 0
  function pause() {
    clearTimeout(retry)
    retry = null
    const rec = current
    current = null
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null
      try { rec.abort() } catch {}
    }
  }
  function stop() { enabled = false; pause() }
  function fail(message, canUseOnline = false) { stop(); issue(message, canUseOnline) }
  function resume() {
    const {ready, locale, cloudConsent} = options()
    if (!enabled || !ready || current || retry) return
    try {
      const Recognition = host.SpeechRecognition || host.webkitSpeechRecognition
      if (!Recognition) return fail('Speech input is unavailable in this browser.')
      const rec = current = new Recognition()
      if (!cloudConsent && !('processLocally' in rec)) return fail('On-device speech is unavailable here. Online speech sends your audio to the browser’s speech service.', true)
      if ('processLocally' in rec) rec.processLocally = !cloudConsent
      rec.lang = locale
      rec.continuous = rec.interimResults = true
      let delivered = 0
      rec.onresult = event => {
        if (current !== rec) return
        while (delivered < event.results.length && event.results[delivered].isFinal) {
          const result = event.results[delivered++][0]
          emptyEnds = 0
          heard(result.transcript.trim(), result.confidence)
          if (current !== rec) return
        }
      }
      rec.onerror = event => {
        if (current !== rec || event.error === 'no-speech') return
        if (!cloudConsent && ['language-not-supported', 'service-not-allowed'].includes(event.error)) {
          return fail('On-device speech is unavailable for this language. Online speech sends your audio to the browser’s speech service.', true)
        }
        fail('Speech input stopped (' + event.error + '). Check microphone access or connection and try again.')
      }
      rec.onend = () => {
        if (current !== rec) return
        current = null
        retry = setTimeout(() => { retry = null; resume() }, Math.min(3000, 150 * 2 ** Math.min(emptyEnds++, 5)))
      }
      rec.start()
    } catch { fail('Microphone could not start. Check permissions and try again.') }
  }
  return {start() { enabled = true; emptyEnds = 0; resume() }, pause, resume, stop}
}

export function wantsGameMenu(words) {
  return /^(?:i (?:wanna|want to|would like to)|i d like to|let s|can (?:i|we)) play (?:a game|games|some games)(?: please)?$/.test(normalize(words))
}

export function afterWake(words, phrase) {
  const text = normalize(words), wake = normalize(phrase)
  if (!wake) return null
  if (wake === 'hey app' && text.startsWith('hey ') && wantsGameMenu(text.slice(4))) return text.slice(4)
  if (text === wake) return ''
  return text.startsWith(wake + ' ') ? text.slice(wake.length + 1) : null
}
