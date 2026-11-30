const base = self.registration.scope
const prefix = 'familiar-play:' + base + ':'
const version = prefix + '20-online-speech'
const paths = ['index.html','doctor.html','manifest.webmanifest','src/app.mjs','src/core/view.mjs','src/core/routine.mjs','src/core/activity-task.mjs','src/core/sequence-game.mjs','src/core/voice-game.mjs','src/core/sos.mjs',
  'src/core/locales.mjs','src/core/session.mjs','src/core/reminders.mjs','src/audio/turns.mjs','src/audio/assistant.mjs','src/data/database.mjs','src/data/clips.mjs',
  'src/ui/render.mjs','src/ui/strings.mjs','src/ui/components.mjs','src/ui/player-screens.mjs',
  'src/ui/caregiver-screen.mjs','src/ui/caregiver-onboarding.mjs','src/ui/caregiver-whos-this.mjs',
  'src/ui/caregiver-report.mjs','src/ui/caregiver-access.mjs','src/ui/doctor-portal.mjs','src/ui/family-editor.mjs','src/core/family.mjs','src/ui/styles.css','content/en.json']
const entry = new URL('index.html', base).href
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(version)
  await cache.addAll(paths.map(path => new Request(new URL(path, base), {cache: 'reload'})))
  const pack = await (await cache.match(new URL('content/en.json', base))).json()
  const images = pack.routines.flatMap(r => r.rounds.flatMap(round => round.choices.map(c => c.image))).filter(Boolean)
  await cache.addAll([...new Set(images)].map(path => new URL(path, new URL('content/', base))))
  await self.skipWaiting()
})()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== version) await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(base)) return
  const url = new URL(event.request.url)
  if (url.pathname.startsWith('/api/')) return
  const isEntry = event.request.mode === 'navigate' && [base, entry].includes(url.origin + url.pathname)
  event.respondWith((async () => {
    const cache = await caches.open(version)
    return await cache.match(isEntry ? entry : event.request) || fetch(event.request)
  })())
})
