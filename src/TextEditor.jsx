import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { layoutText, textFonts } from './text-layout'

const alignments = ['left', 'center', 'right', 'justify']
const verticalAlignments = ['top', 'middle', 'bottom']

export function TextEditor({ annotation, viewport, points, onSave, onClose, onMove, onDelete }) {
  const field = useRef(null)
  const mounted = useRef(false)
  const [x, y] = viewport.convertToViewportPoint(annotation.x, annotation.y)
  const angle = viewport.rotation - annotation.angle
  const baseline = (annotation.size ?? 18) * .85 * points
  const [style, setStyle] = useState(() => ({
    family: annotation.family ?? 'Helvetica', size: annotation.size ?? 18,
    bold: annotation.bold ?? false, italic: annotation.italic ?? false, color: annotation.color ?? '#000000',
    align: annotation.align ?? 'left', vertical: annotation.vertical ?? 'top', lineSpacing: annotation.lineSpacing ?? 1.2,
    boxWidth: annotation.boxWidth ?? Math.max(24, Math.min(240, Math.floor((angle % 180 ? viewport.height : viewport.width - x) / points))),
    boxHeight: annotation.boxHeight ?? Math.max(18, Math.min(78, Math.floor((angle % 180 ? viewport.width : viewport.height - y + baseline) / points))),
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useLayoutEffect(() => {
    mounted.current = true
    field.current.textContent = annotation.value ?? ''
    field.current.focus({ preventScroll: true })
    return () => { mounted.current = false }
  }, [annotation])

  function update(key, value) {
    setStyle((previous) => ({ ...previous, [key]: value }))
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const value = field.current.innerText.trim().replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
    if (!value) { onClose(); return }
    if (value.length > 2400) { setError('Use up to 2,400 characters per text box.'); return }
    const formatted = { ...style, value, size: Number(style.size), boxWidth: Number(style.boxWidth),
      boxHeight: Number(style.boxHeight), lineSpacing: Number(style.lineSpacing) }
    setSaving(true)
    try {
      const { textMeasure } = await import('./text-fonts')
      const { fits } = layoutText(formatted, textMeasure(formatted))
      if (!mounted.current) return
      if (!fits) setError('The text exceeds the box. Increase its width or height, or reduce the font size.')
      else onSave(formatted)
    } catch {
      if (mounted.current) setError('The selected PDF font cannot encode one or more characters.')
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  const fontSize = (Number(style.size) || 18) * points
  const width = (Number(style.boxWidth) || 24) * points
  const height = (Number(style.boxHeight) || 18) * points
  const boxGap = Math.max(4, (fontSize * .85) - baseline)
  return (
    <form className="inline-text-editor" aria-label="Text box" onSubmit={submit}
      style={{ left: x, top: y, transform: `rotate(${angle}deg) translateY(${-baseline}px)`,
        '--box-width': `${width}px`, '--box-height': `${height}px`, '--format-width': `${Math.max(230, Math.min(385, viewport.width))}px`,
        '--format-shift': `${Math.max(0, x + Math.min(385, viewport.width) - viewport.width)}px` }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') { event.preventDefault(); onClose() }
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault()
          event.currentTarget.requestSubmit()
        }
      }}>
      <div className="text-box-content" style={{ justifyContent: { top: 'start', middle: 'safe center', bottom: 'safe end' }[style.vertical] }}>
        <div ref={field} role="textbox" aria-label="Page text" aria-multiline="true" data-placeholder="Type here"
          contentEditable={saving ? false : 'plaintext-only'} spellCheck={false} onInput={() => setError('')}
          style={{ color: style.color, fontFamily: textFonts[style.family].css, fontSize, fontWeight: style.bold ? 'bold' : 'normal',
            fontStyle: style.italic ? 'italic' : 'normal', textAlign: style.align, lineHeight: Number(style.lineSpacing) || 1.2 }} />
      </div>
      <fieldset className={`inline-text-actions${y > 140 ? ' text-controls-above' : ''}`} disabled={saving} aria-label="Text formatting"
        style={{ '--format-gap': `${boxGap}px` }}>
        <label>Font <select aria-label="Font" value={style.family} onChange={(event) => update('family', event.target.value)}>
          {Object.entries(textFonts).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Size <input aria-label="Text size (pt)" type="number" min={6} max={96} required value={style.size}
          onChange={(event) => update('size', event.target.value)} /></label>
        <button type="button" className="small-icon text-bold" aria-label="Bold" title="Bold" aria-pressed={style.bold}
          onClick={() => update('bold', !style.bold)}>B</button>
        <button type="button" className="small-icon text-italic" aria-label="Italic" title="Italic" aria-pressed={style.italic}
          onClick={() => update('italic', !style.italic)}>I</button>
        <input type="color" aria-label="Text color" title="Text color" value={style.color} onChange={(event) => update('color', event.target.value)} />
        <label>Align <select aria-label="Horizontal alignment" value={style.align} onChange={(event) => update('align', event.target.value)}>
          {alignments.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </select></label>
        <label>Vertical <select aria-label="Vertical alignment" value={style.vertical} onChange={(event) => update('vertical', event.target.value)}>
          {verticalAlignments.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </select></label>
        <label>Line spacing <input aria-label="Line spacing" type="number" min={1} max={3} step="0.1" required value={style.lineSpacing}
          onChange={(event) => update('lineSpacing', event.target.value)} /></label>
        <label>Width <input aria-label="Text box width (pt)" type="number" min={24} max={14400} required value={style.boxWidth}
          onChange={(event) => update('boxWidth', event.target.value)} /></label>
        <label>Height <input aria-label="Text box height (pt)" type="number" min={18} max={14400} required value={style.boxHeight}
          onChange={(event) => update('boxHeight', event.target.value)} /></label>
        {annotation.index !== undefined && <>
          <button type="button" className="small-icon" title="Move text" aria-label="Move text" onClick={onMove}><Icon name="cursor" size={15} /></button>
          <button type="button" className="small-icon" title="Delete text" aria-label="Delete text" onClick={onDelete}><Icon name="trash" size={15} /></button>
        </>}
        <button type="button" className="small-icon" title="Cancel" aria-label="Cancel text editing" onClick={onClose}><Icon name="close" size={15} /></button>
        <button type="submit" className="button primary">Save text</button>
        {error && <p className="error" role="alert">{error}</p>}
      </fieldset>
    </form>
  )
}
