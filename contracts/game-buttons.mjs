import assert from 'node:assert/strict'

export async function checkGameButtons({run,call,screen,button,until}) {
  const click = label => run(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === ${JSON.stringify(label)}).click()`)

  // Verify SOS strip is hidden and Whose voice? setup is not exposed on Elder Home
  assert.equal(await run("!!document.querySelector('[data-focus-id=\"action:OPEN_VOICES\"]')"), false, 'Elder home must not expose voice setup')
  assert.equal(await run("!!document.querySelector('[data-focus-id=\"action:SOS\"]')"), false, 'SOS strip must stay hidden')

  // Whose voice? setup is accessed from Caregiver space
  await button('action:OPEN_SETUP')
  await screen('caregiver')
  await button('tab:setup')
  await button('action:OPEN_VOICES')
  await screen('voiceSetup')
  await click('Elder home')
  await screen('home')

  await button('action:OPEN_FAMILY')
  await screen('familySetup')
  await click('Elder home')
  await screen('home')

  await run(`(async () => {
    const {openDevice} = await import('./src/data/database.mjs')
    const pack = await (await fetch('./content/en.json')).json()
    const db = await openDevice(pack.routines)
    try {
      const {settings} = await db.snapshot()
      const photo = document.createElement('canvas').toDataURL('image/jpeg')
      const bytes = Uint8Array.from(atob('UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA'), c=>c.charCodeAt(0))
      for (const name of ['Anita','Dev']) {
        await db.savePerson({name,photo},settings.epoch)
        await db.saveClip({id:'voice/'+name,routineId:'family-voices',epoch:settings.epoch,locale:'en',caption:'Hello',
          speakerLabel:name,consent:true,previewed:true,blob:new Blob([bytes],{type:'audio/wav'})})
      }
    } finally {db.close()}
  })()`)
  await call('Page.reload')
  await until(() => run("document.querySelector('[data-focus-id=\"action:PLAY_VOICE\"]')?.textContent.trim() === 'Play voice game'"),'Saved voices missing')
  await until(() => run("document.querySelector('[data-focus-id=\"action:PLAY_FAMILY\"]')?.textContent.trim() === 'Play photo game'"),'Saved family photos missing')

  const games = [
    ['What comes next?', 'action:PLAY_SEQUENCE', 'Play sequence game'],
    ['Who’s this?', 'action:PLAY_FAMILY', 'Play photo game'],
    ['Little everyday tasks', 'action:PLAY_TASK', 'Start a task'],
    ['Whose voice?', 'action:PLAY_VOICE', 'Play voice game']
  ]
  for (const [title, actionId, label] of games) {
    assert.equal(
      await run(`document.querySelector('[data-focus-id="' + ${JSON.stringify(actionId)} + '"]')?.textContent.trim()`),
      label,
      `Missing ${title} button (${label})`
    )
    await button(actionId)
    await screen('round')
    assert.ok(await run("document.querySelectorAll('[data-focus-id^=\"choice:\"]').length >= 2"))
    await button('action:END')
    await screen('summary')
    await button('action:HOME')
    await screen('home')
    console.log('PASS · ' + title + ' opens from home and returns through summary')
  }
}
