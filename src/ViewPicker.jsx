import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

const maximum = 4
const options = Array.from({ length: maximum ** 2 }, (_, index) => ({
  columns: index % maximum + 1,
  rows: Math.floor(index / maximum) + 1,
}))

export function ViewPicker({ layout, onChange, onSettings }) {
  const details = useRef(null)
  const summary = useRef(null)
  const [hovered, setHovered] = useState(null)
  const highlighted = hovered ?? layout

  useEffect(() => {
    function closeOutside(event) {
      if (details.current?.open && !details.current.contains(event.target)) details.current.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])

  function close() {
    details.current.open = false
    summary.current.focus()
  }

  function handleKey(event) {
    if (event.key !== 'Escape' || !details.current.open) return
    event.preventDefault()
    event.stopPropagation()
    close()
  }

  return (
    <details className="view-picker" ref={details} onKeyDown={handleKey}
      onToggle={(event) => { if (!event.currentTarget.open) setHovered(null) }}>
      <summary className="small-icon view-picker-trigger" ref={summary} aria-label="Page view" title="Choose page view">
        <Icon name="grid" size={16} /><span>View</span><Icon name="down" size={12} />
      </summary>
      <div className="view-popover">
        <p className="view-picker-label">{highlighted.columns} × {highlighted.rows} page view</p>
        <div className="view-options" role="group" aria-label="Page layouts" onPointerLeave={() => setHovered(null)}>
          {options.map((option) => {
            const { columns, rows } = option
            const selected = layout.columns === columns && layout.rows === rows
            const inRange = columns <= highlighted.columns && rows <= highlighted.rows
            return (
              <button key={`${columns}x${rows}`} type="button" className={inRange ? 'in-range' : ''}
                aria-label={`${columns} × ${rows} page view`} aria-pressed={selected}
                onFocus={() => setHovered(option)} onPointerEnter={() => setHovered(option)}
                onClick={() => { onChange(option); close() }} />
            )
          })}
        </div>
        <button className="view-settings-link" type="button" onClick={() => { close(); onSettings() }}>
          <Icon name="settings" size={16} /> View settings
        </button>
      </div>
    </details>
  )
}
