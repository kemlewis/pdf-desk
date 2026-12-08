import { normalizeRotation } from './pdf'

export function pageViewport(pdfPage, turns, scale) {
  return pdfPage.getViewport({ scale, rotation: normalizeRotation(pdfPage.rotate + turns) })
}

export function renderPage(pdfPage, page, viewport, maxPixels = 8_000_000) {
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

  const ready = task.promise.then(() => {
    const context = canvas.getContext('2d')
    context.setTransform(...transform)
    for (const annotation of page.text) {
      const [x, y] = viewport.convertToViewportPoint(annotation.x, annotation.y)
      context.save()
      context.translate(x, y)
      context.rotate((viewport.rotation - annotation.angle) * Math.PI / 180)
      context.fillStyle = '#000'
      context.font = `${annotation.size * viewport.scale * pdfPage.userUnit}px Arial, sans-serif`
      context.fillText(annotation.value, 0, 0)
      context.restore()
    }
    return canvas
  })
  return { ready, cancel: () => task.cancel() }
}
