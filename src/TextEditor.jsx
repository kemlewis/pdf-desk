import { useLayoutEffect, useRef } from 'react'
import { textBoxInset, textFonts } from './text-layout'

export function TextEditor({ annotation, viewport, points, onChange, onSave, onClose }) {
  const field = useRef(null)
  const initialValue = useRef(annotation.draft.value)
  const style = annotation.draft
  const [x, y] = viewport.convertToViewportPoint(annotation.x, annotation.y)
  const angle = viewport.rotation - annotation.angle
  const baseline = (annotation.size ?? 18) * .85 * points

  useLayoutEffect(() => {
    field.current.textContent = initialValue.current
    field.current.focus({ preventScroll: true })
  }, [])

  return (
    <div className="inline-text-editor" aria-label="Text box"
      style={{ left: x, top: y, transform: `rotate(${angle}deg) translateY(${-baseline}px)`,
        width: (Number(style.boxWidth) || 24) * points, height: (Number(style.boxHeight) || 18) * points }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') { event.preventDefault(); onClose() }
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); onSave() }
      }}>
      <div className="text-box-content"
        style={{ justifyContent: { top: 'start', middle: 'safe center', bottom: 'safe end' }[style.vertical],
          padding: textBoxInset(style) * points,
          backgroundColor: style.fill ?? undefined,
          boxShadow: style.border ? `inset 0 0 0 ${(Number(style.borderWidth) || 1) * points}px ${style.border}` : undefined }}>
        <div ref={field} role="textbox" aria-label="Page text" aria-multiline="true" data-placeholder="Type here"
          contentEditable="plaintext-only" spellCheck={false} onInput={(event) => onChange('value', event.currentTarget.innerText)}
          style={{ color: style.color, fontFamily: textFonts[style.family].css, fontSize: (Number(style.size) || 18) * points,
            fontWeight: style.bold ? 'bold' : 'normal', fontStyle: style.italic ? 'italic' : 'normal',
            textAlign: style.align, lineHeight: Number(style.lineSpacing) || 1.2 }} />
      </div>
    </div>
  )
}
