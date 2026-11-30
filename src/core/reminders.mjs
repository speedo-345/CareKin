const pad = value => String(value).padStart(2, '0')
export function localDay(date) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}
export function validSchedule(schedule) {
  return typeof schedule?.enabled === 'boolean' && /^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.localTime)
}

// The caller claims the returned ledger inside the same transaction as the read.
export function dueInvitation(schedule, ledger, now, {busy = false, visible = true, unlocked = false} = {}) {
  if (!schedule?.enabled || busy || !visible) return null
  const day = localDay(now)
  const time = pad(now.getHours()) + ':' + pad(now.getMinutes())
  if (ledger?.day === day && ledger.status !== 'snoozed') return null
  const snooze = ledger?.status === 'snoozed' && ledger.until
  if (snooze && now.getTime() < snooze) return null
  // A snooze crossing midnight is still yesterday's invitation.
  const isSnooze = snooze && (ledger.day === day || (localDay(new Date(snooze)) === day && time < schedule.localTime))
  if (!isSnooze && time < schedule.localTime) return null
  return {ledger: {day: isSnooze ? ledger.day : day, status: 'offered'},
    audible: unlocked && (isSnooze ? now.getTime() - snooze < 60000 : time === schedule.localTime)}
}
export function snoozeInvitation(day, now) {
  return {day, status: 'snoozed', until: now.getTime() + 600000}
}
