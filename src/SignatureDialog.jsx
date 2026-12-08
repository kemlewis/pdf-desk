import { useEffect, useRef, useState } from 'react'
import SignaturePad from 'signature_pad'
import { Icon } from './Icon'

const modes = ['Type', 'Draw', 'Upload']
const font = '"Segoe Script", "Apple Chancery", "Brush Script MT", cursive'
const supportedImages = /\.(png|jpe?g|webp)$/i

function signatureFromCanvas(canvas, trim = false) {
  let image = canvas
  if (trim) {
    const { width, height } = canvas
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (pixels[(y * width + x) * 4 + 3] === 0) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    if (right === -1) return null
    image = document.createElement('canvas')
    image.width = right - left + 5
    image.height = bottom - top + 5
    image.getContext('2d').drawImage(canvas, -left + 2, -top + 2)
  }
  return { png: image.toDataURL('image/png'), aspect: image.height / image.width }
}

function typedSignature(value) {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 160
  const context = canvas.getContext('2d')
  context.font = `86px ${font}`
  const size = Math.min(86, 902 * 86 / Math.max(1, context.measureText(value).width))
  context.font = `${size}px ${font}`
  context.fillStyle = '#1b2441'
  context.textBaseline = 'middle'
  context.fillText(value, 28, 80)
  return signatureFromCanvas(canvas, true)
}

export function SignatureDialog({ dialogRef, annotation, onSave, onClose }) {
  const [mode, setMode] = useState(annotation ? 'Current image' : 'Type')
  const [value, setValue] = useState('')
  const [keep, setKeep] = useState(Boolean(annotation))
  const [label, setLabel] = useState(annotation?.label ?? '')
  const [upload, setUpload] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const canvas = useRef(null)
  const pad = useRef(null)
  const uploadRequest = useRef(0)

  useEffect(() => { dialogRef.current.showModal() }, [dialogRef])
  useEffect(() => {
    if (!canvas.current) return
    const element = canvas.current
    const signature = new SignaturePad(element, { penColor: '#1b2441' })
    pad.current = signature
    let previousWidth
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (!width || !height || width === previousWidth) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const factor = previousWidth ? width / previousWidth : 1
      const strokes = signature.toData().map((stroke) => ({
        ...stroke, points: stroke.points.map((point) => ({ ...point, x: point.x * factor, y: point.y })),
      }))
      element.width = Math.round(width * ratio)
      element.height = Math.round(height * ratio)
      element.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0)
      signature.clear()
      if (strokes.length) signature.fromData(strokes)
      previousWidth = width
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      signature.off()
      pad.current = null
    }
  }, [annotation])

  async function loadImage(file) {
    const request = ++uploadRequest.current
    setUpload(null)
    setError('')
    setLoading(false)
    if (!file) return
    if ((!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) && (file.type || !supportedImages.test(file.name))) ||
        file.size > 10 * 1024 * 1024) {
      setError('Choose a PNG, JPEG, or WebP image under 10 MB.')
      return
    }
    setLoading(true)
    try {
      const bitmap = await createImageBitmap(file)
      try {
        if (request !== uploadRequest.current) return
        const image = document.createElement('canvas')
        const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height))
        image.width = Math.max(1, Math.round(bitmap.width * scale))
        image.height = Math.max(1, Math.round(bitmap.height * scale))
        image.getContext('2d').drawImage(bitmap, 0, 0, image.width, image.height)
        setUpload(signatureFromCanvas(image, true))
      } finally {
        bitmap.close()
      }
    } catch {
      if (request === uploadRequest.current) setError('This image could not be opened.')
    } finally {
      if (request === uploadRequest.current) setLoading(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    const width = Number(new FormData(event.currentTarget).get('width'))
    let image
    if (mode === 'Current image') image = annotation
    if (mode === 'Type' && value.trim()) image = typedSignature(value.trim())
    if (mode === 'Draw' && pad.current && !pad.current.isEmpty()) image = signatureFromCanvas(canvas.current, true)
    if (mode === 'Upload') image = upload
    if (!image) {
      setError({ Type: 'Enter your name.', Draw: 'Draw your signature first.', Upload: 'Choose a signature image.' }[mode])
      return
    }
    onSave({ png: image.png, aspect: image.aspect, width }, keep ? (label.trim() || value.trim() || 'Signature') : null)
    dialogRef.current.close()
  }

  return (
    <dialog ref={dialogRef} className="signature-dialog" aria-labelledby="signature-heading" onClose={onClose}
      onDragOver={(event) => {
        event.stopPropagation()
        if (event.target.id !== 'signature-image') event.preventDefault()
      }}
      onDrop={(event) => {
        event.stopPropagation()
        if (event.target.id !== 'signature-image') event.preventDefault()
      }}>
      <form onSubmit={submit}>
        <div className="dialog-heading">
          <h2 id="signature-heading">{annotation ? 'Edit saved signature' : 'Add signature'}</h2>
          <button className="small-icon" type="button" aria-label="Close signature dialog"
            onClick={() => dialogRef.current.close()}><Icon name="close" /></button>
        </div>
        <div className="signature-modes" aria-label="Signature input">
          {(annotation ? ['Current image', ...modes] : modes).map((option) => <button key={option} type="button" className="button neutral" aria-pressed={mode === option}
            onClick={() => { setMode(option); setError('') }}>{option}</button>)}
        </div>
        <div hidden={mode !== 'Type'}>
          <label htmlFor="signature-name">Name</label>
          <input id="signature-name" value={value} maxLength={80} autoComplete="off" onChange={(event) => setValue(event.target.value)} />
          {value.trim() && <div className="typed-signature-preview">{value}</div>}
        </div>
        <div hidden={mode !== 'Draw'} className="signature-draw">
          <canvas ref={canvas} className="signature-canvas" aria-label="Draw your signature" />
          <button className="button neutral" type="button" onClick={() => { pad.current?.clear(); setError('') }}>Clear drawing</button>
        </div>
        <div hidden={mode !== 'Upload'}>
          <label htmlFor="signature-image">Signature image</label>
          <input id="signature-image" type="file" accept="image/png,image/jpeg,image/webp"
            onChange={(event) => loadImage(event.target.files[0])} />
        </div>
        {(mode === 'Current image' || (mode === 'Upload' && upload)) &&
          <img className="signature-preview" src={(mode === 'Current image' ? annotation : upload).png} alt="Signature preview" />}
        <label htmlFor="signature-width">Width (pt)</label>
        <input id="signature-width" type="number" name="width" min={12} max={360} defaultValue={annotation?.width ?? 120} required />
        {!annotation && <label className="signature-save-option"><input type="checkbox" checked={keep}
          onChange={(event) => setKeep(event.target.checked)} /> Save for reuse on this device</label>}
        {keep && <label>Saved signature label <input maxLength={80} value={label} onChange={(event) => setLabel(event.target.value)} /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button neutral" type="button" onClick={() => dialogRef.current.close()}>Cancel</button>
          <button className="button primary" type="submit" disabled={loading && mode === 'Upload'}>
            {annotation ? 'Save signature' : 'Place signature'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
