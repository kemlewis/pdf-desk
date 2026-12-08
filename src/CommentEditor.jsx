import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

export function CommentEditor({ annotation, viewport, onSave, onClose, onMove, onDelete }) {
  const [value, setValue] = useState(annotation.value ?? '')
  const field = useRef(null)
  const [x, y] = viewport.convertToViewportPoint(annotation.x, annotation.y)
  const width = Math.min(264, Math.max(190, viewport.width))

  useLayoutEffect(() => { field.current.focus({ preventScroll: true }) }, [])

  return (
    <form className="inline-comment-editor" aria-label="Sticky note"
      style={{ left: Math.max(0, Math.min(x + 12, viewport.width - width)), top: Math.max(0, Math.min(y + 12, viewport.height - 144)), width }}
      onSubmit={(event) => {
        event.preventDefault()
        if (value.trim()) onSave({ value: value.trim() })
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') { event.preventDefault(); onClose() }
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault()
          event.currentTarget.requestSubmit()
        }
      }}>
      <textarea ref={field} aria-label="Comment text" placeholder="Write a comment…" rows={3} maxLength={8000}
        value={value} onChange={(event) => setValue(event.target.value)} />
      <div className="inline-comment-actions">
        {annotation.index !== undefined && <>
          <button type="button" className="small-icon" title="Move comment" aria-label="Move comment" onClick={onMove}><Icon name="cursor" size={15} /></button>
          <button type="button" className="small-icon" title="Delete comment" aria-label="Delete comment" onClick={onDelete}><Icon name="trash" size={15} /></button>
        </>}
        <button type="button" className="small-icon" title="Cancel" aria-label="Cancel comment editing" onClick={onClose}><Icon name="close" size={15} /></button>
        <button type="submit" className="button primary" disabled={!value.trim()}>Save comment</button>
      </div>
    </form>
  )
}
