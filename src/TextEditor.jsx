import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { supportsText } from './pdf'

export function TextEditor({ annotation, viewport, points, onSave, onClose, onMove, onDelete }) {
  const [value, setValue] = useState(annotation.value ?? '')
  const [size, setSize] = useState(annotation.size ?? 18)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const field = useRef(null)
  const mounted = useRef(false)
  const [x, y] = viewport.convertToViewportPoint(annotation.x, annotation.y)
  const angle = viewport.rotation - annotation.angle
  const fontSize = Math.max(1, Number(size || 18) * points)

  useLayoutEffect(() => {
    mounted.current = true
    field.current.focus({ preventScroll: true })
    return () => { mounted.current = false }
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const text = value.trim()
    if (!text) {
      onClose()
      return
    }
    setSaving(true)
    try {
      if (await supportsText(text)) {
        if (mounted.current) onSave({ value: text, size: Number(size) })
      } else if (mounted.current) {
        setError('Use characters supported by the built-in Helvetica font.')
      }
    } catch {
      if (mounted.current) setError('Could not prepare text for export. Try again.')
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  return (
    <form className="inline-text-editor" aria-label="Text box" onSubmit={submit}
      style={{ left: x, top: y, transform: `rotate(${angle}deg) translateY(-${fontSize * .85}px)`, '--text-size': `${fontSize}px`,
        '--text-width': `${Math.max(85, angle % 180 ? viewport.height : viewport.width - x)}px` }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') { event.preventDefault(); onClose() }
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault()
          event.currentTarget.requestSubmit()
        }
      }}>
      <textarea ref={field} aria-label="Page text" placeholder="Type here" rows={Math.min(6, value.split('\n').length)}
        cols={16} wrap="off" maxLength={160} readOnly={saving} value={value}
        onChange={(event) => { setValue(event.target.value); setError('') }} />
      <div className="inline-text-actions">
        <label>Size <input aria-label="Text size (pt)" type="number" min={6} max={96} required value={size}
          disabled={saving} onChange={(event) => setSize(event.target.value)} /></label>
        {annotation.index !== undefined && <>
          <button type="button" className="small-icon" title="Move text" aria-label="Move text" disabled={saving} onClick={onMove}><Icon name="cursor" size={15} /></button>
          <button type="button" className="small-icon" title="Delete text" aria-label="Delete text" disabled={saving} onClick={onDelete}><Icon name="trash" size={15} /></button>
        </>}
        <button type="button" className="small-icon" title="Cancel" aria-label="Cancel text editing" onClick={onClose}><Icon name="close" size={15} /></button>
        <button type="submit" className="button primary" disabled={saving}>Save text</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}
