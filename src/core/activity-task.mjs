import {localDay} from './reminders.mjs'

export const taskGame = 'zz-find-or-do'

const responses = [
  {id: 'task-done', label: 'Done', aliases: ['finished the task', 'I did it', 'done']},
  {id: 'task-help', label: 'Help me', aliases: ['I need help', 'help me']}
]

export const taskTemplate = {
  id: taskGame,
  title: 'Find It or Do It',
  locale: 'en',
  invitation: 'It is time for your activity. Shall we start?',
  rounds: [{
    id: 'household-task',
    prompt: 'Find your glasses and place them nearby.',
    hint: 'Try looking where you usually keep your glasses.',
    targetId: 'task-done',
    choices: responses
  }]
}

const HH_MM_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const TASK_ID_RE = /^[a-zA-Z0-9_-]+$/

export function normalizeAssignedTasks(tasks = []) {
  if (!Array.isArray(tasks)) return []
  return tasks.map((task, idx) => {
    const id = TASK_ID_RE.test(String(task?.id || '')) ? String(task.id) : `task-${idx + 1}`
    const title = String(task?.title || '').trim()
    const prompt = String(task?.prompt || task?.instruction || '').trim()
    const hint = String(task?.hint || '').trim() || 'Take your time — ask your caregiver if you need a hand.'
    const scheduledTime = String(task?.scheduledTime || '09:00').trim()
    const reminderEnabled = Boolean(task?.reminderEnabled)
    const voiceMessage = String(task?.voiceMessage || '').trim()
    if (!title || !prompt) {
      throw Error(`Task ${idx + 1}: enter both a task name and instructions for the player.`)
    }
    if (reminderEnabled && !HH_MM_RE.test(scheduledTime)) {
      throw Error(`Task "${title}": choose a valid reminder time (HH:MM).`)
    }
    return {
      id,
      title,
      prompt,
      hint,
      scheduledTime: HH_MM_RE.test(scheduledTime) ? scheduledTime : '09:00',
      reminderEnabled,
      voiceMessage: voiceMessage || `Hello, it is time for your task: ${title}. ${prompt}`
    }
  })
}

export function prepareTask(routine, level = 0, assignedTasks = [], focusTaskId = null) {
  const validTasks = Array.isArray(assignedTasks)
    ? assignedTasks.filter(t => t && t.title && t.prompt)
    : []
  let sourceRounds
  let title = routine?.title || taskTemplate.title
  let invitation = routine?.invitation || taskTemplate.invitation
  if (validTasks.length > 0) {
    const chosen = focusTaskId
      ? validTasks.filter(t => t.id === focusTaskId)
      : validTasks.slice(0, Math.min(validTasks.length, level + 1))
    const list = chosen.length ? chosen : [validTasks[0]]
    title = list.length === 1 ? list[0].title : 'Today’s everyday tasks'
    invitation = list[0].voiceMessage || `It is time for ${list[0].title}.`
    sourceRounds = list.map(t => ({
      id: t.id,
      prompt: `${t.title}: ${t.prompt}`,
      hint: t.hint || 'Take your time with this task.',
      voiceMessage: t.voiceMessage || '',
      scheduledTime: t.scheduledTime || ''
    }))
  } else {
    sourceRounds = (routine?.rounds || taskTemplate.rounds).slice(0, level + 1)
  }

  return {
    ...(routine || taskTemplate),
    id: taskGame,
    title,
    invitation,
    startWithHints: false,
    rounds: sourceRounds.map(step => ({
      ...step,
      choices: responses,
      targetId: 'task-done',
      prompt: [
        step.prompt,
        level === 0 ? step.hint : '',
        'Say Done when you finish, or Help me for a clue.'
      ].filter(Boolean).join(' ')
    }))
  }
}

export function dueTaskReminder(assignedTasks = [], taskLedger = {}, now = new Date(), {busy = false, visible = true} = {}) {
  if (busy || !visible || !Array.isArray(assignedTasks) || assignedTasks.length === 0) return null
  const day = localDay(now)
  const pad = v => String(v).padStart(2, '0')
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`

  for (const task of assignedTasks) {
    if (!task?.reminderEnabled || !HH_MM_RE.test(task.scheduledTime || '')) continue
    const entry = taskLedger?.[task.id]
    if (entry?.day === day && entry.status !== 'snoozed') continue
    const snoozeUntil = entry?.status === 'snoozed' ? entry.until : 0
    if (snoozeUntil && now.getTime() < snoozeUntil) continue
    const isSnooze = Boolean(snoozeUntil && (entry.day === day || (localDay(new Date(snoozeUntil)) === day && time < task.scheduledTime)))
    if (!isSnooze && time < task.scheduledTime) continue
    return {
      task,
      ledgerEntry: {day: isSnooze ? entry.day : day, status: 'offered'},
      audible: true
    }
  }
  return null
}
