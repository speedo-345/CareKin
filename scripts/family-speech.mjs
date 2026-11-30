import {generateSpeech} from './voice-worker.mjs'

let busy = false
export async function familySpeech(req, res) {
  const fail = (status, error) => {
    if (res.destroyed) return
    res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify({error}))
  }
  const host = req.headers.host || ''
  if (req.method !== 'POST' || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      req.headers.origin !== 'http://' + host || req.headers['x-familiar-voice'] !== '1')
    return fail(403, 'Open voice setup on localhost.')
  if (!process.env.FAMILIAR_XTTS_MODEL) return fail(503, 'Install the local XTTS model and set FAMILIAR_XTTS_MODEL on the server.')
  if (busy) return fail(429, 'The family voice is speaking. Try again.')
  busy = true
  try {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 2200000) return fail(413, 'The reference sample is too large.')
      chunks.push(chunk)
    }
    const {text, language, sample} = JSON.parse(Buffer.concat(chunks))
    if (typeof text !== 'string' || !text.trim() || text.length > 2500 || language !== 'en' ||
        typeof sample !== 'string' || !sample.startsWith('UklGR')) return fail(400, 'Invalid voice request.')
    const controller = new AbortController()
    const stop = () => controller.abort()
    res.once('close', stop)
    try {
      const audio = await generateSpeech({text,language,sample},controller.signal)
      if (!res.destroyed) { res.writeHead(200, {'Content-Type':'audio/wav','Cache-Control':'no-store'}); res.end(audio) }
    } catch { fail(503, 'Local voice generation failed. Check the server log and try again.') }
    finally { res.off('close',stop) }
  } catch { fail(400, 'Local voice generation failed.') }
  finally { busy = false }
}
