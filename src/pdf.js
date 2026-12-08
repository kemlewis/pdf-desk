import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { signatureOrigin, textLineSpacing } from './annotations'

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
  const { degrees, PDFDict, PDFDocument, PDFName, PDFSignature, StandardFonts } = await import('pdf-lib')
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

  const font = pages.some((page) => page.text.length) ? await output.embedFont(StandardFonts.Helvetica) : null
  const addPageComments = pages.some((page) => page.comments?.length) ? (await import('./comments.js')).addPageComments : null
  const signatureImages = new Map()
  for (const page of pages) {
    for (const signature of page.signatures ?? []) {
      if (!signatureImages.has(signature.png)) signatureImages.set(signature.png, await output.embedPng(signature.png))
    }
  }
  pages.forEach((page, index) => {
    const outputPage = output.getPage(index)
    if (page.turns) {
      outputPage.setRotation(degrees(normalizeRotation(outputPage.getRotation().angle + page.turns)))
    }
    for (const { value, x, y, size, angle } of page.text) {
      outputPage.drawText(value, { x, y, size, lineHeight: size * textLineSpacing, rotate: degrees(angle), font })
    }
    for (const signature of page.signatures ?? []) {
      outputPage.drawImage(signatureImages.get(signature.png), {
        ...signatureOrigin(signature), rotate: degrees(signature.angle),
      })
    }
    addPageComments?.(outputPage, page.comments)
  })
  return output.save()
}

export async function supportsText(value) {
  const { PDFDocument, StandardFonts } = await import('pdf-lib')
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  try {
    for (const line of value.split('\n')) font.encodeText(line)
    return true
  } catch {
    return false
  }
}
