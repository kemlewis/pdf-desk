import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { Inspector, MAX_ZOOM, MIN_ZOOM, Viewer } from './Workspace'
import { ViewPicker } from './ViewPicker'
import { SignatureDialog } from './SignatureDialog'
import { CertificateDialog } from './CertificateDialog'
import { createHistory, recordEdit, stepHistory } from './history'
import { groupSelectedPages, movePageBetweenBlocks, pageRange } from './selection'
import { decodeRecovery, encodeRecovery, openRecoveryStore, readRecoveryPreference, writeRecoveryPreference } from './recovery'
import { EncryptedPdfError, ExistingSignatureError, exportPdf, normalizeRotation, openPdf, supportsText } from './pdf'
import { signPdf, SigningCertificateError } from './sign-pdf'

const tools = ['Organize', 'View', 'Annotate']
const zoomSteps = [25, 50, 75, 100, 125, 150, 200, 300, 400]
const single = (page) => ({ id: page.id, pages: [page] })
const scrollPreference = 'pdf-desk-scroll-mode'
const sensitivityPreference = 'pdf-desk-page-turn-sensitivity'
const sensitivities = { low: 160, normal: 80, high: 35 }

function readSensitivity() {
  try {
    const value = localStorage.getItem(sensitivityPreference)
    if (Object.hasOwn(sensitivities, value)) return value
  } catch {
    // Use the default when browser preferences are unavailable.
  }
  return 'normal'
}

function readScrollMode() {
  try {
    const value = localStorage.getItem(scrollPreference)
    if (value === 'pagination' || value === 'page-turn') return value
  } catch {
    // Storage may be unavailable, for example in a restricted embed.
  }
  return 'continuous'
}

function Command({ icon, children, onClick, disabled, pressed }) {
  return <button className="command" type="button" onClick={onClick} disabled={disabled} aria-pressed={pressed}><Icon name={icon} />{children}</button>
}

function savePdf(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function App() {
  const [history, setHistory] = useState(createHistory)
  const { past, current: { blocks, sources, activeId }, future } = history
  const [marked, setMarked] = useState(new Set())
  const [paneVisible, setPaneVisible] = useState(true)
  const [tool, setTool] = useState('Organize')
  const [zoom, setZoom] = useState('page')
  const [layout, setLayout] = useState({ columns: 1, rows: 1 })
  const [scrollMode, setScrollMode] = useState(readScrollMode)
  const [sensitivity, setSensitivity] = useState(readSensitivity)
  const [recoveryEnabled, setRecoveryEnabled] = useState(readRecoveryPreference)
  const [recoveryReady, setRecoveryReady] = useState(false)
  const [recoveryStatus, setRecoveryStatus] = useState('loading')
  const [navigation, setNavigation] = useState(0)
  const [zoomReadout, setZoomReadout] = useState(100)
  const [previewReady, setPreviewReady] = useState(false)
  const [busy, setBusy] = useState(true)
  const [status, setStatus] = useState(null)
  const [fileOver, setFileOver] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [point, setPoint] = useState(null)
  const [signatureEdit, setSignatureEdit] = useState(null)
  const [textError, setTextError] = useState('')
  const [placingBusy, setPlacingBusy] = useState(false)
  const input = useRef(null)
  const helpDialog = useRef(null)
  const settingsDialog = useRef(null)
  const textDialog = useRef(null)
  const signatureDialog = useRef(null)
  const certificateDialog = useRef(null)
  const draft = useRef(null)
  const draftSize = useRef(null)
  const importMode = useRef('open')
  const openSources = useRef(new Set())
  const nextId = useRef(1)
  const groupNumber = useRef(1)
  const rangeAnchor = useRef(null)
  const operation = useRef(true)
  const lastScrollMode = useRef('continuous')
  const recoveryStore = useRef(null)
  const recoveryQueue = useRef(Promise.resolve())
  const recoveryRevision = useRef(0)
  const recoveryCleared = useRef(false)
  const pages = useMemo(() => blocks.flatMap((block) => block.pages), [blocks])
  const pageIndex = pages.findIndex((page) => page.id === activeId)
  const activeBlockIndex = blocks.findIndex((block) => block.pages.some((page) => page.id === activeId))
  const activeBlock = blocks[activeBlockIndex]
  const groupPageIndex = activeBlock?.label ? activeBlock.pages.findIndex((item) => item.id === activeId) : -1
  const page = pages[pageIndex]
  const markedBlocks = blocks.filter((block) => block.pages.some((item) => marked.has(item.id)))
  const canGroup = marked.size > 1 && (markedBlocks.length > 1 || markedBlocks[0]?.pages.length > marked.size)
  const selectionLabel = !paneVisible && marked.size ? `${marked.size} selected` : ''
  const viewStatus = [selectionLabel, status?.message].filter(Boolean).join(' · ')
  const disabled = busy || !page
  const fixedZooms = zoomSteps.includes(zoom) || typeof zoom !== 'number' ? zoomSteps : [...zoomSteps, zoom].sort((a, b) => a - b)
  const hasRecovery = Boolean(blocks.length || past.length || future.length)

  useEffect(() => {
    let current = true
    let store
    async function initializeRecovery() {
      let restoring = false
      try {
        store = await openRecoveryStore()
        if (!current) {
          store.close()
          return
        }
        recoveryStore.current = store
        const saved = await store.read()
        restoring = Boolean(saved && readRecoveryPreference())
        if (restoring) {
          if (current) setStatus({ message: 'Restoring workspace…' })
          const restored = await decodeRecovery(saved, openPdf)
          if (!current) return
          const view = restored.view
          nextId.current = view.nextId
          groupNumber.current = view.groupNumber
          rangeAnchor.current = view.rangeAnchor
          setHistory(restored.history)
          setMarked(new Set(view.marked))
          setPaneVisible(view.paneVisible)
          setTool(view.tool)
          setZoom(view.zoom)
          setLayout(view.layout)
          setStatus({ message: 'Workspace recovered.' })
        }
        if (current) setRecoveryStatus(restoring ? 'saved' : 'idle')
      } catch {
        if (current) {
          setRecoveryStatus('failed')
          if (restoring) setStatus({ message: 'This tab’s recovery copy could not be restored.', error: true })
        }
      } finally {
        if (current) {
          operation.current = false
          setBusy(false)
          setRecoveryReady(true)
        }
      }
    }
    initializeRecovery()
    return () => {
      current = false
      store?.close()
    }
  }, [])

  const recoveryPayload = useEffectEvent(() => encodeRecovery(history, {
    nextId: nextId.current, groupNumber: groupNumber.current, rangeAnchor: rangeAnchor.current,
    marked: [...marked], paneVisible, tool, zoom, layout,
  }))

  useLayoutEffect(() => {
    const store = recoveryStore.current
    if (!recoveryReady || !store || (recoveryEnabled && !hasRecovery)) return
    if (!recoveryEnabled && recoveryCleared.current) return
    if (recoveryEnabled) recoveryCleared.current = false
    const revision = ++recoveryRevision.current
    setRecoveryStatus('saving')
    recoveryQueue.current = recoveryQueue.current.then(async () => {
      if (revision !== recoveryRevision.current) return
      try {
        const data = recoveryEnabled ? recoveryPayload() : { workspace: null, files: new Map() }
        await store.write(data.workspace, data.files)
        recoveryCleared.current = !recoveryEnabled
        if (revision === recoveryRevision.current) setRecoveryStatus(recoveryEnabled ? 'saved' : 'disabled')
      } catch {
        if (revision === recoveryRevision.current) setRecoveryStatus('failed')
      }
    })
  }, [recoveryReady, recoveryEnabled, hasRecovery, history, marked, paneVisible, tool, zoom, layout])

  useLayoutEffect(() => {
    if (!hasRecovery || (recoveryEnabled && recoveryStatus === 'saved')) return
    function warnBeforeReload(event) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warnBeforeReload)
    return () => window.removeEventListener('beforeunload', warnBeforeReload)
  }, [hasRecovery, recoveryEnabled, recoveryStatus])

  useEffect(() => {
    // Keep each PDF worker alive as long as an undo or redo snapshot can restore its source.
    const retained = new Set([...sources, ...[...past, ...future].flatMap((entry) => entry.sources)])
    for (const source of retained) openSources.current.add(source)
    for (const source of openSources.current) {
      if (retained.has(source)) continue
      openSources.current.delete(source)
      source.task.destroy().catch(console.error)
    }
  }, [past, sources, future])

  const changeHistory = useCallback((direction) => {
    if (operation.current || helpDialog.current?.open || settingsDialog.current?.open || textDialog.current?.open ||
        signatureDialog.current?.open || certificateDialog.current?.open) return
    const next = stepHistory(history, direction)
    if (next === history) return
    const undoing = direction === 'undo'
    const label = (undoing ? history.current : next.current).label
    setHistory(next)
    setPlacing(false)
    setMarked(new Set())
    rangeAnchor.current = null
    setStatus({ message: `${undoing ? 'Undid' : 'Redid'} ${label}.` })
  }, [history])

  useEffect(() => {
    function handleShortcut(event) {
      if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return
      if (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select'))) return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      if (operation.current || helpDialog.current?.open || settingsDialog.current?.open || textDialog.current?.open ||
          signatureDialog.current?.open || certificateDialog.current?.open) return
      const redo = key === 'y' || event.shiftKey
      if (redo ? !future.length : !past.length) return
      event.preventDefault()
      changeHistory(redo ? 'redo' : 'undo')
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [changeHistory, past.length, future.length])

  function edit(label, changes) {
    setHistory((previous) => recordEdit(previous, label, changes))
  }

  function announce(message, error = false) {
    setStatus({ message, error })
  }

  const showVisiblePage = useCallback((id) => {
    if (operation.current || settingsDialog.current?.open || textDialog.current?.open ||
        signatureDialog.current?.open || certificateDialog.current?.open) return
    setHistory((previous) => previous.current.activeId === id
      ? previous
      : { ...previous, current: { ...previous.current, activeId: id } })
  }, [])

  function viewPage(id) {
    if (busy) return
    rangeAnchor.current ??= activeId ?? id
    setHistory((previous) => ({ ...previous, current: { ...previous.current, activeId: id } }))
    setPlacing(false)
  }

  function jumpToPage(id) {
    if (busy) return
    viewPage(id)
    setNavigation((previous) => previous + 1)
  }

  function togglePages(ids) {
    setMarked((current) => {
      const next = new Set(current)
      const remove = ids.every((id) => next.has(id))
      for (const id of ids) {
        if (remove) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }

  function choosePage(id, { shiftKey, ctrlKey, metaKey } = {}) {
    if (busy) return
    if (shiftKey) {
      const anchor = rangeAnchor.current ?? activeId ?? id
      setMarked(new Set(pageRange(pages, anchor, id)))
      rangeAnchor.current = anchor
    } else if (ctrlKey || metaKey) {
      togglePages([id])
    } else {
      rangeAnchor.current = id
      setMarked(new Set([id]))
    }
    viewPage(id)
  }

  function chooseThumbnail(id, event) {
    if (busy) return
    choosePage(id, event)
    setNavigation((previous) => previous + 1)
  }

  function changeScrollMode(mode) {
    if (mode === 'page-turn' && scrollMode !== mode) lastScrollMode.current = scrollMode
    setScrollMode(mode)
    try {
      localStorage.setItem(scrollPreference, mode)
    } catch {
      // The preference still applies for this session.
    }
  }

  function changeRecovery(enabled) {
    try {
      writeRecoveryPreference(enabled)
      setRecoveryEnabled(enabled)
    } catch {
      setRecoveryStatus('failed')
    }
  }

  function changeSensitivity(value) {
    setSensitivity(value)
    try {
      localStorage.setItem(sensitivityPreference, value)
    } catch {
      // The selection still applies to this session.
    }
  }

  function turnPage(direction) {
    if (busy || !page) return
    const capacity = layout.columns * layout.rows
    const batch = Math.floor(pageIndex / capacity) + direction
    const target = pages[batch * capacity]
    if (target) jumpToPage(target.id)
  }

  function chooser(mode) {
    if (operation.current) return
    importMode.current = mode
    input.current.click()
  }

  function beginOperation() {
    operation.current = true
    setBusy(true)
    setPlacing(false)
  }

  function endOperation() {
    operation.current = false
    setBusy(false)
  }

  function clearMarks() {
    setMarked(new Set())
    rangeAnchor.current = null
  }

  async function importFiles(files, mode) {
    if (!files.length || operation.current) return
    beginOperation()
    announce('Opening PDFs…')
    const imports = []
    const importedPages = []
    const failures = []
    try {
      for (const file of files) {
        try {
          const source = { ...await openPdf(file), id: nextId.current }
          if (!source.document.numPages) {
            await source.task.destroy()
            throw new Error('Empty PDF')
          }
          imports.push(source)
          for (let number = 1; number <= source.document.numPages; number++) {
            importedPages.push({ id: nextId.current++, source, number, turns: 0, text: [] })
          }
        } catch (error) {
          if (error instanceof EncryptedPdfError) failures.push(`${file.name} is encrypted.`)
          else if (error.name === 'PasswordException') failures.push(`${file.name} is password-protected.`)
          else failures.push(`${file.name} could not be opened as a PDF.`)
        }
      }
      if (importedPages.length) {
        const firstId = importedPages[0].id
        if (mode === 'open') {
          setHistory(createHistory(importedPages.map(single), imports, firstId))
          clearMarks()
          setZoom('page')
        } else {
          const next = [...blocks]
          if (mode === 'insert' && activeBlock) {
            const index = activeBlock.pages.findIndex((item) => item.id === activeId) + 1
            if (activeBlock.label) {
              const groupPages = [...activeBlock.pages]
              groupPages.splice(index, 0, ...importedPages)
              next[activeBlockIndex] = { ...activeBlock, pages: groupPages }
            } else {
              next.splice(activeBlockIndex + 1, 0, ...importedPages.map(single))
            }
          } else {
            next.push(...importedPages.map(single))
          }
          edit(mode === 'insert' ? 'page insertion' : 'PDF merge', {
            blocks: next, sources: [...sources, ...imports], activeId: firstId,
          })
        }
      }
      const verbs = { open: 'opened', merge: 'appended', insert: 'inserted' }
      const count = importedPages.length
      const success = count ? `${count} ${count === 1 ? 'page' : 'pages'} ${verbs[mode]}.` : ''
      announce([success, ...failures].filter(Boolean).join(' '), Boolean(failures.length))
    } finally {
      endOperation()
    }
  }

  function markBlock(block, range) {
    if (busy) return
    const ids = block.pages.map((item) => item.id)
    if (range) {
      const anchor = pages.findIndex((item) => item.id === (rangeAnchor.current ?? activeId))
      const end = pages.findIndex((item) => item.id === ids.at(-1))
      chooseThumbnail(anchor > end ? ids[0] : ids.at(-1), { shiftKey: true })
      return
    }
    rangeAnchor.current = ids[0]
    togglePages(ids)
  }

  function createGroup(groupPages) {
    return { id: `group-${nextId.current++}`, label: `Group ${groupNumber.current++}`, pages: groupPages }
  }

  function groupPages() {
    const included = pages.filter((item) => marked.has(item.id))
    const group = createGroup(included)
    const next = groupSelectedPages(blocks, marked, group, createGroup)
    const nextActive = included.some((item) => item.id === activeId) ? activeId : included[0].id
    edit('page grouping', { blocks: next, activeId: nextActive })
    rangeAnchor.current = included[0].id
    announce(`${included.length} pages grouped.`)
  }

  function ungroup() {
    const next = [...blocks]
    next.splice(activeBlockIndex, 1, ...activeBlock.pages.map(single))
    edit('ungrouping', { blocks: next })
    clearMarks()
    announce(`${activeBlock.label} ungrouped.`)
  }

  function moveBlock(id, targetId, position) {
    if (busy || id === targetId) return
    const moved = blocks.find((block) => block.id === id)
    const next = blocks.filter((block) => block.id !== id)
    const target = next.findIndex((block) => block.id === targetId)
    if (!moved || target < 0) return
    const index = target + (position === 'after' ? 1 : 0)
    if (index === blocks.indexOf(moved)) return
    next.splice(index, 0, moved)
    edit('page move', { blocks: next })
    const pagePosition = next.slice(0, index).reduce((total, block) => total + block.pages.length, 0) + 1
    announce(`${moved.label || 'Page'} moved to position ${pagePosition}.`)
  }

  function movePageItem(id, targetBlockId, targetPageId, position) {
    if (busy) return
    const next = movePageBetweenBlocks(blocks, id, targetBlockId, targetPageId, position)
    if (next === blocks) return
    edit('page move', { blocks: next })
    const pagePosition = next.flatMap((block) => block.pages).findIndex((item) => item.id === id) + 1
    announce(`Page moved to position ${pagePosition}.`)
  }

  function moveActivePage(direction) {
    const position = direction < 0 ? 'before' : 'after'
    if (activeBlock.label) {
      movePageItem(activeId, activeBlock.id, activeBlock.pages[groupPageIndex + direction].id, position)
    } else {
      moveBlock(activeBlock.id, blocks[activeBlockIndex + direction].id, position)
    }
  }

  function editPage(id, label, update) {
    const next = blocks.map((block) => block.pages.some((item) => item.id === id)
      ? { ...block, pages: block.pages.map((item) => item.id === id ? update(item) : item) }
      : block)
    edit(label, { blocks: next })
  }

  function rotatePage() {
    editPage(activeId, 'page rotation', (item) => ({ ...item, turns: normalizeRotation(item.turns + 90) }))
    announce('Page rotated clockwise.')
  }

  function deletePage() {
    const remaining = activeBlock.pages.filter((item) => item.id !== activeId)
    const next = [...blocks]
    if (remaining.length) next[activeBlockIndex] = { ...activeBlock, pages: remaining }
    else next.splice(activeBlockIndex, 1)
    edit('page deletion', {
      blocks: next,
      activeId: (pages[pageIndex + 1] ?? pages[pageIndex - 1])?.id ?? null,
      sources: next.length ? sources : [],
    })
    if (rangeAnchor.current === activeId) rangeAnchor.current = null
    if (marked.has(activeId)) setMarked((current) => new Set([...current].filter((id) => id !== activeId)))
    if (!next.length) clearMarks()
    announce(`Page ${pageIndex + 1} deleted.`)
  }

  async function exportDocument() {
    if (operation.current || !pages.length) return
    beginOperation()
    announce('Preparing your PDF…')
    try {
      const bytes = await exportPdf(pages, sources)
      savePdf(bytes, pages[0].source.file.name.replace(/\.pdf$/i, '') + '-edited.pdf')
      announce('PDF export started.')
    } catch (error) {
      console.error(error)
      announce('The PDF could not be saved.', true)
    } finally {
      endOperation()
    }
  }

  async function signAndExport(certificate, password) {
    if (operation.current || !pages.length) return 'Open a PDF before signing.'
    beginOperation()
    try {
      const bytes = await exportPdf(pages, sources, { signing: true })
      const signed = await signPdf(bytes, certificate, password)
      savePdf(signed, pages[0].source.file.name.replace(/\.pdf$/i, '') + '-signed.pdf')
      announce('Signed PDF export started.')
      return null
    } catch (error) {
      if (error instanceof SigningCertificateError || error instanceof ExistingSignatureError) return error.message
      return 'The PDF could not be signed. Check that your certificate and its private key are supported.'
    } finally {
      endOperation()
    }
  }

  function startText() {
    const enabling = placing !== 'text'
    setPlacing(enabling ? 'text' : false)
    if (enabling) announce('Click the page to place text, or press Enter to use the upper left.')
  }

  function openText(position, annotation) {
    setPlacing(false)
    setPoint(position)
    setTextError('')
    draft.current.value = annotation?.value ?? ''
    draftSize.current.value = annotation?.size ?? 18
    textDialog.current.showModal()
    draft.current.focus()
  }

  function editAnnotation(item, kind, index) {
    viewPage(item.id)
    if (kind === 'text') openText({ ...item.text[index], id: item.id, index }, item.text[index])
    else setSignatureEdit({ id: item.id, index, annotation: item.signatures[index] })
  }

  function changeAnnotation(id, kind, index, label, changes) {
    const field = kind === 'text' ? 'text' : 'signatures'
    editPage(id, label, (item) => {
      const annotations = item[field] ?? []
      return { ...item, [field]: index === undefined ? [...annotations, changes]
        : changes === null ? annotations.filter((_, current) => current !== index)
          : annotations.map((annotation, current) => current === index ? { ...annotation, ...changes } : annotation) }
    })
  }

  function moveAnnotation(id, kind, index) {
    setPlacing({ id, kind, index, moving: true })
    announce('Click a new position on the page, or press Enter to use the upper left.')
  }

  function deleteAnnotation(id, kind, index) {
    changeAnnotation(id, kind, index, `${kind} deletion`, null)
    announce(kind === 'text' ? 'Text deleted.' : 'Signature deleted.')
  }

  function placeAnnotation(position) {
    if (placing === 'text') {
      openText(position)
      return
    }
    if (!placing || (placing.moving && placing.id !== position.id)) return
    const { id, x, y, angle } = position
    if (placing.moving) {
      changeAnnotation(id, placing.kind, placing.index, `${placing.kind} move`, { x, y })
      announce('Annotation moved.')
    } else {
      changeAnnotation(id, 'signature', undefined, 'signature placement', { ...placing.signature, x, y, angle })
      announce('Signature added.')
    }
    setPlacing(false)
  }

  function saveSignature(signature) {
    if (signatureEdit.annotation) {
      changeAnnotation(signatureEdit.id, 'signature', signatureEdit.index, 'signature resize', signature)
      announce('Signature updated.')
    } else {
      setPlacing({ signature })
      announce('Click the page to place the signature, or press Enter to use the upper left.')
    }
  }

  async function saveText(event) {
    event.preventDefault()
    if (placingBusy) return
    const value = draft.current.value.trim()
    const size = Number(new FormData(event.currentTarget).get('size'))
    setPlacingBusy(true)
    try {
      if (!value || !await supportsText(value)) {
        setTextError(value ? 'Use characters supported by the built-in Helvetica font.' : 'Enter some text.')
        return
      }
      if (!textDialog.current.open || !point) return
      const { id, index, x, y, angle } = point
      changeAnnotation(id, 'text', index, index === undefined ? 'text placement' : 'text edit', { x, y, angle, size, value })
      textDialog.current.close()
      announce(index === undefined ? 'Text added.' : 'Text updated.')
    } finally {
      setPlacingBusy(false)
    }
  }

  function stepZoom(direction) {
    const current = typeof zoom === 'number' ? zoom : zoomReadout
    const presets = direction > 0 ? zoomSteps : [...zoomSteps].reverse()
    setZoom(presets.find((level) => direction * (level - current) > 0) ?? (direction > 0 ? MAX_ZOOM : MIN_ZOOM))
  }

  return (
    <main className="app"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files') || signatureDialog.current?.open || certificateDialog.current?.open) return
        event.preventDefault()
        event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
        setFileOver(!busy)
      }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFileOver(false) }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files') || signatureDialog.current?.open || certificateDialog.current?.open) return
        event.preventDefault()
        setFileOver(false)
        importFiles([...event.dataTransfer.files], page ? 'merge' : 'open')
      }}>
      <input ref={input} type="file" accept=".pdf,application/pdf" aria-label="PDF files" multiple hidden onChange={(event) => {
        const files = [...event.currentTarget.files]
        event.currentTarget.value = ''
        importFiles(files, importMode.current)
      }} />

      <header className="titlebar">
        <a className="brand" href="./" aria-label="PDF Desk"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="31" height="31" /><span>PDF Desk</span></a>
        <nav aria-label="Tool groups" className="tool-tabs">
          {tools.map((item) => (
            <button key={item} type="button" aria-pressed={item === tool} onClick={() => { setTool(item); setPlacing(false) }}>{item}</button>
          ))}
        </nav>
        <div className="file-title">{page ? page.source.file.name : 'Untitled document'}</div>
        <div className="title-actions">
          <div className="history-actions" role="group" aria-label="Edit history">
            <button className="title-tool" type="button" aria-label="Undo" title="Undo (Ctrl or ⌘ + Z)"
              aria-keyshortcuts="Control+Z Meta+Z" disabled={busy || !past.length} onClick={() => changeHistory('undo')}><Icon name="undo" /></button>
            <button className="title-tool" type="button" aria-label="Redo" title="Redo (Ctrl + Y or ⌘ + Shift + Z)"
              aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z" disabled={busy || !future.length} onClick={() => changeHistory('redo')}><Icon name="redo" /></button>
          </div>
          <span className="privacy"><Icon name="lock" size={14} /> <span>Local only</span></span>
          <button className="title-tool" type="button" aria-label="Help" title="Help" onClick={() => helpDialog.current.showModal()}><Icon name="help" /></button>
          <button className="button export" type="button" disabled={disabled} aria-label="Export PDF" title="Export PDF" onClick={exportDocument}><Icon name="export" /> <span>Export</span></button>
        </div>
      </header>

      <div className="ribbon">
        <div className="commands" aria-label={`${tool} tools`}>
          <Command icon="folder" onClick={() => chooser('open')} disabled={busy}>Open PDF</Command>
          <span className="separator" aria-hidden="true" />
          {tool === 'Organize' && (
            <>
              <Command icon="layers" disabled={busy} onClick={() => chooser(page ? 'merge' : 'open')}>Merge PDFs</Command>
              <Command icon="plus" disabled={disabled} onClick={() => chooser('insert')}>Insert PDF</Command>
              <span className="separator" aria-hidden="true" />
              <Command icon="left" disabled={disabled || (groupPageIndex >= 0 ? groupPageIndex === 0 : activeBlockIndex < 1)}
                onClick={() => moveActivePage(-1)}>Move earlier</Command>
              <Command icon="right" disabled={disabled || (groupPageIndex >= 0 ? groupPageIndex === activeBlock.pages.length - 1 : activeBlockIndex === blocks.length - 1)}
                onClick={() => moveActivePage(1)}>Move later</Command>
              {groupPageIndex >= 0 && <>
                <Command icon="left" disabled={busy || activeBlockIndex === 0}
                  onClick={() => moveBlock(activeBlock.id, blocks[activeBlockIndex - 1].id, 'before')}>Move group earlier</Command>
                <Command icon="right" disabled={busy || activeBlockIndex === blocks.length - 1}
                  onClick={() => moveBlock(activeBlock.id, blocks[activeBlockIndex + 1].id, 'after')}>Move group later</Command>
              </>}
              <Command icon="rotate" disabled={disabled} onClick={rotatePage}>Rotate right</Command>
              <Command icon="trash" disabled={disabled} onClick={deletePage}>Delete page</Command>
              <span className="separator" aria-hidden="true" />
              <Command icon="layers" disabled={busy || !canGroup} onClick={groupPages}>Group</Command>
              <Command icon="layers" disabled={busy || !activeBlock?.label} onClick={ungroup}>Ungroup</Command>
              {marked.size > 0 && <Command icon="close" disabled={busy} onClick={clearMarks}>Clear selection</Command>}
            </>
          )}
          {tool === 'View' && (
            <>
              <Command icon="panel" pressed={paneVisible} onClick={() => setPaneVisible(!paneVisible)}>Thumbnails</Command>
              <Command icon="fitPage" pressed={zoom === 'page'} disabled={disabled} onClick={() => setZoom('page')}>Fit page</Command>
              <Command icon="fitWidth" pressed={zoom === 'width'} disabled={disabled} onClick={() => setZoom('width')}>Fit width</Command>
              <Command icon="page" pressed={zoom === 100} disabled={disabled} onClick={() => setZoom(100)}>Actual size</Command>
              <Command icon="settings" onClick={() => settingsDialog.current.showModal()}>View settings</Command>
            </>
          )}
          {tool === 'Annotate' && <>
            <Command icon="text" disabled={disabled || !previewReady} pressed={placing === 'text'} onClick={startText}>Add text</Command>
            <Command icon="signature" disabled={disabled || !previewReady} onClick={() => { setPlacing(false); setSignatureEdit({}) }}>Add signature</Command>
            <Command icon="lock" disabled={disabled} onClick={() => { setPlacing(false); certificateDialog.current.showModal() }}>Sign and export</Command>
          </>}
        </div>
      </div>

      <div className={`workspace${paneVisible ? '' : ' pane-hidden'}${fileOver ? ' file-over' : ''}`}>
        <Inspector blocks={blocks} activeId={activeId} marked={marked} visible={paneVisible} busy={busy}
          onChoose={chooseThumbnail} onMark={markBlock} onMove={moveBlock} onMovePage={movePageItem}
          onToggle={() => setPaneVisible(false)} />
        <Viewer pages={pages} pageIndex={pageIndex} marked={marked} layout={layout} zoom={zoom} placing={placing} busy={busy}
          scrollMode={scrollMode} wheelThreshold={sensitivities[sensitivity]} navigation={navigation}
          onVisiblePage={showVisiblePage} onPageTurn={turnPage} showAnnotations={tool === 'Annotate'} onEditAnnotation={editAnnotation}
          onChoose={() => chooser('open')} onSelect={choosePage} onPlace={placeAnnotation} onCancel={() => setPlacing(false)}
          onZoomReadout={setZoomReadout} onReady={setPreviewReady} />
        {fileOver && <div className="drop-overlay"><Icon name="upload" size={28} /> Drop PDFs here</div>}
      </div>

      <footer className="viewbar">
        <div className="viewbar-left">
          <div className="view-controls">
            <button className="small-icon" type="button" aria-label={paneVisible ? 'Collapse thumbnails' : 'Show thumbnails'}
              title={paneVisible ? 'Collapse thumbnails' : 'Show thumbnails'} aria-controls="page-pane" aria-expanded={paneVisible}
              onClick={() => setPaneVisible(!paneVisible)}><Icon name="panel" /></button>
            <ViewPicker layout={layout} onChange={(value) => { setLayout(value); setPlacing(false) }}
              onSettings={() => settingsDialog.current.showModal()} />
            <button className="small-icon page-turn-toggle" type="button" aria-label="Page turns"
              title="Toggle page-by-page scrolling" aria-pressed={scrollMode === 'page-turn'}
              onClick={() => changeScrollMode(scrollMode === 'page-turn' ? lastScrollMode.current : 'page-turn')}>
              <Icon name="pageTurn" size={16} /><span>Page turns</span>
            </button>
          </div>
          <span className={`status${status?.error ? ' error' : ''}${viewStatus ? '' : ' idle'}`} role="status">{viewStatus || 'Files stay on this device'}</span>
        </div>
        <div className="viewbar-group" aria-label="Page navigation">
          <button className="small-icon" type="button" aria-label="Previous page" disabled={disabled || pageIndex === 0}
            onClick={() => jumpToPage(pages[pageIndex - 1].id)}><Icon name="left" /></button>
          <span className="page-number" aria-live="polite">{page ? `${pageIndex + 1} / ${pages.length}` : '0 / 0'}</span>
          <button className="small-icon" type="button" aria-label="Next page" disabled={disabled || pageIndex === pages.length - 1}
            onClick={() => jumpToPage(pages[pageIndex + 1].id)}><Icon name="right" /></button>
        </div>
        <div className="viewbar-group zoom" aria-label="Zoom">
          <button className="small-icon" type="button" aria-label="Zoom out" title="Zoom out" disabled={disabled || zoom === MIN_ZOOM}
            onClick={() => stepZoom(-1)}><Icon name="minus" /></button>
          <select aria-label="Zoom level" disabled={disabled} value={zoom} onChange={(event) => {
            const value = event.target.value
            setZoom(value === 'page' || value === 'width' ? value : Number(value))
          }}>
            <option value="page">{zoom === 'page' && page ? `Fit page · ${zoomReadout}%` : 'Fit page'}</option>
            <option value="width">{zoom === 'width' && page ? `Fit width · ${zoomReadout}%` : 'Fit width'}</option>
            {fixedZooms.map((level) => <option value={level} key={level}>{level}%</option>)}
          </select>
          <button className="small-icon" type="button" aria-label="Zoom in" title="Zoom in" disabled={disabled || zoom === MAX_ZOOM}
            onClick={() => stepZoom(1)}><Icon name="plus" /></button>
          <button className="small-icon fit-shortcut" type="button" aria-label="Fit entire page" title="Fit entire page"
            aria-pressed={zoom === 'page'} disabled={disabled} onClick={() => setZoom('page')}><Icon name="fitPage" /></button>
        </div>
      </footer>

      <dialog ref={settingsDialog} aria-labelledby="view-settings-heading">
        <div className="dialog-heading"><h2 id="view-settings-heading">View settings</h2>
          <button className="small-icon" type="button" aria-label="Close view settings"
            onClick={() => settingsDialog.current.close()}><Icon name="close" /></button>
        </div>
        <fieldset className="view-settings">
          <legend>Scrolling</legend>
          <label>
            <input type="radio" name="scroll-mode" value="continuous" checked={scrollMode === 'continuous'}
              onChange={() => changeScrollMode('continuous')} />
            <span><strong>Continuous scrolling</strong><small>Scroll through the whole document as nearby pages load.</small></span>
          </label>
          <label>
            <input type="radio" name="scroll-mode" value="page-turn" checked={scrollMode === 'page-turn'}
              onChange={() => changeScrollMode('page-turn')} />
            <span><strong>Page-by-page scrolling</strong><small>Turn one page or grid at a time with the wheel, trackpad, or a swipe.</small></span>
          </label>
          <label>
            <input type="radio" name="scroll-mode" value="pagination" checked={scrollMode === 'pagination'}
              onChange={() => changeScrollMode('pagination')} />
            <span><strong>Pagination</strong><small>Use page navigation to move between pages or grids.</small></span>
          </label>
        </fieldset>
        <label htmlFor="page-turn-sensitivity">Page turn sensitivity</label>
        <select id="page-turn-sensitivity" className="settings-select" value={sensitivity}
          onChange={(event) => changeSensitivity(event.target.value)}>
          <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option>
        </select>
        <fieldset className="view-settings">
          <legend>Reload recovery</legend>
          <label>
            <input type="checkbox" checked={recoveryEnabled} disabled={!recoveryReady}
              onChange={(event) => changeRecovery(event.target.checked)} />
            <span><strong>Keep a local recovery copy</strong><small>Restore this tab after reloading. Turn this off to clear its saved copy.</small></span>
          </label>
          <p className="recovery-status" role="status">{
            recoveryStatus === 'failed' ? 'Recovery storage is unavailable. Export your PDF before reloading.'
              : recoveryStatus === 'saving' ? 'Updating the recovery copy…'
                : recoveryStatus === 'saved' ? 'Recovery copy saved on this device.'
                  : ''
          }</p>
        </fieldset>
      </dialog>

      <dialog ref={helpDialog}>
        <div className="dialog-heading"><h2>Using PDF Desk</h2><button className="small-icon" type="button" aria-label="Close help"
          onClick={() => helpDialog.current.close()}><Icon name="close" /></button></div>
        <ul>
          <li><strong>Merge PDFs</strong> appends files. <strong>Insert PDF</strong> places all its pages after the current page.</li>
          <li>Click a page and then Shift-click another to select the range in either view. Ctrl-click or Command-click toggles one page. Choose <strong>Group</strong> to move the selection as a block.</li>
          <li>Drag individual thumbnails within or between groups. Drag a group by its header to move it as a block.</li>
          <li>In <strong>Annotate</strong>, add text or a signature. Click a placed annotation to edit, move, or delete it.</li>
          <li>Choose <strong>Annotate → Sign and export</strong> to apply a digital signature with a .p12 or .pfx certificate. The certificate stays outside reload recovery.</li>
          <li>Use <strong>View</strong> at the bottom to choose a page grid or turn on Pagination in View settings. The zoom menu controls fit and magnification.</li>
          <li>Use <strong>Page turns</strong> in the bottom bar to flip pages while scrolling. Reload recovery saves a local copy of the workspace for this tab.</li>
          <li>Undo or redo up to 100 recent edits from the title bar. Opening a new PDF starts a new editing history.</li>
          <li>Choose <strong>Export</strong> to create and save the edited PDF on this device. If you delete a bookmarked page, its bookmark title is kept without the page link.</li>
        </ul>
        <p>Use unencrypted PDFs. Combining pages can affect interactive forms, and editing can invalidate signatures.</p>
        <p className="help-links"><a href="https://github.com/kemlewis/pdf-desk">Source on GitHub</a><a href="./LICENSE.txt">MIT License</a></p>
      </dialog>
      <dialog ref={textDialog} onClose={() => setPoint(null)}>
        <form onSubmit={saveText}>
          <div className="dialog-heading"><h2>{point?.index === undefined ? 'Add text' : 'Edit text'}</h2><button className="small-icon" type="button"
            aria-label="Cancel adding text" onClick={() => textDialog.current.close()}><Icon name="close" /></button></div>
          <label htmlFor="annotation-text">Text</label><input ref={draft} id="annotation-text" maxLength={160} required autoComplete="off" />
          <label htmlFor="annotation-size">Size (pt)</label>
          <input ref={draftSize} id="annotation-size" name="size" type="number" min={6} max={96} defaultValue={18} required />
          {textError && <p className="error" role="alert">{textError}</p>}
          <div className="dialog-actions">
            {point?.index !== undefined && <>
              <button className="button neutral" type="button" disabled={placingBusy}
                onClick={() => { moveAnnotation(point.id, 'text', point.index); textDialog.current.close() }}>Move</button>
              <button className="button neutral" type="button" disabled={placingBusy}
                onClick={() => { deleteAnnotation(point.id, 'text', point.index); textDialog.current.close() }}>Delete</button>
            </>}
            <button className="button neutral" type="button" onClick={() => textDialog.current.close()}>Cancel</button>
            <button className="button primary" type="submit" disabled={placingBusy}>{point?.index === undefined ? 'Place text' : 'Save text'}</button>
          </div>
        </form>
      </dialog>
      {signatureEdit && <SignatureDialog dialogRef={signatureDialog} annotation={signatureEdit.annotation} onSave={saveSignature}
        onMove={() => moveAnnotation(signatureEdit.id, 'signature', signatureEdit.index)}
        onDelete={() => deleteAnnotation(signatureEdit.id, 'signature', signatureEdit.index)}
        onClose={() => setSignatureEdit(null)} />}
      <CertificateDialog dialogRef={certificateDialog} onSign={signAndExport} />
    </main>
  )
}
