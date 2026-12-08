import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { signatureOrigin, textLineSpacing } from './annotations'
import { fontName, inkColor, paintText, setTextFont } from './text-layout'

const supportFiles = new URL(
  import.meta.env.DEV ? './node_modules/pdfjs-dist/' : './pdfjs/',
  window.location.href,
)

export class EncryptedPdfError extends Error {}
export class ExistingSignatureError extends Error {}

export async function openPdf(file) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: new URL('cmaps/', supportFiles).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', supportFiles).href,
    iccUrl: new URL('iccs/', supportFiles).href,
    wasmUrl: new URL('wasm/', supportFiles).href,
    isEvalSupported: false,
    enableXfa: false,
  })
  try {
    const document = await task.promise
    if (await document.getPermissions() !== null) throw new EncryptedPdfError()
    return { file, document, task }
  } catch (error) {
    await task.destroy()
    throw error
  }
}

export function normalizeRotation(angle) {
  return ((angle % 360) + 360) % 360
}

export async function exportPdf(pages, importedSources, { signing = false } = {}) {
  const { degrees, PDFDict, PDFDocument, PDFName, PDFSignature, rgb } = await import('pdf-lib')
  const firstSource = pages[0].source
  const originalOrder = importedSources.length === 1 && pages.length === firstSource.document.numPages &&
    pages.every((page, index) => page.source === firstSource && page.number === index + 1)
  const unchanged = originalOrder && pages.every((page) => (
    !page.turns && !page.text.length && !page.signatures?.length && !page.comments?.length
  ))
  const sources = new Map()
  for (const source of importedSources) {
    const bytes = new Uint8Array(await source.file.arrayBuffer())
    const document = await PDFDocument.load(bytes, { updateMetadata: false })
    if (signing) {
      const permissions = document.catalog.lookup(PDFName.of('Perms'))
      if (permissions instanceof PDFDict && permissions.has(PDFName.of('DocMDP'))) {
        throw new ExistingSignatureError('This PDF has a certification signature. Use a signing tool that can apply its certification permissions.')
      }
      if (unchanged) return bytes
      if (document.catalog.AcroForm() && document.getForm().getFields().some(
        (field) => field instanceof PDFSignature && field.acroField.V() instanceof PDFDict,
      )) {
        throw new ExistingSignatureError('These edits would invalidate an existing digital signature. Open the original PDF to add another signature without editing it.')
      }
    }
    sources.set(source, document)
  }

  const output = originalOrder ? sources.get(firstSource) : await PDFDocument.create()
  if (!originalOrder) {
    const copies = new Map()
    for (const [source, document] of sources) {
      const numbers = pages.filter((page) => page.source === source).map((page) => page.number)
      if (numbers.length) {
        const copiedPages = await output.copyPages(document, numbers.map((number) => number - 1))
        copies.set(source, new Map(numbers.map((number, index) => [number, copiedPages[index]])))
      }
    }
    for (const page of pages) output.addPage(copies.get(page.source).get(page.number))
    const { copyDocumentNavigation } = await import('./bookmarks.js')
    await copyDocumentNavigation(output, sources, copies)
  }

  const fonts = new Map()
  for (const name of new Set(pages.flatMap((page) => page.text.map(fontName)))) fonts.set(name, await output.embedFont(name))
  const formattedText = pages.some((page) => page.text.some((text) => text.boxWidth))
  const textBoxLayout = formattedText ? (await import('./text-fonts')).textBoxLayout : null
  const textContext = formattedText ? document.createElement('canvas').getContext('2d') : null
  const addPageComments = pages.some((page) => page.comments?.length) ? (await import('./comments.js')).addPageComments : null
  const signatureImages = new Map()
  for (const page of pages) {
    for (const signature of page.signatures ?? []) {
      if (!signatureImages.has(signature.png)) signatureImages.set(signature.png, await output.embedPng(signature.png))
    }
  }
  for (const [index, page] of pages.entries()) {
    const outputPage = output.getPage(index)
    if (page.turns) {
      outputPage.setRotation(degrees(normalizeRotation(outputPage.getRotation().angle + page.turns)))
    }
    for (const annotation of page.text) {
      const { value, x, y, size, angle, boxWidth, color } = annotation
      const font = fonts.get(fontName(annotation))
      const options = { x, y, size, lineHeight: size * textLineSpacing, rotate: degrees(angle), font }
      if (!boxWidth) {
        outputPage.drawText(value, options)
        continue
      }
      const { runs, height, raster, measure } = textBoxLayout(annotation, textContext)
      const radians = angle * Math.PI / 180
      const sin = Math.sin(radians)
      const cos = Math.cos(radians)
      if (annotation.fill || annotation.border) {
        const boxHeight = Math.max(annotation.boxHeight, height)
        const bottom = boxHeight - size * .85
        outputPage.drawRectangle({ x: x + bottom * sin, y: y - bottom * cos, width: boxWidth, height: boxHeight,
          rotate: options.rotate, color: annotation.fill ? rgb(...inkColor(annotation.fill)) : undefined,
          borderWidth: annotation.border ? annotation.borderWidth : 0,
          borderColor: annotation.border ? rgb(...inkColor(annotation.border)) : undefined })
      }
      if (raster) {
        // Use the browser's font fallback for glyphs outside the standard PDF font encoding.
        const padding = Math.ceil(size * .5)
        const width = Math.max(...runs.map((run) => run.x + measure(run.value))) + padding * 2
        const bottom = runs.at(-1).y + padding
        const imageHeight = bottom + size + padding
        const density = Math.min(3, 8192 / Math.max(width, imageHeight), Math.sqrt(12_000_000 / (width * imageHeight)))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.ceil(width * density))
        canvas.height = Math.max(1, Math.ceil(imageHeight * density))
        const context = canvas.getContext('2d')
        context.setTransform(canvas.width / width, 0, 0, canvas.height / imageHeight, 0, 0)
        context.translate(padding, size + padding)
        setTextFont(context, annotation)
        paintText(context, annotation, runs)
        const image = await output.embedPng(canvas.toDataURL('image/png'))
        outputPage.drawImage(image, { x: x - padding * cos + bottom * sin, y: y - padding * sin - bottom * cos,
          width, height: imageHeight, rotate: options.rotate })
        continue
      }
      for (const run of runs) {
        if (!run.value) continue
        outputPage.drawText(run.value, { ...options, x: x + run.x * cos + run.y * sin,
          y: y + run.x * sin - run.y * cos, color: rgb(...inkColor(color)) })
      }
    }
    for (const signature of page.signatures ?? []) {
      outputPage.drawImage(signatureImages.get(signature.png), {
        ...signatureOrigin(signature), rotate: degrees(signature.angle),
      })
    }
    addPageComments?.(outputPage, page.comments)
  }
  return output.save()
}
