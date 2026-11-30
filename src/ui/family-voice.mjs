import {openDevice} from '../data/database.mjs'
const el = id => document.getElementById(id)
const status = message => { el('status').textContent = message }
let db, epoch, profile, draft, recorder, url
function preview(blob) {
  if (url) URL.revokeObjectURL(url)
  url = URL.createObjectURL(blob)
  el('preview').src = url
}
function select(blob) {
  draft = blob
  preview(blob)
  el('save').disabled = false
  status('Preview your recording before saving.')
}
async function reference(blob) {
  const context = new AudioContext()
  let decoded
  try { decoded = await context.decodeAudioData(await blob.arrayBuffer()) }
  finally { await context.close() }
  if (decoded.duration < 3) throw Error('Record at least three seconds of clear speech.')
  const rate = 24000
  const frames = Math.floor(Math.min(30, decoded.duration) * rate)
  const offline = new OfflineAudioContext(1, frames, rate)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()
  const samples = (await offline.startRendering()).getChannelData(0)
  const buffer = new ArrayBuffer(44 + frames * 2)
  const view = new DataView(buffer)
  const tag = (offset, value) => new Uint8Array(buffer,offset,value.length).set(new TextEncoder().encode(value))
  tag(0,'RIFF'); view.setUint32(4,36 + frames*2,true); tag(8,'WAVE'); tag(12,'fmt ')
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true)
  view.setUint32(24,rate,true); view.setUint32(28,rate*2,true); view.setUint16(32,2,true)
  view.setUint16(34,16,true); tag(36,'data'); view.setUint32(40,frames*2,true)
  for (let i=0; i<frames; i++) view.setInt16(44+i*2, Math.max(-1,Math.min(1,samples[i]))*32767,true)
  return new Promise((resolve,reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([buffer], {type:'audio/wav'}))
  })
}
function showProfile() {
  el('test').disabled = el('remove').disabled = !profile
  el('name').value = profile?.name || ''
  status(profile ? 'Active family voice: ' + profile.name : 'Device voice is active.')
}
async function reload() {
  const previousId = profile?.id
  const {settings} = await db.snapshot()
  epoch = settings.epoch
  const voices = settings.familyVoices || (settings.familyVoice ? [{...settings.familyVoice,id:"original"}] : [])
  profile = settings.familyVoice && voices.find(item => item.id === (settings.familyVoice.id || "original"))
  el("voices").replaceChildren(new Option("Device voice",""),...voices.map(item => new Option(item.name,item.id)))
  el("voices").value = profile?.id || ""
  if (previousId !== profile?.id) {
    const greeting = el('greeting')
    greeting.pause()
    if (greeting.src) URL.revokeObjectURL(greeting.src)
    greeting.removeAttribute('src')
    greeting.load()
    el('consent').checked = false
  }
  showProfile()
}
el("voices").onchange = async () => { try { await db.setFamilyVoice(null,epoch,"select",el("voices").value); await reload() } catch(error) { status(error.message) } }
async function init() {
  const pack = await (await fetch('/content/en.json')).json()
  db = await openDevice(pack.routines)
  await reload()
}
el('file').onchange = event => { if (event.target.files[0]) select(event.target.files[0]) }
el('record').onclick = async () => {
  if (!el('consent').checked) return status('Confirm speaker permission first.')
  el('record').disabled = true
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({audio:true})
    recorder = new MediaRecorder(stream)
    const chunks = []
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop())
      el('stop').disabled = true
      el('record').disabled = false
      select(new Blob(chunks,{type:recorder.mimeType}))
    }
    recorder.start(1000)
    el('stop').disabled = false
    status('Recording. Select Stop recording when finished.')
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop())
    el('record').disabled = false
    status(error.message)
  }
}
el('stop').onclick = () => { if (recorder?.state === 'recording') recorder.stop() }
el('save').onclick = async () => {
  const name = el('name').value.trim()
  if (!name || !el('consent').checked) return status('Enter a speaker name and confirm permission.')
  el('save').disabled = true
  try {
    const next = {name, sample:await reference(draft)}
    await db.setFamilyVoice(next,epoch)
    await reload()
  } catch (error) { el('save').disabled = false; status(error.message) }
}
el('remove').onclick = async () => {
  try {
    await db.setFamilyVoice(null,epoch,"delete",profile.id)
    profile = draft = null
    el('file').value = ''
    if (url) URL.revokeObjectURL(url)
    el('preview').removeAttribute('src')
    el('preview').load()
    el('save').disabled = true
    el('consent').checked = false
    await reload()
  } catch (error) { status(error.message) }
}
el('test').onclick = async () => {
  if (!['localhost','127.0.0.1'].includes(location.hostname)) return status('Generated speech runs on the localhost app.')
  const selected = profile
  el('test').disabled = true
  status('Generating a greeting on this computer…')
  try {
    const response = await fetch('/api/family-speech',{method:'POST',headers:{'Content-Type':'application/json','X-Familiar-Voice':'1'},
      body:JSON.stringify({sample:selected.sample,language:'en',text:'Hello. It is lovely to spend this time together.'})})
    if (!response.ok) throw Error((await response.json()).error)
    const clip = await response.blob()
    if (selected !== profile) return
    const greeting = el("greeting")
    if (greeting.src) URL.revokeObjectURL(greeting.src)
    greeting.src = URL.createObjectURL(clip)
    await greeting.play()
    status('Playing the generated greeting.')
  } catch (error) { status(error.message) }
  finally { el('test').disabled = !profile }
}
init().catch(error => status(error.message))
