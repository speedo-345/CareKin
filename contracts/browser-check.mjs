// Run against the local demo server. All writes use a disposable Chromium profile.
import {spawn} from 'node:child_process'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, dirname, basename, resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const origin = process.argv[2] || 'http://localhost:8000'
if (!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)) throw Error('Use a loopback demo server.')
const profile = await mkdtemp(join(tmpdir(), 'familiar-play-browser-'))
const chrome = spawn(process.env.CHROME_PATH || (process.platform === 'win32' ?
  'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium'), [
  '--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
], {stdio:'ignore', windowsHide:true})
let launchError, ws
chrome.on('error', error => { launchError = error })
async function until(fn, message) {
  const end = Date.now() + 20000
  let last
  do {
    if (launchError || chrome.exitCode !== null) throw launchError || Error('Browser exited ' + chrome.exitCode)
    try { const result = await fn(); if (result) return result } catch (error) { last = error }
    await delay(100)
  } while (Date.now() < end)
  throw Error(message, {cause:last})
}
try {
  const port = await until(async () => (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0], 'Browser startup timed out')
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
  ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve,reject) => { ws.onopen = resolve; ws.onerror = reject })
  let seq = 0
  const requests = new Map()
  ws.onmessage = e => {
    const data = JSON.parse(e.data)
    if (data.method === 'Runtime.exceptionThrown') console.error(data.params.exceptionDetails.exception?.description)
    if (requests.has(data.id)) { requests.get(data.id)(data); requests.delete(data.id) }
  }
  function call(method, params = {}) {
    const id = ++seq
    return new Promise((resolve,reject) => {
      const timeout = setTimeout(() => reject(Error(method + ' timed out')), 20000)
      requests.set(id, msg => { clearTimeout(timeout); msg.error ? reject(Error(msg.error.message)) : resolve(msg.result) })
      ws.send(JSON.stringify({id,method,params}))
    })
  }
  async function run(expression) {
    const reply = await call('Runtime.evaluate', {expression, awaitPromise:true, returnByValue:true, userGesture:true})
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text)
    return reply.result.value
  }
  const screen = name => until(() => run('!!document.querySelector(\'[data-screen="' + name + '"]\')'), 'Expected ' + name)
  const button = id => run('document.querySelector(\'[data-focus-id="' + id + '"]\').click()')
  const readyButton = id => until(() => run('!!document.querySelector(\'[data-focus-id="' + id + '"]:not(:disabled)\')'), 'Missing action ' + id)
  await call('Runtime.enable')
  await call('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true})
  const navigation = await call('Page.navigate', {url:origin})
  if (navigation.errorText) throw Error(navigation.errorText)
  try { await screen('home') } catch (error) { console.error(await run('document.body.innerText.slice(0,500)')); throw error }
  await until(() => run('!!navigator.serviceWorker.controller'), 'Offline shell did not take control')
  console.log('PASS · clean launch and offline cache installation')
  if (process.argv.includes('--assistant')) {
    await run(`window.SpeechRecognition = class {
      processLocally = true
      start() { window.testMic = this }
      abort() {}
    }
    window.hear = words => testMic.onresult({results:[Object.assign([{transcript:words, confidence:1}], {isFinal:true})]})
    document.querySelector('#assistant-dictate').click()
    hear('first sentence')
    window.oldResult = testMic.onresult
    window.oldMic = testMic
    testMic.onend()`)
    await until(() => run('testMic !== oldMic'), 'Listening did not resume after natural pause')
    await run("hear('second sentence')")
    await run("document.querySelector('#assistant-stop').click(); oldResult({results:[]})")
    assert.equal(await run("document.querySelector('#assistant-transcript').textContent"), 'first sentence second sentence')
    await run("document.querySelector('#assistant-start').click(); testMic.onerror({error:'language-not-supported'})")
    assert.equal(await run("document.querySelector('#assistant-online-option').hidden"), false)
    assert.equal(await run('testMic.processLocally'), true)
    await run("document.querySelector('#assistant-online').click()")
    assert.equal(await run('testMic.processLocally'), false)
    await run("hear('Hey, I wanna play games')")
    await until(() => run("document.body.innerText.includes('Which game would you like to play?')"), 'Spoken game request did not open the game picker')
    await until(() => run('typeof testMic.onresult === "function"'), 'Assistant did not resume at the game picker')
    await run("hear('play this activity')")
    await screen('round')
    await until(() => run('typeof testMic.onresult === "function"'), 'Assistant did not follow navigation')
    await run("hear('pause')")
    await screen('paused')
    await run("hear('Stop')")
    assert.equal(await run("document.querySelector('#assistant-status').textContent"), 'Assistant stopped.')
    await run("document.querySelector('#assistant-start').click()")
    assert.equal(await run('testMic.processLocally'), true)
    await run("document.querySelector('#assistant-stop').click()")
    await button('action:START_LISTEN')
    assert.equal(await run('testMic.lang'), 'en-IN')
    assert.equal(await run('testMic.processLocally'), true)
    await run("testMic.onerror({error:'language-not-supported'})")
    await readyButton('action:ENABLE_SPEECH')
    await button('action:ENABLE_SPEECH')
    assert.equal(await run('testMic.processLocally'), false)
    await run("hear('resume')")
    await button('action:FINISH_SPEAKING')
    await screen('round')
    await button('action:START_LISTEN')
    assert.equal(await run('testMic.processLocally'), false)
    await call('Page.reload')
    await screen('home')
    console.log('PASS · simulated dictation recovery, transcript, wake, navigation, consecutive command and stop')
  }
  if (process.argv.includes('--family-profile')) {
    await call('Page.navigate', {url:origin + '/src/ui/family-voice.html'})
    await until(() => run("document.querySelector('#status')?.textContent.includes('Device voice')"), 'Voice setup failed')
    await run("document.querySelector('#record').click()")
    assert.match(await run("document.querySelector('#status').textContent"), /permission/)
    await run("document.querySelector('#name').value='Test speaker'; document.querySelector('#consent').click(); document.querySelector('#record').click()")
    await until(() => run("!document.querySelector('#stop').disabled"), 'Microphone failed')
    await delay(4200)
    await run("document.querySelector('#stop').click()")
    await until(() => run("!document.querySelector('#save').disabled"), 'Recording failed')
    await run("document.querySelector('#save').click()")
    await until(() => run("document.querySelector('#status').textContent.includes('Active family voice')"), 'Save failed')
    await call('Page.reload')
    await until(() => run("document.querySelector('#name')?.value === 'Test speaker'"), 'Saved voice missing')
    if (process.argv.includes('--generate')) {
      await run("document.querySelector('#test').click()")
      // A cold local model can take several minutes to start on a laptop.
      const deadline = Date.now() + 245000
      let heard = false
      while (Date.now() < deadline) {
        heard = await run("document.querySelector('#greeting').played.length > 0")
        if (heard) break
        const status = await run("document.querySelector('#status').textContent")
        if (!/Generating|Playing/.test(status)) throw Error(status)
        await delay(400)
      }
      assert.ok(heard, 'Generated audio failed to play')
      console.log('PASS · browser decoded and played the XTTS greeting')
    }
    await run(`(async () => {
      const {openDevice} = await import('/src/data/database.mjs')
      const pack = await (await fetch('/content/en.json')).json()
      const db = await openDevice(pack.routines)
      try {
        const {settings} = await db.snapshot()
        await db.setFamilyVoice({...settings.familyVoice, name:'Second speaker'},settings.epoch)
      } finally { db.close() }
    })()`)
    await call('Page.reload')
    await until(() => run("document.querySelector('#name')?.value === 'Second speaker'"), 'Second voice missing')
    await run("const selector=document.querySelector('#voices'); selector.selectedIndex=1; selector.dispatchEvent(new Event('change'))")
    await until(() => run("document.querySelector('#status').textContent.includes('Test speaker')"), 'Voice switch failed')
    await run("document.querySelector('#remove').click()")
    await until(() => run("document.querySelector('#status').textContent.includes('Second speaker')"), 'Remaining voice missing')
    await run("document.querySelector('#remove').click()")
    await until(() => run("document.querySelector('#status').textContent.includes('Device voice')"), 'Delete failed')
    console.log('PASS · consent, microphone recording, local voice enrollment, reload and deletion')
  } else if (process.argv.includes('--report-print')) {
    await button('action:OPEN_SETUP')
    await screen('caregiver')
    await run("document.querySelector('#fp-tab-report').click()")
    await until(() => run("!!document.querySelector('.fp-report-panel')?.offsetWidth"), 'Report missing')
    await call('Emulation.setEmulatedMedia',{media:'print'})
    assert.equal(await run("getComputedStyle(document.querySelector('.fp-report-panel .report-note-editor')).display"),'none')
    const pdf = await call('Page.printToPDF',{printBackground:true,preferCSSPageSize:true})
    assert.ok(Buffer.from(pdf.data,'base64').subarray(0,5).equals(Buffer.from('%PDF-')))
    console.log('PASS · doctor report renders and prints to PDF')
  } else if (process.argv.includes('--games')) {
    const {checkGameButtons} = await import('./game-buttons.mjs')
    await checkGameButtons({run,call,screen,button,until})
  } else {
  const mobileHome = await run(`(() => {
    const nav = document.querySelector('.fp-side-nav');
    const links = Array.from(document.querySelectorAll('.fp-nav-link'));
    const recent = links.find(l => l.getAttribute('href') === '#recent');
    const games = links.find(l => l.getAttribute('href') === '#games');
    recent?.click();
    const recentActive = recent?.classList.contains('fp-nav-link--active') && recent?.getAttribute('aria-current') === 'location';
    games?.click();
    const gamesActive = games?.classList.contains('fp-nav-link--active') && games?.getAttribute('aria-current') === 'location';
    const minBtnHeight = Math.min(...Array.from(document.querySelectorAll('.fp-btn, .fp-nav-link')).map(el => el.getBoundingClientRect().height));
    return {
      fits360: document.documentElement.scrollWidth <= 360,
      navFits: !!nav && nav.scrollWidth <= nav.clientWidth,
      navCount: links.length,
      recentActive,
      gamesActive,
      minBtnHeight,
      hasSosStrip: !!document.querySelector('[data-focus-id="action:SOS"]'),
      hasHomeVoiceSetup: !!document.querySelector('[data-focus-id="action:OPEN_VOICES"]'),
      hasSequenceGame: document.querySelector('[data-focus-id="action:PLAY_SEQUENCE"]')?.textContent.trim() === 'Play sequence game'
    };
  })()`)
  assert.equal(mobileHome.fits360, true, 'Home must fit a 360 CSS pixel viewport')
  assert.equal(mobileHome.navFits, true, 'Mobile navigation must not overflow horizontally')
  assert.equal(mobileHome.navCount, 3)
  assert.equal(mobileHome.recentActive, true, 'Mobile Recent activity link should activate')
  assert.equal(mobileHome.gamesActive, true, 'Mobile Play games link should activate')
  assert.ok(mobileHome.minBtnHeight >= 48, 'Mobile home touch targets must be at least 48 CSS px')
  assert.equal(mobileHome.hasSosStrip, false, 'SOS strip must not be rendered on home')
  assert.equal(mobileHome.hasHomeVoiceSetup, false, 'Voice setup must be caregiver-only')
  assert.equal(mobileHome.hasSequenceGame, true, 'What comes next? should replace Garden moments')
  console.log('PASS · 360px home layout, mobile navigation, sequence card and 48px touch targets')
  const storeCheck = await run(`(async () => {
    const {openDevice} = await import('./src/data/database.mjs')
    const {slotsFor} = await import('./src/core/routine.mjs')
    const seeds = (await (await fetch('./content/en.json')).json()).routines
    const options = {name:'independent-contract-check'}
    let db = await openDevice(seeds, options)
    const config = (await db.snapshot()).settings
    const slot = slotsFor(seeds[0])[0]
    const clip = {...slot, epoch:config.epoch, speakerLabel:'Test speaker', consent:true, previewed:true, blob:new Blob(['first'])}
    await db.saveClip(clip)
    let failed = false
    try { await db.saveClip({...clip, blob:new Blob(['replacement']), invalid:() => {}}) } catch { failed = true }
    db.close()
    db = await openDevice(seeds, options)
    const kept = await (await db.snapshot()).clips[0].blob.text()
    await db.saveRoutine({...seeds[0], invitation:'Changed invitation'})
    const detached = !(await db.snapshot()).clips.length
    await db.saveSchedule({enabled:true, routineId:seeds[0].id, localTime:'23:55'})
    const now = new Date(2026,0,7,23,55)
    const offers = (await Promise.all([db.claim(now, {}),db.claim(now,{})])).filter(Boolean)
    await db.respond(offers[0], true, now)
    db.close()
    db = await openDevice(seeds, options)
    const held = !await db.claim(new Date(2026,0,8,0,4),{})
    const woke = !!await db.claim(new Date(2026,0,8,0,5),{})
    const sameDay = !await db.claim(new Date(2026,0,8,0,5),{})
    await db.clear()
    const empty = !(await db.snapshot()).clips.length
    db.close()
    return [failed, kept, detached, offers.length, held, woke, sameDay, empty]
  })()`)
  assert.deepEqual(storeCheck, [true,'first',true,1,true,true,true,true])
  console.log('PASS · IndexedDB rollback, stale wording, atomic claim, midnight snooze and reopen')
  await button('action:OPEN_SETUP')
  await screen('caregiver')
  await button('tab:setup')
  await run(`const name = document.querySelector('#fp-routine-title'); name.value = 'My balcony garden';
    name.dispatchEvent(new Event('input'));
    let remove; while (remove = [...document.querySelectorAll('button')].filter(b => b.textContent === 'Remove round').at(-1)) remove.click()`)
  await button('action:TOGGLE_PREVIEW')
  await button('caregiver:save-new')
  await screen('home')
  await button('action:OPEN_SETUP')
  await screen('caregiver')
  await button('tab:setup')
  assert.equal(await run("document.querySelector('#fp-routine-title').value"), 'My balcony garden')
  await run(`document.querySelector('#fp-speaker-label').value='Fixture speaker';
    document.querySelector('#fp-speaker-label').dispatchEvent(new Event('input'));
    document.querySelector('#fp-voice-consent').click()`)
  const recordIds = await run(`Array.from(document.querySelectorAll('[data-focus-id^="clip:record:"]'), e => e.dataset.focusId.slice(12))`)
  assert.ok(recordIds.length >= 2)
  for (const slot of recordIds.slice(0,2)) {
    await button('clip:record:' + slot)
    await readyButton('clip:stop:' + slot)
    await delay(900)
    await button('clip:stop:' + slot)
    await readyButton('clip:preview:' + slot)
    await button('clip:preview:' + slot)
    await readyButton('clip:save:' + slot)
    await button('clip:save:' + slot)
    await until(() => run("document.querySelector('.fp-notice-banner')?.textContent.includes('approved')"), 'Clip approval did not persist')
  }
  await button('caregiver:voice-pref')
  await until(() => run(`document.querySelector('[data-focus-id="caregiver:voice-pref"]').checked`), 'Voice preference did not save')
  await button('tab:schedule')
  await run(`document.querySelector('#fp-schedule-enabled').click();
    const activity = document.querySelector('#fp-schedule-routine'); activity.value = document.querySelector('#fp-routine-select').value;
    activity.dispatchEvent(new Event('change'));
    const field = document.querySelector('#fp-schedule-time'); field.value = '00:00';
    field.dispatchEvent(new Event('input')); field.dispatchEvent(new Event('change'))`)
  await button('action:SAVE_SCHEDULE')
  await until(() => run("document.querySelector('.fp-notice-banner')?.textContent.includes('Reminder saved')"), 'Schedule did not save')
  console.log('PASS · synthetic microphone capture, preview, approval and reminder setup')
  await call('Network.enable')
  await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  await call('Page.reload')
  await screen('invitation')
  await call('Page.reload')
  await screen('invitation')
  await run(`window.clipPlayCount = 0; const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('blob:')) window.clipPlayCount++; return play.call(this) }`)
  await button('action:REPEAT')
  await until(() => run('window.clipPlayCount === 1'), 'Offline invitation did not play its approved recording')
  await button('action:PLAY')
  await screen('round')
  await button('action:HINT')
  await until(() => run('!!document.querySelector(".fp-choice--highlighted")'), 'Hint did not appear')
  assert.ok(await run('window.clipPlayCount >= 2'))
  await until(() => run('document.querySelectorAll(".fp-choice img").length === 2 && [...document.querySelectorAll(".fp-choice img")].every(img => img.complete && img.naturalWidth > 0)'), 'Both choice pictures must load offline')
  assert.ok(await run('document.documentElement.scrollWidth <= 360'), 'Round must fit a 360 CSS pixel viewport')
  await run('document.querySelector(".fp-choice--highlighted").click()')
  await screen('summary')
  await call('Page.reload')
  await screen('home')
  await button('action:OPEN_SETUP')
  await screen('caregiver')
  assert.equal(await run(`(async () => {
    const {openDevice} = await import('./src/data/database.mjs')
    const db = await openDevice((await (await fetch('./content/en.json')).json()).routines)
    const data = await db.snapshot()
    db.close()
    return data.summaries.length
  })()`),1)
  console.log('PASS · disconnected reload, pictured choice, hint, summary and persistence')
  await button('tab:setup')
  await button('action:DELETE_PROFILE')
  await until(() => run("document.querySelector('.fp-notice-banner')?.textContent.includes('deleted')"), 'Voice profile deletion failed')
  await call('Page.reload')
  await screen('home')
  await button('action:OPEN_SETUP')
  await screen('caregiver')
  await button('tab:setup')
  assert.equal(await run(`document.querySelectorAll('[data-focus-id^="clip:preview:"]:not(:disabled)').length`),0)
  console.log('PASS · deleted voice profile stays deleted after offline reload')
  await button('action:CLEAR_DATA')
  await until(() => run('!!document.querySelector(\'[data-focus-id="action:CONFIRM_CLEAR"]\')'), 'Missing confirm control')
  await button('action:CONFIRM_CLEAR')
  await screen('home')
  console.log('PASS · confirmed deletion while offline')
  await button('action:OPEN_FAMILY')
  await screen('familySetup')
  for (const name of ['Anita','Dev','Mina']) {
    await run(`(async () => {
      const form = document.querySelector('form')
      form.querySelector('input').value = ${JSON.stringify(name)}
      const canvas = document.createElement('canvas')
      const blob = await new Promise(done => canvas.toBlob(done))
      const data = new DataTransfer()
      data.items.add(new File([blob], 'synthetic.png', {type:'image/png'}))
      const input = form.querySelector('[type=file]')
      input.files = data.files
      await input.onchange()
      form.requestSubmit()
    })()`)
    await until(() => run(`document.body.innerText.includes(${JSON.stringify('Edit ' + name)})`), 'Missing saved person ' + name)
  }
  await call('Page.reload')
  await screen('home')
  for (let index = 0; index < 5; index++) {
    await button(index ? 'action:PLAY' : 'action:PLAY_FAMILY')
    try { await screen('round') } catch (error) {
      console.error('Family round', index + 1, await run('document.body.innerText.slice(0,600)'))
      throw error
    }
    await until(() => run("document.querySelector('.fp-photo-preview-img')?.naturalWidth > 0"), 'Missing round photo')
    if (index === 2 || index === 3) {
      assert.equal(await run("document.querySelectorAll('[data-focus-id^=\"choice:\"]').length"),3)
      await button('action:HINT')
      await until(() => run("!!document.querySelector('button.fp-choice--highlighted')"), 'Hint missing')
    } else {
      assert.equal(await run("document.querySelectorAll('[data-focus-id^=\"choice:\"]').length"),2)
    }
    const picked = await run(`(() => {
      const prompt = document.querySelector('#fp-round-prompt').textContent
      const initial = /starts with (.)/u.exec(prompt)?.[1]
      const choices = Array.from(document.querySelectorAll('[data-focus-id^="choice:"]'))
      const choice = initial ? choices.find(c => c.textContent.trim().startsWith(initial)) : document.querySelector('button.fp-choice--highlighted')
      choice.click()
      return !!choice
    })()`)
    assert.ok(picked)
    await screen('summary')
  }
  await call('Page.reload')
  await screen('home')
  assert.deepEqual(await run(`(async () => {
    const {openDevice} = await import('./src/data/database.mjs')
    const seeds = (await (await fetch('./content/en.json')).json()).routines
    const db = await openDevice(seeds)
    try {
      const {summaries} = await db.snapshot()
      return summaries.filter(s => s.gameId === 'family-photos').sort((a,b) => a.endedAt - b.endedAt).map(s => s.result)
    } finally { db.close() }
  })()`), ['independent','independent','assisted','assisted','independent'])
  console.log('PASS · family photos, offline reload, five persisted results and difficulty moving up and down')
  }
} finally {
  ws?.close()
  chrome.kill()
  if (chrome.pid && chrome.exitCode === null) await Promise.race([new Promise(r => chrome.once('exit',r)),delay(2000)])
  if (dirname(resolve(profile)) === resolve(tmpdir()) && basename(profile).startsWith('familiar-play-browser-'))
    await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200})
}
