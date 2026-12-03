import React from 'react'

/* The app's one checkbox. A real <input> - invisible, laid over the drawing -
   takes the click, the keyboard and the label, so it behaves exactly as a
   native box does. Underneath, one SVG: a rounded box that, when ticked,
   unwinds from its left edge while the tick draws in from the same point, in
   the done green. Unticking runs it back. */
export function Check({ className = '', ...props }) {
  return (
    <span className={`check ${className}`}>
      <input type="checkbox" className="task-check" {...props} />
      <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
        <path d="M1,9 L1,3.5 C1,2 2,1 3.5,1 L14.5,1 C16,1 17,2 17,3.5 L17,14.5 C17,16 16,17 14.5,17 L3.5,17 C2,17 1,16 1,14.5 L1,9 Z" />
        <polyline points="1 9 7 14 15 4" />
      </svg>
    </span>
  )
}
