import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'

let worker, idleTimer
export function generateSpeech(request, signal) {
  clearTimeout(idleTimer)
  if (!worker) {
    const child = spawn(process.env.FAMILIAR_XTTS_PYTHON || 'python',
      [fileURLToPath(new URL('family_voice.py',import.meta.url)), '--serve'],
      {windowsHide:true, stdio:['pipe','pipe','inherit']})
    child.stdin.on('error', () => {})
    worker = {child, lines:createInterface({input:child.stdout})}
    child.once('close', () => { if (worker?.child === child) worker = null })
  }
  const current = worker
  return new Promise((resolve,reject) => {
    function cleanup() {
      clearTimeout(timer)
      current.lines.off('line',receive)
      current.child.off('close',stop)
      current.child.off('error',stop)
      signal.removeEventListener('abort',stop)
    }
    function stop() {
      cleanup()
      if (worker === current) worker = null
      current.child.kill()
      reject(Error('Local voice generation stopped.'))
    }
    function receive(line) {
      cleanup()
      idleTimer = setTimeout(() => {
        current.child.kill()
        if (worker === current) worker = null
      },300000)
      try {
        const result = JSON.parse(line)
        if (!result.audio) throw Error('Local model failed to generate audio.')
        resolve(Buffer.from(result.audio,'base64'))
      } catch (error) { reject(error) }
    }
    const timer = setTimeout(stop,240000)
    current.lines.once('line',receive)
    current.child.once('close',stop)
    current.child.once('error',stop)
    signal.addEventListener('abort',stop,{once:true})
    if (signal.aborted) return stop()
    current.child.stdin.write(JSON.stringify(request)+'\n')
  })
}
