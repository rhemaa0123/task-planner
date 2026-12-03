import React, { useState } from 'react'
import { DIFFICULTY_LEVELS, difficultyLabel } from '../../utils'

// Three dots filled up to the level. Read-only: the projects list shows a
// plain task's difficulty with these; hovering names the level in a pill.
export function DifficultyDots({ level, className = '' }) {
  if (!level) return null
  const label = difficultyLabel(level)
  return (
    <span className={`diff-dots static ${className}`} aria-label={`Difficulty: ${label}`}>
      {DIFFICULTY_LEVELS.map(d => (
        <i key={d.level} className={`diff-dot ${d.level <= level ? 'on' : ''}`} aria-hidden="true" />
      ))}
      <span className="diff-tip" aria-hidden="true">{label}</span>
    </span>
  )
}

// The same dots as buttons, for the schedule dialog. The pill names whichever
// dot is under the cursor - what a click would set - so the levels can be read
// off without clicking through them. Clicking the level already set clears it.
export function DifficultyPicker({ value, onChange, disabled, className = '' }) {
  const [hover, setHover] = useState(null)
  return (
    <span
      className={`diff-dots pick ${className}`}
      role="radiogroup"
      aria-label="Difficulty"
      onMouseLeave={() => setHover(null)}
    >
      {DIFFICULTY_LEVELS.map(d => (
        <button
          key={d.level}
          type="button"
          role="radio"
          aria-checked={d.level === value}
          aria-label={d.label}
          className={`diff-dot ${value && d.level <= value ? 'on' : ''} ${hover && d.level <= hover ? 'preview' : ''}`}
          disabled={disabled}
          onMouseEnter={() => setHover(d.level)}
          onFocus={() => setHover(d.level)}
          onBlur={() => setHover(null)}
          onClick={() => onChange(d.level === value ? null : d.level)}
        />
      ))}
      <span className={`diff-tip ${hover ? 'show' : ''}`} aria-hidden="true">
        {hover === value && value ? `${difficultyLabel(hover)} · clear` : difficultyLabel(hover)}
      </span>
    </span>
  )
}
