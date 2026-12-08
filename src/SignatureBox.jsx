import { useLayoutEffect, useRef, useState } from 'react'
import { resizeSignature, sizeForSignature } from './annotations'

const handles = {
  nw: 'top left', n: 'top edge', ne: 'top right', e: 'right edge',
  se: 'bottom right', s: 'bottom edge', sw: 'bottom left', w: 'left edge',
}
const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function SignatureBox({ signature, index, viewport, points, interactive, selected, onSelect, onPageSelect,
  onChange, onDelete, onDeselect }) {
  const [draft, setDraft] = useState(null)
  const gesture = useRef(null)
  const control = useRef(null)
  const displayed = { ...signature, ...draft }
  const [x, y] = viewport.convertToViewportPoint(displayed.x, displayed.y)
  const angle = viewport.rotation - signature.angle
  const { width, height } = sizeForSignature(displayed)

  useLayoutEffect(() => {
    if (selected) control.current?.focus({ preventScroll: true })
  }, [selected])

  function moved(dx, dy) {
    const [left, top] = viewport.convertToViewportPoint(signature.x, signature.y)
    const [x, y] = viewport.convertToPdfPoint(left + dx, top + dy)
    return { x, y }
  }

  function start(event, handle) {
    if (event.button !== 0 || !event.isPrimary) return
    if (!handle && (event.ctrlKey || event.metaKey || event.shiftKey)) return
    event.preventDefault()
    event.stopPropagation()
    onSelect()
    control.current.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { x: event.clientX, y: event.clientY, handle, changes: null }
  }

  function drag(event) {
    const start = gesture.current
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.changes && Math.hypot(dx, dy) < 2) return
    const radians = angle * Math.PI / 180
    start.changes = start.handle ? resizeSignature(signature, start.handle,
      (dx * Math.cos(radians) + dy * Math.sin(radians)) / points,
      (dy * Math.cos(radians) - dx * Math.sin(radians)) / points, event.shiftKey) : moved(dx, dy)
    setDraft(start.changes)
  }

  function finish(commit) {
    const changes = gesture.current?.changes
    gesture.current = null
    setDraft(null)
    if (commit && changes) onChange(changes)
  }

  return (
    <div className={`placed-signature${selected ? ' selected' : ''}`}
      style={{ left: x, top: y, width: width * points, height: height * points, transform: `rotate(${angle}deg)` }}
      onPointerMove={drag} onPointerUp={(event) => { if (gesture.current) { drag(event); finish(true) } }}
      onPointerCancel={() => finish(false)} onLostPointerCapture={() => finish(false)}>
      <img src={signature.png} alt="" draggable={false} />
      {interactive && <button ref={control} type="button" className="signature-selection"
        aria-label={`Select signature ${index + 1}`} aria-pressed={selected}
        onPointerDown={(event) => start(event)}
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey) onPageSelect(event)
          else onSelect()
        }}
        onKeyDown={(event) => {
          if (!selected) return
          if (event.key === 'Escape') { finish(false); onDeselect(); return }
          if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault()
            onDelete()
          } else if (direction[event.key] && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault()
            const [dx, dy] = direction[event.key]
            const step = (event.shiftKey ? 10 : 1) * points
            onChange(moved(dx * step, dy * step))
          }
        }} />}
      {interactive && selected && Object.entries(handles).map(([handle, name]) => (
        <span key={handle} className={`signature-handle handle-${handle}`} title={`Resize ${name}`}
          onPointerDown={(event) => start(event, handle)} />
      ))}
    </div>
  )
}
