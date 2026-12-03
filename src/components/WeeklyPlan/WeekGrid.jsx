import React, { useState, useEffect } from 'react'
import { useApp } from '../../context/AppContext'
import {
  toISODate, weekDayList, startOfWeek, sinkCompleted, completionKey, collectDay,
  popupsOn, popupHorizon, popupCompletionKey, isCounted,
} from '../../utils'
import { useSinkFlip } from '../../hooks/useSinkFlip'
import { DashedOutline } from '../Dash'
import { useScrollLock } from '../../hooks/useScrollLock'
import { PopupList } from '../Popups'
import { RepeatIcon } from '../icons'
import { DifficultyDots } from './Difficulty'
import { Check } from '../Check'

// Project deadlines landing in this week, grouped by day. One source for both
// the tab flag and the "Due ·" line, so the two can never disagree. Task
// deadlines are deliberately left out - due is a project-level idea for now.
function dueByDay(projects) {
  const map = new Map()
  for (const p of projects) {
    if (!p.deadline) continue
    const names = map.get(p.deadline) || []
    names.push(p.name || 'Untitled project')
    map.set(p.deadline, names)
  }
  return map
}

const tally = (items) => {
  const done = items.filter(i => i.completed).length
  const total = items.length
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) }
}

// Whether the week opens on one focused day or on all seven at once. A viewing
// preference, so it lives beside the theme rather than in the plan.
const VIEW_KEY = 'task-planner-week-view'
const readView = () => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'all' ? 'all' : 'focus'
  } catch {
    return 'focus'
  }
}

const CalendarIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
    <line x1="16" y1="2" x2="16" y2="6"></line>
    <line x1="8" y1="2" x2="8" y2="6"></line>
    <line x1="3" y1="10" x2="21" y2="10"></line>
    <line x1="12" y1="14" x2="12" y2="18"></line>
    <line x1="10" y1="16" x2="14" y2="16"></line>
  </svg>
)

function MoveDialog({ item, days, todayIso, onMove, onClose }) {
  // Holds the page still underneath; on touch a drag on the backdrop
  // would otherwise scroll the plan away behind the dialog
  useScrollLock()
  const fromDay = days.find(d => d.date === item.day_date)
  const [target, setTarget] = useState(null)
  const [markMissed, setMarkMissed] = useState(true)

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Work only moves forward: past the day it sits on, and never into a day
  // that has already gone by
  const locked = (d) => d.date <= item.day_date || d.date < todayIso

  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <form
        className="modal-card wide"
        onSubmit={e => { e.preventDefault(); if (target) onMove(target, markMissed) }}
      >
        <div className="modal-eyebrow">{item.projectName}</div>
        <h2 className="modal-title">{item.taskTitle}</h2>
        <div className="modal-divider" />

        <div className="field-label">MOVE TO</div>
        <div className="day-toggle-row">
          {days.map(d => (
            <button
              type="button"
              key={d.date}
              className={`day-toggle wide-label ${target === d.date ? 'selected' : ''} ${d.date === item.day_date ? 'from' : ''}`}
              disabled={locked(d)}
              onClick={() => setTarget(d.date)}
              aria-pressed={target === d.date}
            >
              {d.short}
            </button>
          ))}
        </div>

        <label className="missed-check">
          <Check
            checked={markMissed}
            onChange={e => setMarkMissed(e.target.checked)}
          />
          <span>Mark {fromDay ? fromDay.short : 'this day'} as missed</span>
        </label>

        <div className="modal-actions">
          <span style={{ flex: 1 }} />
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!target}>Move</button>
        </div>
      </form>
    </div>
  )
}

// A task spread over several units on one day gets one box, not one per
// unit: the project and task are written once, then each unit keeps its own
// line, checkbox and state. Order follows first appearance.
function groupByTask(items) {
  const groups = []
  const byTask = new Map()
  for (const it of items) {
    let g = byTask.get(it.taskId)
    if (!g) {
      g = { key: `g-${it.taskId}`, taskId: it.taskId, projectName: it.projectName, taskTitle: it.taskTitle, units: [] }
      byTask.set(it.taskId, g)
      groups.push(g)
    }
    g.units.push(it)
  }
  return groups
}

const XIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
)

// One task on one day. Compact (the grid) keeps to the task: one line, one
// box for every unit that day - subtask names wait for focus. Full (the list)
// gives every unit its own line. Overdue work is said by the card's tint
// alone; its calendar button, which opens the move dialog, waits in the head
// for the card's hover (on touch it is always there). A frozen week keeps the
// tint and has no button.
function TaskGroup({ group, todayIso, frozen, compact, cardRef, onToggle, onMove }) {
  const isOverdue = (u) => !u.completed && u.day_date < todayIso
  const { units } = group
  const allDone = units.every(u => u.completed)
  const overdueUnits = units.filter(isOverdue)
  // A grid card folding several subtasks shows the hardest of them - the
  // same level that put it where it is in the day
  const level = Math.max(...units.map(u => u.difficulty))

  // Held in the head beside the dots, so showing it changes no card's height
  const moveBtn = (targets) => (!frozen && targets.length > 0 && (
    <button
      type="button"
      className={`day-card-move ${compact ? '' : 'labelled'}`}
      onClick={() => onMove(targets)}
      title="Overdue - move to a later day"
      aria-label="Overdue - move to a later day"
    >
      <CalendarIcon />
      {!compact && <span>move</span>}
    </button>
  ))

  if (compact) {
    return (
      <div ref={cardRef} className={`day-card ${allDone ? 'done' : ''} ${overdueUnits.length ? 'overdue' : ''}`}>
        <div className={`day-card-line ${allDone ? 'done' : ''}`}>
          <Check
            checked={allDone}
            disabled={frozen}
            onChange={e => onToggle(units, e.target.checked)}
          />
          <div className="day-card-body">
            <div className="day-card-head">
              <span className="day-card-project">{group.projectName}</span>
              <DifficultyDots level={level} />
              {moveBtn(overdueUnits)}
            </div>
            <div className="day-card-task">{group.taskTitle}</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div ref={cardRef} className={`day-card ${allDone ? 'done' : ''} ${overdueUnits.length ? 'overdue' : ''}`}>
      {units.map((u, i) => (
        <div key={u.key} className={`day-card-line ${u.completed ? 'done' : ''}`}>
          <Check
            checked={u.completed}
            disabled={frozen}
            onChange={e => onToggle([u], e.target.checked)}
          />
          <div className="day-card-body">
            {i === 0 && (
              <>
                <div className="day-card-head">
                  <span className="day-card-project">{group.projectName}</span>
                  <DifficultyDots level={level} />
                  {moveBtn(overdueUnits)}
                </div>
                <div className="day-card-task">{group.taskTitle}</div>
              </>
            )}
            {u.subtitle && <div className="day-card-sub">{u.subtitle}</div>}
          </div>
        </div>
      ))}
    </div>
  )
}

// The focused day lists every unit on its own row - project, task, subtask -
// with nothing boxed together; the grid is where a task folds into one card
const perUnit = (items) => items.map(it => ({
  key: it.key, taskId: it.taskId, projectName: it.projectName, taskTitle: it.taskTitle, units: [it],
}))

// Finished work sits at the foot of the day, whichever shape the day is drawn
// in: a card is done once every unit under it is. Missed cards are laid out
// after these and keep the last word.
const sinkDone = (groups) => sinkCompleted(groups, g => g.units.every(u => u.completed))

// A day this work was moved off - kept visible so the week still shows the
// slip. The corner × forgives it, after asking.
function MissedCard({ item, compact, frozen, onClear }) {
  return (
    <div className="day-card missed">
      {/* Only the grid boxes this card - the list lays it flat with the
          native border above, so the extra dashed corner is grid-only */}
      {compact && <DashedOutline r={10} />}
      <div className="day-card-line">
        <span className="missed-mark" aria-hidden="true" />
        <div className="day-card-body">
          <div className="day-card-head">
            <span className="day-card-project">{item.projectName}</span>
          </div>
          <div className="day-card-task">{item.taskTitle}</div>
          {!compact && item.subtitle && <div className="day-card-sub">{item.subtitle}</div>}
          <div className="day-card-foot">
            <span className="day-card-missed">missed</span>
          </div>
        </div>
      </div>
      {!frozen && (
        <button
          type="button"
          className="day-card-clear"
          onClick={() => onClear(item)}
          title="Clear this missed day"
          aria-label="Clear this missed day"
        >
          <XIcon />
        </button>
      )}
    </div>
  )
}

function ClearMissedDialog({ item, dayShort, onClear, onClose }) {
  // Holds the page still underneath; on touch a drag on the backdrop
  // would otherwise scroll the plan away behind the dialog
  useScrollLock()
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal-card wide" role="dialog" aria-label="Clear missed day">
        <div className="modal-eyebrow">{item.projectName}</div>
        <h2 className="modal-title">Clear this missed day?</h2>
        <div className="modal-divider" />

        <p className="modal-copy">
          {dayShort} will no longer count as a missed day for this {item.subtaskId == null ? 'task' : 'subtask'}
        </p>
        <div className="modal-divider" />

        <div className="modal-actions">
          <span style={{ flex: 1 }} />
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={onClear}>Clear</button>
        </div>
      </div>
    </div>
  )
}

// The pop-ups in a day block: one line each, tickable, nothing to edit - like
// the cards above them, the grid is the summary and focus is where you write
function BlockPopups({ rows, frozen, onTick }) {
  return (
    <ul className="day-block-pops">
      {sinkCompleted(rows).map(r => (
        <li key={r.key} className={`day-pop ${r.completed ? 'done' : ''}`}>
          <Check
            checked={r.completed}
            disabled={frozen}
            onChange={e => onTick(r, e.target.checked)}
            aria-label={r.text}
          />
          <span className="day-pop-text">{r.text}</span>
          {r.daily && (
            <span className="day-pop-daily" title="Repeats every day" aria-label="Repeats every day">
              <RepeatIcon />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

export function WeekGrid() {
  const {
    projects, weekStart, setWeekStart, weekEnded, toggleTask, toggleSubtask, moveScheduled, clearMissedDay,
    popups, tickPopup,
  } = useApp()
  const frozen = weekEnded

  const weekStartIso = toISODate(weekStart)
  const days = weekDayList(weekStartIso)
  const todayIso = toISODate(new Date())
  const todayIdx = days.findIndex(d => d.date === todayIso)
  // Each day's pop-ups - dailies only as far as the horizon, so a week far
  // ahead holds only what was written into it
  const horizon = popupHorizon(new Date())
  const perDayPop = days.map(d => popupsOn(popups, d.date, horizon))

  // A week you are not living in opens on its Monday
  const [dayIdx, setDayIdx] = useState(() => (todayIdx === -1 ? 0 : todayIdx))
  useEffect(() => { setDayIdx(todayIdx === -1 ? 0 : todayIdx) }, [weekStartIso])
  // Work in flight: the units being moved (all of one task, one day) and the
  // missed day being cleared
  const [move, setMove] = useState(null)
  const [clearing, setClearing] = useState(null)

  // Ticking a card sends it to the foot of its day - walked down rather than
  // jumped, so what was just crossed out stays in sight. Pop-ups sink the same way.
  const trackCard = useSinkFlip(
    `${completionKey(projects)}|${popupCompletionKey(popups, days.map(d => d.date), horizon)}`,
  )

  const [view, setViewState] = useState(readView)
  const showAll = view === 'all'
  const setView = (next) => {
    setViewState(next)
    try { localStorage.setItem(VIEW_KEY, next) } catch { /* private mode - holds for the session */ }
  }
  // Picking a day out of the grid narrows the week back down to that day
  const focusDay = (i) => {
    setDayIdx(i)
    setView('focus')
  }

  // Units always belong to one task: a task with no subtasks is its own single
  // unit, otherwise every unit is a subtask and they are ticked in one write
  const toggleUnits = (units, completed) => (units[0].subtaskId == null
    ? toggleTask(units[0].taskId, completed)
    : toggleSubtask(units[0].taskId, units.map(u => u.subtaskId), completed))
  const startMove = (units) => setMove({ item: units[0], units })

  // A flag marks a project landing, not which day it happens to be today
  const due = dueByDay(projects)

  const perDay = days.map(d => collectDay(projects, d.date))
  const selIdx = days[dayIdx] ? dayIdx : 0
  const selected = days[selIdx]
  const { items, missed } = perDay[selIdx]
  const pops = perDayPop[selIdx]
  // A day's units are its scheduled work and its pop-ups, counted alike; a
  // pop-up still being typed (no words yet) is not counted
  const unitsOn = (i) => [...perDay[i].items, ...perDayPop[i].filter(isCounted)]
  const counts = tally(unitsOn(selIdx))
  const dueNames = due.get(selected.date) || []
  // Until something is scheduled there is nothing to lay out in the grid; the
  // focused day is always there, since that is where a pop-up is written
  const hasWork = perDay.some(d => d.items.length > 0 || d.missed.length > 0)
    || perDayPop.some(p => p.some(isCounted))

  // From another week this jumps back first; the effect above then lands on today
  const focusToday = (e) => {
    e.preventDefault()
    if (todayIdx === -1) setWeekStart(startOfWeek())
    else setDayIdx(todayIdx)
  }

  return (
    <main className="week-grid-container">
      <div className="grid-header">
        <span className="eyebrow">THIS WEEK</span>
        <div className="header-links" style={{color: 'var(--ink-faint)'}}>
          {showAll ? (
            hasWork ? (
              <span>click any day to focus it</span>
            ) : (
              // The grid has nothing to click, and the focused day is where
              // the first pop-up of an empty week gets written
              <a href="#" onClick={(e) => { e.preventDefault(); setView('focus') }}>focus one day</a>
            )
          ) : (
            <>
              Focusing <b className="focus-day">{selected.short}</b>
              {selected.date === todayIso && ' (today)'}
              {selected.date !== todayIso && <> · <a href="#" onClick={focusToday}>focus today</a></>}
              {' · '}
              <a href="#" onClick={(e) => { e.preventDefault(); setView('all') }}>show all days</a>
            </>
          )}
        </div>
      </div>

      {showAll && !hasWork ? (
        <div className="week-empty dash-box">
          <DashedOutline r={12} />
          <b>Nothing scheduled yet</b>
          <span>Your planned work will show up here</span>
        </div>
      ) : showAll ? (
        <div className="day-grid">
          {days.map((d, i) => {
            const { items: dayItems, missed: dayMissed } = perDay[i]
            const dayPops = perDayPop[i].filter(isCounted)
            const c = tally(unitsOn(i))
            const flagged = due.get(d.date)
            return (
              <section
                key={d.date}
                className={`day-block ${d.date === todayIso ? 'today' : ''}`}
                // The whole block is a target; its own controls keep their clicks
                onClick={(e) => { if (!e.target.closest('button, input, a')) focusDay(i) }}
                title={flagged ? `${d.name} — ${flagged.join(', ')} due` : `Focus ${d.name}`}
              >
                <div className="day-block-head">
                  <span className="day-block-name">{d.short}</span>
                  {c.total > 0 && (
                    <span className={`day-block-count ${c.done === c.total ? 'full' : ''}`}>
                      {c.done}/{c.total}
                    </span>
                  )}
                </div>
                {flagged && <div className="day-block-due">Due · {flagged.join(', ')}</div>}

                {/* Pop-ups first, as in the focused day */}
                {dayPops.length > 0 && <BlockPopups rows={dayPops} frozen={frozen} onTick={tickPopup} />}

                {(dayItems.length > 0 || dayMissed.length > 0) && (
                  <div className="day-block-list">
                    {sinkDone(groupByTask(dayItems)).map(g => (
                      <TaskGroup
                        key={g.key}
                        group={g}
                        cardRef={el => trackCard(`${d.date}:${g.key}`, el)}
                        todayIso={todayIso}
                        frozen={frozen}
                        compact
                        onToggle={toggleUnits}
                        onMove={startMove}
                      />
                    ))}
                    {dayMissed.map(m => (
                      <MissedCard key={m.key} item={m} compact frozen={frozen} onClear={setClearing} />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <>
          <div className="day-tabs">
            {days.map((d, i) => {
              const c = tally(unitsOn(i))
              const flagged = due.get(d.date)
              return (
                <button
                  type="button"
                  key={d.date}
                  className={`day-tab ${i === dayIdx ? 'selected' : ''}`}
                  onClick={() => setDayIdx(i)}
                  title={flagged ? `${d.name} — ${flagged.join(', ')} due` : d.name}
                >
                  <span className="day-tab-label">
                    {d.initial}
                    {flagged && (
                      <svg className="day-tab-flag" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path>
                        <line x1="4" y1="22" x2="4" y2="15"></line>
                      </svg>
                    )}
                  </span>
                  {c.total > 0 && (
                    <span className="day-tab-track">
                      <span className="day-tab-fill" style={{ width: `${c.pct}%` }} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="day-panel">
            <div className="day-panel-head">
              <div className="day-panel-name">{selected.name}{selected.date === todayIso && ' · Today'}</div>
              <div className="day-panel-count">{counts.done} of {counts.total} done</div>
              {dueNames.length > 0 && (
                <div className="day-panel-due">Due · {dueNames.join(', ')}</div>
              )}
            </div>

            {items.length === 0 && missed.length === 0 && pops.length === 0 && (
              <div className="day-panel-empty">Nothing scheduled for {selected.name}.</div>
            )}

            {/* The day's pop-ups come first - asked for, so the small things
                are the first thing seen - then the project work. Keyed by the
                day, so a row half-typed on Monday is not still asking for the
                caret when Tuesday is picked. */}
            <PopupList key={selected.date} iso={selected.date} rows={pops} frozen={frozen} track={trackCard} />

            {(items.length > 0 || missed.length > 0) && (
              <div className="day-panel-list">
                {sinkDone(perUnit(items)).map(g => (
                  <TaskGroup
                    key={g.key}
                    group={g}
                    cardRef={el => trackCard(`${selected.date}:${g.key}`, el)}
                    todayIso={todayIso}
                    frozen={frozen}
                    onToggle={toggleUnits}
                    onMove={startMove}
                  />
                ))}
                {missed.map(m => (
                  <MissedCard key={m.key} item={m} frozen={frozen} onClear={setClearing} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {move && (
        <MoveDialog
          key={move.item.key}
          item={move.item}
          days={days}
          todayIso={todayIso}
          onClose={() => setMove(null)}
          onMove={(toDate, markMissed) => {
            const { item, units } = move
            moveScheduled(item.taskId, item.subtaskId == null ? null : units.map(u => u.subtaskId), toDate, markMissed)
            setMove(null)
          }}
        />
      )}

      {clearing && (
        <ClearMissedDialog
          key={clearing.key}
          item={clearing}
          dayShort={days.find(d => d.date === clearing.iso)?.short || 'This day'}
          onClose={() => setClearing(null)}
          onClear={() => {
            clearMissedDay(clearing.taskId, clearing.subtaskId, clearing.iso)
            setClearing(null)
          }}
        />
      )}
    </main>
  )
}
