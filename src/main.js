import './icons.js'
import { exportPdf, normalizeRotation, openPdf, supportsText } from './pdf.js'

const get = (id) => document.getElementById(id)
const dropZone = get('drop-zone')
const fileInput = get('file')
const pageList = get('page-list')
const viewer = get('viewer')
const sheet = get('sheet')
const textDialog = get('text-dialog')
const textInput = get('annotation-text')
const textSize = get('annotation-size')
const textError = get('text-error')
let pages = []
let selected = null
let busy = false
let append = false
let placingText = false
let textPosition = null
let currentPreview = null
let previewRequest = 0
let previewTask = null

const thumbnailObserver = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue
    thumbnailObserver.unobserve(target)
    target.loadThumbnail()
  }
}, { root: pageList, rootMargin: '120px' })

function announce(message, error = false) {
  const status = get('status')
  status.textContent = message
  status.classList.toggle('error', error)
}

function updateControls() {
  const index = pages.indexOf(selected)
  get('empty').hidden = pages.length > 0
  get('workspace').hidden = pages.length === 0
  get('page-count').textContent = String(pages.length)
  get('page-label').textContent = selected ? `Page ${index + 1} of ${pages.length}` : ''
  get('open').disabled = busy
  get('choose').disabled = busy
  get('add').disabled = busy || !pages.length
  get('download').disabled = busy || !pages.length
  get('earlier').disabled = busy || index < 1
  get('later').disabled = busy || index < 0 || index >= pages.length - 1
  get('rotate').disabled = busy || !selected
  get('remove').disabled = busy || !selected
  get('text').disabled = busy || currentPreview?.page !== selected
}

function setPlacement(active) {
  placingText = active
  get('text').setAttribute('aria-pressed', String(active))
  sheet.classList.toggle('placing', active)
  if (active) {
    sheet.tabIndex = 0
    sheet.setAttribute('role', 'button')
    sheet.setAttribute('aria-label', 'Place text on this page')
  } else {
    sheet.removeAttribute('tabindex')
    sheet.removeAttribute('role')
    sheet.removeAttribute('aria-label')
  }
}

async function drawPage(page, maxSize, highDensity, onTask = () => {}) {
  const pdfPage = await page.source.document.getPage(page.number)
  const rotation = normalizeRotation(pdfPage.rotate + page.turns)
  const base = pdfPage.getViewport({ scale: 1, rotation })
  const scale = maxSize / Math.max(base.width, base.height)
  const viewport = pdfPage.getViewport({ scale, rotation })
  const density = highDensity ? Math.min(devicePixelRatio || 1, 2) : 1.5
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(viewport.width * density))
  canvas.height = Math.max(1, Math.round(viewport.height * density))
  const context = canvas.getContext('2d')
  const transform = [canvas.width / viewport.width, 0, 0, canvas.height / viewport.height, 0, 0]
  const task = pdfPage.render({ canvas, viewport, transform })
  onTask(task)
  await task.promise

  context.setTransform(...transform)
  for (const text of page.text) {
    const [x, y] = viewport.convertToViewportPoint(text.x, text.y)
    context.save()
    context.translate(x, y)
    context.rotate((rotation - text.angle) * Math.PI / 180)
    context.fillStyle = '#000'
    context.font = `${text.size * scale * pdfPage.userUnit}px Arial, sans-serif`
    context.fillText(text.value, 0, 0)
    context.restore()
  }
  return { canvas, viewport, page }
}

function updatePageList() {
  const focusedPage = document.activeElement?.classList.contains('page-option') ? selected : null
  const scrollTop = pageList.scrollTop
  thumbnailObserver.disconnect()
  pageList.replaceChildren()
  pages.forEach((page, index) => {
    const item = document.createElement('li')
    const button = document.createElement('button')
    const thumbnail = document.createElement('span')
    const caption = document.createElement('span')
    button.type = 'button'
    button.className = 'page-option'
    button.setAttribute('aria-label', `Page ${index + 1}, ${page.source.file.name}, original page ${page.number}`)
    if (page === selected) button.setAttribute('aria-current', 'true')
    thumbnail.className = 'thumbnail'
    thumbnail.setAttribute('aria-hidden', 'true')
    caption.textContent = String(index + 1)
    button.append(thumbnail, caption)
    button.addEventListener('click', () => {
      if (busy || selected === page) return
      selected = page
      updatePageList()
      refreshPreview()
    })
    item.append(button)
    pageList.append(item)
    thumbnail.loadThumbnail = async () => {
      try {
        page.thumbnail ??= drawPage(page, 96, false).catch(() => null)
        const result = await page.thumbnail
        if (result && thumbnail.isConnected) thumbnail.replaceChildren(result.canvas)
      } catch {
        // The page number remains available if a thumbnail cannot be drawn.
      }
    }
    thumbnailObserver.observe(thumbnail)
    if (focusedPage === page) button.focus({ preventScroll: true })
  })
  pageList.scrollTop = scrollTop
}

async function refreshPreview(resetScroll = true) {
  const request = ++previewRequest
  const page = selected
  setPlacement(false)
  currentPreview = null
  previewTask?.cancel()
  previewTask = null
  sheet.replaceChildren()
  viewer.setAttribute('aria-busy', String(Boolean(page)))
  updateControls()
  if (!page) return
  if (resetScroll) viewer.scrollTop = 0
  try {
    const result = await drawPage(page, 1080, true, (task) => {
      if (request === previewRequest) previewTask = task
      else task.cancel()
    })
    if (request !== previewRequest) return
    result.canvas.style.width = `${Math.min(690, Math.round(result.viewport.width))}px`
    result.canvas.setAttribute('aria-label', `Preview of page ${pages.indexOf(page) + 1}`)
    result.canvas.setAttribute('role', 'img')
    currentPreview = result
    sheet.replaceChildren(result.canvas)
  } catch {
    if (request === previewRequest) announce('This page could not be previewed.', true)
  } finally {
    if (request === previewRequest) {
      previewTask = null
      viewer.setAttribute('aria-busy', 'false')
      updateControls()
    }
  }
}

async function importFiles(files, addToDocument) {
  if (busy || !files.length) return
  busy = true
  setPlacement(false)
  updateControls()
  announce('Opening PDFs…')
  const newPages = []
  const errors = []
  for (const file of files) {
    try {
      const source = await openPdf(file)
      if (!source.document.numPages) {
        await source.task.destroy()
        throw new Error('Empty PDF')
      }
      for (let number = 1; number <= source.document.numPages; number++) {
        newPages.push({ source, number, turns: 0, text: [], thumbnail: null })
      }
    } catch (error) {
      errors.push(error.name === 'PasswordException'
        ? `${file.name} is password-protected.`
        : `${file.name} could not be opened as a PDF.`)
    }
  }
  if (newPages.length) {
    const replaced = addToDocument ? [] : [...new Set(pages.map((page) => page.source))]
    pages = addToDocument ? pages.concat(newPages) : newPages
    selected = newPages[0]
    refreshPreview()
    updatePageList()
    for (const source of replaced) source.task.destroy().catch(console.error)
    pageList.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }
  busy = false
  updateControls()
  announce(errors.length
    ? errors.join(' ')
    : `${newPages.length} ${newPages.length === 1 ? 'page' : 'pages'} ${addToDocument ? 'added' : 'opened'}.`,
  Boolean(errors.length))
}

function chooseFiles(addToDocument) {
  if (busy) return
  append = addToDocument
  fileInput.click()
}

fileInput.addEventListener('change', () => {
  const files = [...fileInput.files]
  fileInput.value = ''
  importFiles(files, append)
})
get('open').addEventListener('click', () => chooseFiles(false))
get('choose').addEventListener('click', () => chooseFiles(false))
get('add').addEventListener('click', () => chooseFiles(true))

function isFileDrag(event) {
  return event.dataTransfer.types.includes('Files')
}

window.addEventListener('dragover', (event) => {
  if (isFileDrag(event)) event.preventDefault()
})
window.addEventListener('drop', (event) => {
  if (!isFileDrag(event)) return
  event.preventDefault()
  dropZone.classList.remove('drag-over')
  if (dropZone.contains(event.target)) importFiles([...event.dataTransfer.files], pages.length > 0)
})
dropZone.addEventListener('dragover', (event) => {
  if (!isFileDrag(event)) return
  event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
  dropZone.classList.toggle('drag-over', !busy)
})
dropZone.addEventListener('dragleave', (event) => {
  if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('drag-over')
})

function movePage(offset) {
  const index = pages.indexOf(selected)
  const destination = index + offset
  if (busy || index < 0 || destination < 0 || destination >= pages.length) return
  pages.splice(index, 1)
  pages.splice(destination, 0, selected)
  updatePageList()
  updateControls()
  currentPreview?.canvas.setAttribute('aria-label', `Preview of page ${destination + 1}`)
  pageList.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  announce(`Page moved to position ${destination + 1}.`)
}

get('earlier').addEventListener('click', () => movePage(-1))
get('later').addEventListener('click', () => movePage(1))
get('rotate').addEventListener('click', () => {
  selected.turns = normalizeRotation(selected.turns + 90)
  selected.thumbnail = null
  updatePageList()
  refreshPreview()
  announce('Page rotated clockwise.')
})
get('remove').addEventListener('click', () => {
  const index = pages.indexOf(selected)
  const { source } = selected
  pages.splice(index, 1)
  selected = pages[index] ?? pages[index - 1] ?? null
  updatePageList()
  refreshPreview()
  if (!pages.some((page) => page.source === source)) source.task.destroy().catch(console.error)
  if (!selected) get('choose').focus()
  announce(`Page ${index + 1} deleted.`)
})

get('text').addEventListener('click', () => {
  setPlacement(!placingText)
  if (placingText) sheet.focus()
  announce(placingText ? 'Click the page to place text, or press Enter to use the upper left.' : '')
})

function pickTextPosition(horizontal, vertical) {
  if (!placingText || !currentPreview || busy) return
  const { viewport, page } = currentPreview
  const [x, y] = viewport.convertToPdfPoint(horizontal * viewport.width, vertical * viewport.height)
  textPosition = { page, x, y, angle: viewport.rotation }
  textInput.value = ''
  textError.hidden = true
  textDialog.showModal()
}

sheet.addEventListener('click', (event) => {
  if (event.target !== currentPreview?.canvas) return
  const bounds = event.target.getBoundingClientRect()
  pickTextPosition((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
})
sheet.addEventListener('keydown', (event) => {
  if (placingText && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    pickTextPosition(0.08, 0.12)
  }
  if (placingText && event.key === 'Escape') {
    setPlacement(false)
    get('text').focus()
    announce('')
  }
})

get('text-form').addEventListener('submit', async (event) => {
  if (event.submitter?.value === 'cancel') return
  event.preventDefault()
  const value = textInput.value.trim()
  const position = textPosition
  if (!value || !await supportsText(value)) {
    textError.textContent = value ? 'Use characters supported by the built-in Helvetica font.' : 'Enter some text.'
    textError.hidden = false
    textInput.focus()
    return
  }
  if (!textDialog.open || !position || textPosition !== position) return
  const { page, ...coordinates } = position
  page.text.push({ ...coordinates, value, size: Number(textSize.value) })
  page.thumbnail = null
  textDialog.close()
  updatePageList()
  await refreshPreview(false)
  get('text').focus()
  announce('Text added.')
})

textDialog.addEventListener('close', () => {
  textPosition = null
  if (placingText) {
    setPlacement(false)
    get('text').focus()
    announce('')
  }
})
get('help').addEventListener('click', () => get('help-dialog').showModal())

get('download').addEventListener('click', async () => {
  if (busy || !pages.length) return
  busy = true
  setPlacement(false)
  updateControls()
  announce('Preparing your PDF…')
  try {
    const bytes = await exportPdf(pages)
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
    const link = document.createElement('a')
    link.href = url
    link.download = pages[0].source.file.name.replace(/\.pdf$/i, '') + '-edited.pdf'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    announce('PDF download started.')
  } catch (error) {
    console.error(error)
    announce('The PDF could not be saved. Try opening a different or unencrypted copy.', true)
  } finally {
    busy = false
    updateControls()
  }
})

updateControls()
