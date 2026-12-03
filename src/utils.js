export function addDays(date, days) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

// Local calendar date — toISOString() would shift a day in UTC-negative zones,
// which must match the YYYY-MM-DD values coming from <input type="date">
export function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function startOfWeek(date = new Date()) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  return new Date(d.setDate(diff))
}

export function formatWeekRange(startDate) {
  const end = addDays(startDate, 6)
  // day: 'numeric' alone drops the leading zero on the 1st-9th - every other
  // date in the app pads to two digits, so this one falls in line
  const format = (d) =>
    `${d.toLocaleDateString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2, '0')}`
  return `${format(startDate)} - ${format(end)}`
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function weekLabel(startDate) {
  const current = startOfWeek()
  const target = startOfWeek(startDate)
  // rounded because a DST boundary makes the span an hour short or long
  const weeks = Math.round((target - current) / WEEK_MS)

  if (weeks === 0) return 'This week'
  if (weeks === -1) return 'Last week'
  if (weeks === 1) return 'Next week'
  if (weeks < 0) return `${-weeks} weeks ago`
  return `In ${weeks} weeks`
}

// The line under the progress bar. Mon and Sun have their own words; the days
// between count down to Sunday, today included. Read off the device's clock,
// so it turns over at local midnight. Other weeks say where they stand.
const DAY_MS = 24 * 60 * 60 * 1000
const COUNTDOWN_WORDS = [
  'Week starts! - Start fresh',
  'be calm and clear',
  'keep going',
  'stay strong',
  'thrusting all the way',
  'step on the gas pedal!!',
  'Last but not least - Sabbath btw...',
]
export function weekCountdown(weekStart, now = new Date()) {
  const start = startOfWeek(weekStart)
  const weeks = Math.round((start - startOfWeek(now)) / WEEK_MS)
  if (weeks > 0) {
    const today = new Date(now)
    today.setHours(0, 0, 0, 0)
    const days = Math.round((start - today) / DAY_MS)
    return days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`
  }
  if (weeks < 0) return 'Week over - not ended yet'

  const i = (now.getDay() + 6) % 7 // Mon = 0 … Sun = 6
  if (i === 0 || i === 6) return COUNTDOWN_WORDS[i]
  return `${7 - i} days left - ${COUNTDOWN_WORDS[i]}`
}

// "2026-09-09" -> "Wed Sep 09" - weekday first, so a deadline reads as a day
// you can picture rather than a number to look up. Set in caps by its style.
export function formatDeadline(iso) {
  if (!iso) return ''
  const [y, m, d] = String(iso).split('-').map(Number)
  if (!y || !m || !d) return ''
  const date = new Date(y, m - 1, d)
  const wd = date.toLocaleDateString('en-US', { weekday: 'short' })
  const mo = date.toLocaleDateString('en-US', { month: 'short' })
  return `${wd} ${mo} ${String(d).padStart(2, '0')}`
}

// Whole weeks from one Monday to another, signed - rounded because a DST
// boundary makes the span an hour short or long
export function weeksBetween(fromIso, toIso) {
  return Math.round((fromISODate(toIso) - fromISODate(fromIso)) / WEEK_MS)
}

// "2026-09-07" -> "Sep 07 – Sep 13", the shape the weeks list uses
export function formatWeekTitle(weekStartIso) {
  const start = fromISODate(weekStartIso)
  const end = addDays(start, 6)
  const f = (dt) =>
    `${dt.toLocaleDateString('en-US', { month: 'short' })} ${String(dt.getDate()).padStart(2, '0')}`
  return `${f(start)} – ${f(end)}`
}

// "2026-09-06" -> "Sep 06"
export function formatShortDate(iso) {
  if (!iso) return ''
  const dt = fromISODate(iso)
  return `${dt.toLocaleDateString('en-US', { month: 'short' })} ${String(dt.getDate()).padStart(2, '0')}`
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Capital initials, Mon-first. Tue/Thu and Sat/Sun share a letter by convention.
export const DAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

// The seven dates of a given week, each tagged with its initial and full name
export function weekDayList(weekStartIso) {
  const start = fromISODate(weekStartIso)
  return DAY_INITIALS.map((initial, i) => ({
    i,
    initial,
    short: WEEKDAYS[i],
    name: DAY_NAMES[i],
    date: toISODate(addDays(start, i)),
  }))
}

/* ---- Difficulty ---- */

// Belongs to whatever is actually scheduled: a task's own when it stands
// alone, each subtask's once it is split (the task's is then ignored, and
// kept for if the subtasks go again). Anything not rated - new work, and
// everything from before difficulty existed - is Easy.
export const DIFFICULTY_LEVELS = [
  { level: 1, label: 'Easy' },
  { level: 2, label: 'Medium' },
  { level: 3, label: 'Hard' },
]

export function difficultyOf(unit) {
  const n = Number(unit?.difficulty)
  return Number.isInteger(n) && n >= 1 && n <= DIFFICULTY_LEVELS.length ? n : 1
}

export const difficultyLabel = (level) => DIFFICULTY_LEVELS.find((d) => d.level === level)?.label || 'Easy'

// What one unit of work counts for in a progress bar
export const unitWeight = difficultyOf

/* ---- Progress ---- */

// A task with subtasks is as done as its subtasks are; one without is a single
// unit. These are plain counts - the difficulty weight is applied in rollUp().
export function taskProgress(task) {
  const subs = task?.subtasks || []
  if (!subs.length) return { done: task?.completed ? 1 : 0, total: 1 }
  return { done: subs.filter((s) => s.completed).length, total: subs.length }
}

// The row badge: "2/4" subtasks
export function subtaskTally(task) {
  const subs = task?.subtasks || []
  return { done: subs.filter((s) => s.completed).length, total: subs.length }
}

// `done`/`total` stay head-counts (the "3/5" text); `pct` is weighted - each
// unit counts for its own difficulty (a subtask's, or a plain task's), so a
// Hard one counts triple. With nothing rated pct is the plain ratio.
export function rollUp(tasks) {
  let done = 0
  let total = 0
  let wDone = 0
  let wTotal = 0
  const count = (unit) => {
    const w = unitWeight(unit)
    total++
    wTotal += w
    if (unit.completed) { done++; wDone += w }
  }
  for (const t of tasks || []) {
    const subs = t?.subtasks || []
    if (subs.length) subs.forEach(count)
    else if (t) count(t)
  }
  return { done, total, wDone, wTotal, pct: wTotal === 0 ? 0 : Math.round((wDone / wTotal) * 100) }
}

// Two tallies as one - the plan's units and the pop-ups beside them, which
// count the same as any other unit of work. A tally without weights (pop-ups)
// weighs 1 per unit.
export function addTally(a, b) {
  const done = (a?.done || 0) + (b?.done || 0)
  const total = (a?.total || 0) + (b?.total || 0)
  const wDone = (a?.wDone ?? a?.done ?? 0) + (b?.wDone ?? b?.done ?? 0)
  const wTotal = (a?.wTotal ?? a?.total ?? 0) + (b?.wTotal ?? b?.total ?? 0)
  return { done, total, wDone, wTotal, pct: wTotal === 0 ? 0 : Math.round((wDone / wTotal) * 100) }
}

// Units of work per weekday for one week's projects - a subtask lands on its own
// day, a task with no subtasks on its day_date, and unscheduled work on none.
// Pop-ups, when given, land on their own day like any other unit.
export function dayLoad(weekStartIso, projects, popups = null, horizon = null) {
  const days = weekDayList(weekStartIso).map((d) => ({ ...d, total: 0, done: 0 }))
  const byDate = new Map(days.map((d) => [d.date, d]))
  const bump = (iso, completed) => {
    const slot = byDate.get(iso)
    if (!slot) return
    slot.total++
    if (completed) slot.done++
  }
  for (const p of projects || []) {
    for (const t of p.tasks || []) {
      const subs = t.subtasks || []
      if (subs.length) subs.forEach((s) => bump(s.day_date, s.completed))
      else bump(t.day_date, t.completed)
    }
  }
  if (popups) {
    for (const d of days) {
      for (const r of popupsOn(popups, d.date, horizon)) {
        if (isCounted(r)) bump(d.date, r.completed)
      }
    }
  }
  return days
}

// Earliest scheduled day, so a task's own day_date keeps following its subtasks
export function earliestDay(subtasks) {
  const days = (subtasks || []).map((s) => s.day_date).filter(Boolean).sort()
  return days[0] ?? null
}

/* ---- Order ---- */

// Whether finished work sinks to the foot of its list. Off since Dec 2026, by
// request: a ticked row stays exactly where it is - in the projects list, the
// week's days, Home and the pop-ups alike. Every list still goes through
// sinkCompleted(), so turning this back on restores sinking everywhere at once.
const SINK_DONE = false

// Finished work sinks. A stable partition: whatever is still open keeps its
// place and its order, the done follow in the order they were already in - so
// unticking a box puts a row back exactly where it came from rather than
// leaving it stranded at the end. With SINK_DONE off it is the list as it
// stands - still a new array, since `reorderTasks` splices what it returns.
export function sinkCompleted(items, isDone = (it) => !!it?.completed) {
  if (!SINK_DONE) return [...(items || [])]
  const open = []
  const done = []
  for (const it of items || []) (isDone(it) ? done : open).push(it)
  return [...open, ...done]
}

// Everything currently ticked, as one string. It changes when a box is ticked
// or unticked and at no other time - not when work is added, renamed,
// rescheduled or dragged (the ids are sorted, so their order cannot move it) -
// which is exactly when a row has a new slot to travel to.
export function completionKey(projects) {
  const done = []
  for (const p of projects || []) {
    for (const t of p.tasks || []) {
      if (t.completed) done.push(`t${t.id}`)
      for (const s of t.subtasks || []) if (s.completed) done.push(`s${s.id}`)
    }
  }
  return done.sort().join(',')
}

/* ---- Plan codes (copy / paste a week's plan) ---- */

const PLAN_FORMAT = 'taskplanner.week.v1'
const DAY_CODES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

// Parses a YYYY-MM-DD as local midnight; `new Date(iso)` alone reads as UTC and
// lands on the previous day west of Greenwich
export function fromISODate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number)
  return new Date(y, m - 1, d)
}

const newId = () =>
  crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)

const dayIndex = (code) => {
  const i = DAY_CODES.indexOf(String(code || '').toLowerCase())
  return i === -1 ? null : i
}

// The schedule travels as a weekday name, not a date, so a Tuesday task lands
// on Tuesday whichever week it is pasted into
const dayCodeFor = (iso, weekStart) => {
  if (!iso) return null
  const offset = Math.round((fromISODate(iso) - weekStart) / 86400000)
  return offset >= 0 && offset <= 6 ? DAY_CODES[offset] : null
}

export function encodePlan(weekStartIso, projects) {
  const start = fromISODate(weekStartIso)
  return JSON.stringify(
    {
      format: PLAN_FORMAT,
      weekStart: weekStartIso,
      projects: projects.map((p) => ({
        id: p.id ? String(p.id) : newId(),
        name: p.name || '',
        deadline: p.deadline || null,
        tasks: (p.tasks || []).map((t) => ({
          id: t.id ? String(t.id) : newId(),
          name: t.title || '',
          isDone: !!t.completed,
          assignedDay: dayCodeFor(t.day_date, start),
          note: t.note || '',
          difficulty: difficultyOf(t),
          subtasks: (t.subtasks || []).map((s) => ({
            id: s.id ? String(s.id) : newId(),
            description: s.title || '',
            isDone: !!s.completed,
            assignedDay: dayCodeFor(s.day_date, start),
            difficulty: difficultyOf(s),
          })),
        })),
      })),
    },
    null,
    2,
  )
}

// Subtasks stay nested. Each carries its own weekday, so a task spread over
// Mon/Wed/Fri lands on Mon/Wed/Fri of whichever week it is pasted into. A
// subtask with no day of its own falls back to the task's.
const readTasks = (rawTasks) =>
  (Array.isArray(rawTasks) ? rawTasks : [])
    .filter((t) => t && typeof t === 'object')
    .map((t) => {
      const ownDay = dayIndex(t.assignedDay)
      return {
        title: typeof t.name === 'string' ? t.name : '',
        dayOffset: ownDay,
        completed: !!t.isDone,
        note: typeof t.note === 'string' ? t.note : '',
        // Codes from before difficulty existed have none, and read as Easy
        difficulty: difficultyOf(t),
        subtasks: (Array.isArray(t.subtasks) ? t.subtasks : [])
          .filter((s) => s && typeof s === 'object')
          .map((s) => ({
            title:
              typeof s.description === 'string' ? s.description
              : typeof s.name === 'string' ? s.name
              : '',
            dayOffset: dayIndex(s.assignedDay) ?? ownDay,
            completed: !!s.isDone,
            difficulty: difficultyOf(s),
          })),
      }
    })

export function decodePlan(code) {
  const text = String(code || '').trim()
  if (!text) return null

  let data
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }

  if (!data || typeof data !== 'object') return null
  if (!String(data.format || '').startsWith('taskplanner.week.')) return null
  if (!ISO_DATE.test(String(data.weekStart))) return null
  if (!Array.isArray(data.projects)) return null

  const projects = data.projects
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({
      name: typeof p.name === 'string' ? p.name : '',
      deadline: ISO_DATE.test(String(p.deadline)) ? p.deadline : null,
      tasks: readTasks(p.tasks),
    }))

  return {
    weekStart: data.weekStart,
    projects,
    projectCount: projects.length,
    taskCount: projects.reduce((n, p) => n + p.tasks.length, 0),
  }
}

// Re-anchors a decoded plan onto a target week: task days follow the week, and
// deadlines shift by the same number of weeks so they keep their lead time
export function materializePlan(plan, targetWeekIso) {
  const target = fromISODate(targetWeekIso)
  const weeks = Math.round((target - fromISODate(plan.weekStart)) / WEEK_MS)

  const dateAt = (offset) => (offset === null || offset === undefined ? null : toISODate(addDays(target, offset)))

  return plan.projects.map((p) => ({
    name: p.name,
    deadline: p.deadline ? toISODate(addDays(fromISODate(p.deadline), weeks * 7)) : null,
    tasks: p.tasks.map((t) => {
      const subtasks = t.subtasks.map((s) => ({
        title: s.title,
        day_date: dateAt(s.dayOffset),
        completed: s.completed,
        difficulty: difficultyOf(s),
      }))
      return {
        title: t.title,
        note: t.note,
        difficulty: difficultyOf(t),
        // Subtasks own the schedule once there are any
        day_date: earliestDay(subtasks) ?? dateAt(t.dayOffset),
        completed: t.completed,
        subtasks,
      }
    }),
  }))
}


/* ---- Months and years ---- */

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
export const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3))

// "2026-10" - the key the monthly page stores a month's tasks under.
// Month is 1-12 here and everywhere else in this file; only the Date
// constructor speaks 0-11, and it is fed `month - 1` at every call site.
export function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function parseMonthKey(key) {
  const [y, m] = String(key).split('-').map(Number)
  return { year: y, month: m }
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate()
}

// Step a {year, month} pair by whole months, wrapping the year
export function shiftMonth(year, month, by) {
  const m0 = year * 12 + (month - 1) + by
  return { year: Math.floor(m0 / 12), month: (m0 % 12) + 1 }
}

export function formatMonthLabel(year, month) {
  return `${MONTH_NAMES[month - 1]} ${year}`
}

// The seven boxes the yearly and monthly pages are built from, in the order
// they were asked for. `key` is what the stores hold, `name` what is printed.
export const CATEGORIES = [
  { key: 'spirituality', name: 'Spirituality' },
  { key: 'career', name: 'Career' },
  { key: 'growth', name: 'Personal Growth' },
  { key: 'relationships', name: 'Relationships' },
  { key: 'finance', name: 'Finance' },
  { key: 'health', name: 'Health' },
  { key: 'relaxation', name: 'Relaxation' },
]

// A category's colour, handed to an element as two custom properties: `--cat`
// (stripes, dots, its name in a dialog) and `--cat-soft` (a quiet tint behind
// its name). The values are theme tokens, `--cat-<key>` in style.css, so the
// theme decides the shade - deeper on cream, paler on graphite.
export const catVars = (key) => ({
  '--cat': `var(--cat-${key})`,
  '--cat-soft': `var(--cat-${key}-soft)`,
})

// Where a calendar year stands today: day N of 365 (366 in a leap year), Jan
// 1 being day 1, and how many days are left after today. A year not begun yet
// says how far off it is; one gone by is simply over.
export function yearProgress(year, now = new Date()) {
  const total = daysInMonth(year, 2) === 29 ? 366 : 365
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const day = Math.round((today - new Date(year, 0, 1)) / DAY_MS) + 1
  if (day < 1) return { state: 'ahead', day: 0, total, left: total, startsIn: 1 - day, pct: 0 }
  if (day > total) return { state: 'over', day: total, total, left: 0, pct: 100 }
  return { state: 'now', day, total, left: total - day, pct: Math.round((day / total) * 100) }
}

/* ---- Birthdays ---- */

// A birthday is stored as its calendar parts, not an ISO date: the year is
// optional (an age is a nice-to-have, a date in the ring is not), and a date
// string with a placeholder year would be a lie the sort could trip over.
//
// The next time this day comes round, counting today as zero. That one choice
// is the whole behaviour the page is asked for: on the morning of a birthday
// it reads 0 and sorts to the very top; the day after, the next occurrence is
// a year out, so the same row falls to the bottom on its own. Nothing is
// written, nothing resets - the countdown is recomputed from the clock, and
// `useToday()` re-renders it at local midnight.
export function nextBirthday(entry, now = new Date()) {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const { month, day, year } = entry || {}
  if (!month || !day) return null

  const on = (y) => {
    // Feb 29 in a common year is kept inside February rather than rolling
    // into March, which is what the Date constructor would do with it
    const d = Math.min(day, daysInMonth(y, month))
    return new Date(y, month - 1, d)
  }

  let when = on(today.getFullYear())
  if (when < today) when = on(today.getFullYear() + 1)

  return {
    date: when,
    iso: toISODate(when),
    days: Math.round((when - today) / DAY_MS),
    // The age they reach on that date - null when the birth year is unknown
    turning: year ? when.getFullYear() - year : null,
  }
}

// "22 Mar" - day first, so a list of them reads as dates rather than numbers
export function formatBirthdayDate(entry) {
  if (!entry?.month || !entry?.day) return ''
  return `${String(entry.day).padStart(2, '0')} ${MONTH_SHORT[entry.month - 1]}`
}

// Closest first, today's included. Each entry carries its own countdown so the
// page sorts and renders off the same computation.
export function sortByNextBirthday(entries, now = new Date()) {
  return (entries || [])
    .map((e) => ({ ...e, next: nextBirthday(e, now) }))
    .filter((e) => e.next)
    .sort((a, b) => a.next.days - b.next.days || a.name.localeCompare(b.name))
}

/* ---- Countdowns ---- */

// A countdown is a one-off, and it is stored as a plain ISO date — which is
// exactly the opposite of a birthday. A birthday is kept as calendar parts
// because it comes round every year and the year it started is optional; a
// countdown happens once, on a date you know, and then it is behind you.
// Whole days from today, so a date later today still reads 0 and not "gone".
export function daysUntil(iso, now = new Date()) {
  if (!iso) return null
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.round((fromISODate(iso) - today) / DAY_MS)
}

// A countdown is over once its day has gone. One dated today still reads
// "Today" and is over at the next local midnight; there is no "ago" - an
// over countdown is not kept (Nov 2026, by request: it used to sink and grey
// until you deleted it).
export const countdownOver = (c, now = new Date()) =>
  Boolean(c?.date) && daysUntil(c.date, now) < 0

// The list without the ones that are over. This is what keeps the stored list
// clean: it filters what is read at load and what arrives from the account,
// and every save of the list goes through it.
export function dropOverCountdowns(list, now = new Date()) {
  return (Array.isArray(list) ? list : []).filter((c) => !countdownOver(c, now))
}

// Soonest first, and only what is still ahead. The panel calls this with the
// clock from `useToday()`, so a row leaves the list at midnight by itself.
export function sortCountdowns(list, now = new Date()) {
  return dropOverCountdowns(list, now)
    .filter((c) => c && c.date)
    .map((c) => ({ ...c, days: daysUntil(c.date, now) }))
    .sort((a, b) => a.days - b.days)
}

/* ---- Academics ----
   An assignment sorts like a countdown and then does one more thing: anything
   submitted sinks, however near its due date, because a thing handed in is no
   longer work. So the list reads open-and-soonest first, then what is overdue
   and still open, then the submitted - which is the order of what you can
   still do something about.

   `done`/`total` come off the checklist. A bare assignment with no checklist
   is one unit, the same reading `taskProgress` gives a task with no subtasks,
   so the two cannot disagree about what "finished" means. */
export function assignmentProgress(assignment) {
  const list = assignment?.checklist || []
  if (!list.length) return { done: assignment?.status === 'submitted' ? 1 : 0, total: 1 }
  return { done: list.filter((i) => i.done).length, total: list.length }
}

export function sortAssignments(list, now = new Date()) {
  return (list || [])
    .filter(Boolean)
    .map((a) => ({
      ...a,
      days: daysUntil(a.due, now),
      progress: assignmentProgress(a),
    }))
    .sort((a, b) => {
      // Handed in is handed in - it goes below everything still open
      const aDone = a.status === 'submitted'
      const bDone = b.status === 'submitted'
      if (aDone !== bDone) return aDone ? 1 : -1

      // No due date is not "due today" - it sits after everything dated,
      // rather than claiming the top of the list
      const aNo = a.days == null
      const bNo = b.days == null
      if (aNo !== bNo) return aNo ? 1 : -1
      if (aNo) return 0

      const aPast = a.days < 0
      const bPast = b.days < 0
      if (aPast !== bPast) return aPast ? 1 : -1
      return aPast ? b.days - a.days : a.days - b.days
    })
}

// The terms in use, newest-looking first. Terms are strings a person typed, so
// there is no date to sort on - but academic terms are nearly always written
// with their year in them, so a plain reverse sort puts the current one on top
// far more often than not, and the selector remembers the choice anyway.
export function termsOf(courses) {
  const seen = []
  for (const c of courses || []) {
    const t = (c?.term || '').trim()
    if (t && !seen.includes(t)) seen.push(t)
  }
  return seen.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
}

// "in 3 days" / "Today" / "4 days ago" - the same words the countdown panel
// uses, so a due date and a countdown never read differently for one gap
export function dueWords(days) {
  if (days == null) return 'no date'
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days < 0) return `${-days} days ago`
  return `in ${days} days`
}

/* ---- Every deadline, from wherever it came ----
   Three things in this app carry a date someone else set: an academic
   assignment, a project on the weekly board, and a task inside one. They are
   written in three different places and they are the same kind of fact - "this
   is due then" - so the home page reads them as one list.

   This is a read and only a read. Nothing here writes, nothing is copied
   between stores, and no row is a task: the weekly board still owns its
   deadlines and the academics page still owns its own, exactly as the monthly
   and yearly layers refer to the plan without flowing into it. Delete this
   function and nothing breaks but one panel.

   What is left out is as deliberate as what is in:

   - **Anything already answered.** A submitted assignment, a ticked task, a
     project whose every task is done. The deadline was the question and it has
     been dealt with; the pages keep them, this list is what is still owed.
   - **A project with no tasks and no deadline**, which is just a name.
   - **Subtask deadlines**, because there are none. A subtask has a `day_date`,
     which is when you decided to do it - a plan, not a deadline, and the Today
     panel above already draws exactly that.

   Each row says where it came from and links back there, so the panel is a way
   in rather than a fourth place to keep things. */
export function collectDeadlines({ allProjects = [], academics = {} } = {}, now = new Date()) {
  const rows = []

  // ---- Academics ----
  const courses = academics.courses || []
  const byCourse = new Map(courses.map((c) => [String(c.id), c]))
  for (const a of academics.assignments || []) {
    if (!a || !a.due) continue
    if (a.status === 'submitted') continue
    // Orphan-tolerant, as everywhere else that reads this store
    const course = byCourse.get(String(a.courseId))
    if (!course) continue
    rows.push({
      key: `a-${a.id}`,
      kind: 'assignment',
      chip: course.code || course.name || '—',
      colour: course.colour || 1,
      title: a.title || 'Untitled',
      from: '',
      date: a.due,
      time: a.dueTime || '',
      days: daysUntil(a.due, now),
      progress: assignmentProgress(a),
      href: '#/academics',
    })
  }

  // ---- The weekly plan ----
  for (const p of allProjects) {
    const tasks = p.tasks || []

    if (p.deadline) {
      const roll = rollUp(tasks)
      const answered = roll.total > 0 && roll.done === roll.total
      if (!answered) {
        rows.push({
          key: `p-${p.id}`,
          kind: 'project',
          chip: 'PLAN',
          colour: null,
          title: p.name || 'Untitled project',
          from: '',
          date: p.deadline,
          time: '',
          days: daysUntil(p.deadline, now),
          progress: roll.total ? { done: roll.done, total: roll.total } : null,
          href: '#/weekly',
        })
      }
    }

    for (const t of tasks) {
      if (!t || !t.deadline || t.completed) continue
      rows.push({
        key: `t-${t.id}`,
        kind: 'task',
        chip: 'PLAN',
        colour: null,
        title: t.title || 'Untitled task',
        // A task's deadline means little without the project it is under
        from: p.name || '',
        date: t.deadline,
        time: t.deadline_time || '',
        days: daysUntil(t.deadline, now),
        progress: taskProgress(t),
        href: '#/weekly',
      })
    }
  }

  // Soonest first, with what is already past sunk below it, most recent of
  // those first - the same order `sortCountdowns` and `sortAssignments` use, so
  // three lists of dated things in this app can never read differently
  return rows.sort((x, y) => {
    const xPast = x.days < 0
    const yPast = y.days < 0
    if (xPast !== yPast) return xPast ? 1 : -1
    if (x.days !== y.days) return xPast ? y.days - x.days : x.days - y.days
    // A stable tiebreak so two things due the same day do not swap about
    return String(x.title).localeCompare(String(y.title))
  })
}

/* ---- One day's scheduled work ----
   One row per unit landing on `iso`, each stating its own lineage: project
   name, task name, then the subtask's own name. A task never broken into
   subtasks becomes a row with the third line absent. The week grid draws this
   seven times over; the home page draws it for today and tomorrow.

   Hardest first: the rows are ordered by their difficulty, Hard down to
   Easy, and only within a level by project and task order. Pop-ups are not
   here, so they keep their own order. */
export function collectDay(projects, iso) {
  const items = []
  const missed = []

  for (const p of projects) {
    for (const t of p.tasks || []) {
      const subs = t.subtasks || []
      const base = {
        taskId: t.id,
        projectName: p.name || 'Untitled project',
        taskTitle: t.title || 'Untitled task',
        // The week the unit is filed under, which is not always the week its
        // day falls in - moving it on has to know which
        weekStart: p.week_start,
      }

      if (subs.length) {
        for (const s of subs) {
          if (s.day_date === iso) {
            items.push({
              ...base,
              key: `s-${s.id}`,
              subtaskId: s.id,
              subtitle: s.title || '',
              completed: !!s.completed,
              day_date: s.day_date,
              difficulty: difficultyOf(s),
            })
          }
          if ((s.missedDays || []).includes(iso)) {
            missed.push({ ...base, key: `m-${s.id}`, subtaskId: s.id, subtitle: s.title || '', iso })
          }
        }
        continue
      }

      if (t.day_date === iso) {
        items.push({
          ...base,
          key: `t-${t.id}`,
          subtaskId: null,
          subtitle: '',
          completed: !!t.completed,
          day_date: t.day_date,
          difficulty: difficultyOf(t),
        })
      }
      if ((t.missedDays || []).includes(iso)) {
        missed.push({ ...base, key: `m-${t.id}`, subtaskId: null, subtitle: '', iso })
      }
    }
  }
  // Array sort is stable, so a tie keeps the project rank it was collected in
  items.sort((a, b) => b.difficulty - a.difficulty)
  return { items, missed }
}

/* ---- Dragging ----
   Firefox will not start a drag that carries no data, but the payload must
   not be text: a drop that misses every target here - the browser's own tab
   strip, the desktop - is handed to whatever it lands on, and a tab strip
   opens a page for any text it is given ("task:0" became a blank tab). A
   private type is data only this app knows to read, so a drop anywhere else
   is a no-op. Every drag in the app carries this and nothing else. */
export const DRAG_TYPE = 'application/x-task-planner'

/* ---- Pop-ups ----
   The small things a day holds that are not a project's work: brush your
   teeth, fill the water bottle, bring the coffee. A line and a box, filed
   under a date and nothing else - no project, no subtasks, no deadline. They
   are written down so they can leave your head, which is why adding one is a
   line you type into rather than a dialog.

   Two kinds, in one store (`task-planner-popups`):
     days:  { "YYYY-MM-DD": [ { id, text, done } ] }   once, on that day
     daily: [ { id, text, from, until|null, done: [iso], skip: [iso] } ]
   A daily is one record that stands on every day from `from` - through
   `until` when it has been stopped, and never on a day it was skipped. Its
   ticks are kept per day in `done`, so Tuesday's tick is not Wednesday's.

   They count as units of work: a day's tally and a week's progress include
   them. A daily is drawn - and counted - only as far as `popupHorizon()`, or
   one with no end would fill every week from here to forever. */

// How far ahead a daily is drawn: the end of the week you are in, or
// tomorrow when that is further - on a Sunday, tomorrow is next week's Monday
// and planning it still needs its dailies
export function popupHorizon(now = new Date()) {
  const endOfWeek = toISODate(addDays(startOfWeek(now), 6))
  const tomorrow = toISODate(addDays(now, 1))
  return tomorrow > endOfWeek ? tomorrow : endOfWeek
}

export function dailyOn(daily, iso) {
  if (!daily || !daily.from || iso < daily.from) return false
  if (daily.until && iso > daily.until) return false
  return !(daily.skip || []).includes(iso)
}

// One day's pop-ups as rows: the dailies first - the routine the day is built
// on - then the ones written for this day, in the order they were written
export function popupsOn(store, iso, horizon = null) {
  const rows = []
  if (!horizon || iso <= horizon) {
    for (const d of store?.daily || []) {
      if (!dailyOn(d, iso)) continue
      rows.push({
        key: `d-${d.id}`,
        id: d.id,
        iso,
        text: d.text || '',
        completed: (d.done || []).includes(iso),
        daily: true,
      })
    }
  }
  for (const p of store?.days?.[iso] || []) {
    rows.push({ key: `p-${p.id}`, id: p.id, iso, text: p.text || '', completed: !!p.done, daily: false })
  }
  return rows
}

// A pop-up with no words is a row still being typed, not a thing to do: it is
// drawn, so it can be typed into, but it is never counted
export const isCounted = (row) => !!String(row?.text || '').trim()

export function popupTally(store, isos, horizon = null) {
  let done = 0
  let total = 0
  for (const iso of isos || []) {
    for (const r of popupsOn(store, iso, horizon)) {
      if (!isCounted(r)) continue
      total++
      if (r.completed) done++
    }
  }
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) }
}

// The seven days of the week starting `weekStartIso`, as dates
export const weekDates = (weekStartIso) => weekDayList(weekStartIso).map((d) => d.date)

// Every ticked pop-up across some days, as one string - the pop-up half of
// `completionKey`, so a ticked pop-up sinks the way a ticked task does
export function popupCompletionKey(store, isos, horizon = null) {
  const done = []
  for (const iso of isos || []) {
    for (const r of popupsOn(store, iso, horizon)) if (r.completed) done.push(`${iso}:${r.key}`)
  }
  return done.sort().join(',')
}

// "Saturday, 03 October" - the sidebar's own date line
export function formatLongDate(date) {
  const wd = date.toLocaleDateString('en-US', { weekday: 'long' })
  const mo = date.toLocaleDateString('en-US', { month: 'long' })
  return `${wd}, ${String(date.getDate()).padStart(2, '0')} ${mo}`
}
