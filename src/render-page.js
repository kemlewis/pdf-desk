import { normalizeRotation } from './pdf'
import { sizeForSignature, textLineSpacing } from './annotations'
import { paintText } from './text-layout'

const signatureImages = new WeakMap()

function loadSignature(signature) {
  if (!signatureImages.has(signature)) {
    const image = new Image()
    image.src = signature.png
    signatureImages.set(signature, image.decode().then(() => image))
  }
  return signatureImages.get(signature)
}

export function pageViewport(pdfPage, turns, scale) {
  return pdfPage.getViewport({ scale, rotation: normalizeRotation(pdfPage.rotate + turns) })
}

export function renderPage(pdfPage, page, viewport, maxPixels = 8_000_000, editingText, overlaySignatures = false) {
  const density = Math.min(
    window.devicePixelRatio || 1,
    2,
    4096 / Math.max(viewport.width, viewport.height),
    Math.sqrt(maxPixels / (viewport.width * viewport.height)),
  )
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(viewport.width * density))
  canvas.height = Math.max(1, Math.round(viewport.height * density))
  canvas.style.width = `${viewport.width}px`
  canvas.style.height = `${viewport.height}px`
  const transform = [canvas.width / viewport.width, 0, 0, canvas.height / viewport.height, 0, 0]
  const task = pdfPage.render({ canvas, viewport, transform })

  const ready = task.promise.then(async () => {
    const context = canvas.getContext('2d')
    context.setTransform(...transform)
    const regions = []
    const points = viewport.scale * pdfPage.userUnit
    const textBoxLayout = page.text.some((text) => text.boxWidth) ? (await import('./text-fonts')).textBoxLayout : null
    function draw(annotation, paint) {
      const [x, y] = viewport.convertToViewportPoint(annotation.x, annotation.y)
      const angle = viewport.rotation - annotation.angle
      context.save()
      context.translate(x, y)
      context.rotate(angle * Math.PI / 180)
      const region = paint()
      context.restore()
      regions.push({ x, y, angle, ...region })
    }
    for (const [index, annotation] of page.text.entries()) {
      const box = annotation.boxWidth ? await textBoxLayout(annotation, context, points) : null
      draw(annotation, () => {
        const size = annotation.size * points
        if (box) {
          const { runs, height } = box
          const boxHeight = Math.max(annotation.boxHeight, height) * points
          const boxWidth = annotation.boxWidth * points
          if (index !== editingText) {
            if (annotation.fill) {
              context.fillStyle = annotation.fill
              context.fillRect(0, -size * .85, boxWidth, boxHeight)
            }
            if (annotation.border) {
              context.strokeStyle = annotation.border
              context.lineWidth = annotation.borderWidth * points
              context.strokeRect(0, -size * .85, boxWidth, boxHeight)
            }
            paintText(context, annotation, runs, points)
          }
          return { kind: 'text', index, width: boxWidth, height: boxHeight, baseline: size * .85 }
        }
        context.fillStyle = '#000'
        context.font = `${size}px Arial, sans-serif`
        const lines = annotation.value.split('\n')
        if (index !== editingText) {
          lines.forEach((line, row) => context.fillText(line, 0, row * size * textLineSpacing))
        }
        return { kind: 'text', index, width: Math.max(...lines.map((line) => context.measureText(line).width)),
          height: size * (1.25 + (lines.length - 1) * textLineSpacing), baseline: size * .85 }
      })
    }
    for (const [index, signature] of (overlaySignatures ? [] : page.signatures ?? []).entries()) {
      const image = await loadSignature(signature)
      draw(signature, () => {
        const size = sizeForSignature(signature)
        const width = size.width * points
        const height = size.height * points
        context.drawImage(image, 0, 0, width, height)
        return { kind: 'signature', index, width, height }
      })
    }
    return { canvas, regions }
  })
  return { ready, cancel: () => task.cancel() }
}
