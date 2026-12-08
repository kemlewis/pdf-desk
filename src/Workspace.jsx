import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { pageViewport, renderPage } from './render-page'

export const ACTUAL_SIZE = 96 / 72
export const MIN_ZOOM = 25
export const MAX_ZOOM = 400
const pageDragType = 'application/x-pdf-desk-block'

function usePage(page, visible = true) {
  const [loaded, setLoaded] = useState(null)
  const source = page?.source
  const number = page?.number
  useEffect(() => {
    if (!source || !visible) return
    let current = true
    source.document.getPage(number).then(
      (pdfPage) => { if (current) setLoaded({ source, number, pdfPage }) },
      () => { if (current) setLoaded({ source, number, error: true }) },
    )
    return () => { current = false }
  }, [source, number, visible])
  return loaded?.source === source && loaded?.number === number ? loaded : null
}

function Thumbnail({ page }) {
  const element = useRef(null)
  const [visible, setVisible] = useState(false)
  const pdfPage = usePage(page, visible)?.pdfPage
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '160px' })
    observer.observe(element.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!pdfPage) return
    const target = element.current
    const base = pageViewport(pdfPage, page.turns, 1)
    const viewport = pageViewport(pdfPage, page.turns, Math.min(68 / base.width, 54 / base.height))
    const render = renderPage(pdfPage, page, viewport)
    let current = true
    render.ready.then(
      (canvas) => { if (current) target.replaceChildren(canvas) },
      () => {},
    )
    return () => {
      current = false
      render.cancel()
    }
  }, [pdfPage, page])
  return <span ref={element} className="thumbnail" aria-hidden="true" />
}

export function Inspector({ blocks, activeId, marked, visible, busy, onChoose, onMark, onMove, onToggle }) {
  const [collapsed, setCollapsed] = useState(new Set())
  const [drop, setDrop] = useState(null)
  const dragging = useRef(null)
  const items = useRef(null)
  const active = useRef(null)
  const pageCount = blocks.reduce((count, block) => count + block.pages.length, 0)
  const markedCount = blocks.reduce((count, block) => count + (marked.has(block.id) ? block.pages.length : 0), 0)
  let number = 0

  useEffect(() => {
    if (visible) active.current?.scrollIntoView({ block: 'nearest' })
  }, [activeId, blocks, visible, collapsed])

  function toggleGroup(id) {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function dragStart(event, id) {
    if (busy) {
      event.preventDefault()
      return
    }
    dragging.current = id
    event.dataTransfer.setData(pageDragType, String(id))
    event.dataTransfer.effectAllowed = 'move'
  }

  function endDrag() {
    dragging.current = null
    setDrop(null)
  }

  function dragOver(event, id) {
    if (dragging.current === null || dragging.current === id) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const slot = event.currentTarget.getBoundingClientRect()
    const position = event.clientY < slot.top + slot.height / 2 ? 'before' : 'after'
    setDrop((previous) => previous?.id === id && previous.position === position ? previous : { id, position })
    const list = items.current.getBoundingClientRect()
    if (event.clientY > list.bottom - 35) items.current.scrollBy(0, 26)
    if (event.clientY < list.top + 35) items.current.scrollBy(0, -26)
  }

  function dropBlock(event, id) {
    if (dragging.current === null) return
    event.preventDefault()
    event.stopPropagation()
    const slot = event.currentTarget.getBoundingClientRect()
    onMove(dragging.current, id, event.clientY < slot.top + slot.height / 2 ? 'before' : 'after')
    endDrag()
  }

  return (
    <aside className="inspector" id="page-pane" aria-label="Page thumbnails" hidden={!visible}>
      <div className="pane-heading">
        <div><h2>Pages</h2><span className="page-count">{markedCount ? `${markedCount} selected` : pageCount}</span></div>
        <button className="small-icon" type="button" aria-label="Hide thumbnails" title="Hide thumbnails" onClick={onToggle}>
          <Icon name="close" size={16} />
        </button>
      </div>
      {pageCount ? (
        <div className="thumbnail-list" aria-label="Document pages" ref={items}>
          {blocks.map((block) => {
            const isGroup = Boolean(block.label)
            const isActive = block.pages.some((page) => page.id === activeId)
            const start = number + 1
            number += block.pages.length
            const checked = marked.has(block.id)
            const folded = collapsed.has(block.id)
            const label = isGroup ? block.label : `page ${start}`
            return (
              <section key={block.id} aria-label={isGroup ? block.label : undefined}
                className={`page-block${checked ? ' marked' : ''}${drop?.id === block.id ? ` drop-${drop.position}` : ''}`}
                onDragOver={(event) => dragOver(event, block.id)} onDrop={(event) => dropBlock(event, block.id)}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setDrop((item) => item?.id === block.id ? null : item)
                }}
                onDragEnd={endDrag}>
                <div className={isGroup ? `group-heading${isActive ? ' active' : ''}` : 'single-selection'}
                  draggable={isGroup && !busy} onDragStart={(event) => dragStart(event, block.id)}>
                  <input type="checkbox" checked={checked} disabled={busy} aria-label={`Select ${label}`}
                    onChange={(event) => onMark(block.id, event.nativeEvent.shiftKey)} />
                  {isGroup && (
                    <>
                      <button type="button" className="group-toggle" aria-expanded={!folded}
                        aria-label={`${folded ? 'Expand' : 'Collapse'} ${block.label}`} onClick={() => toggleGroup(block.id)}>
                        <Icon name={folded ? 'right' : 'down'} size={14} />
                      </button>
                      <button type="button" className="group-label" onClick={() => onChoose(block.pages[0].id)}>
                        <span>{block.label}</span><small>{block.pages.length} pages</small>
                      </button>
                    </>
                  )}
                </div>
                {(!isGroup || !folded) && block.pages.map((page, index) => (
                  <button key={page.id} type="button" className={`thumbnail-button${page.id === activeId ? ' active' : ''}`}
                    ref={page.id === activeId ? active : null} aria-current={page.id === activeId ? 'page' : undefined}
                    aria-label={`Page ${start + index}, ${page.source.file.name}, original page ${page.number}`}
                    draggable={!isGroup && !busy}
                    onDragStart={(event) => dragStart(event, block.id)}
                    onClick={(event) => {
                      if (event.shiftKey || event.ctrlKey || event.metaKey) onMark(block.id, event.shiftKey)
                      else onChoose(page.id)
                    }}>
                    <Thumbnail page={page} />
                    <span className="thumbnail-caption"><strong>{start + index}</strong><span title={page.source.file.name}>{page.source.file.name}</span></span>
                  </button>
                ))}
              </section>
            )
          })}
        </div>
      ) : (
        <div className="pane-empty"><Icon name="layers" size={23} /><p>Open a PDF to see its pages.</p></div>
      )}
    </aside>
  )
}

export function Viewer({ page, pageNumber, zoom, placing, busy, onChoose, onPlace, onCancel, onZoomReadout, onReady }) {
  const view = useRef(null)
  const canvasHost = useRef(null)
  const [bounds, setBounds] = useState({ width: 0, height: 0 })
  const [complete, setComplete] = useState(null)
  const loaded = usePage(page)
  const pdfPage = loaded?.pdfPage
  const base = pdfPage ? pageViewport(pdfPage, page.turns, ACTUAL_SIZE) : null
  let scale = ACTUAL_SIZE
  if (base && typeof zoom === 'number') scale = ACTUAL_SIZE * zoom / 100
  if (base && zoom === 'width') scale = ACTUAL_SIZE * Math.max(0.05, (bounds.width - 40) / base.width)
  if (base && zoom === 'page') {
    scale = ACTUAL_SIZE * Math.max(0.05, Math.min((bounds.width - 40) / base.width, (bounds.height - 36) / base.height))
  }
  const ready = complete?.page === page && complete?.pdfPage === pdfPage && complete?.scale === scale && !complete?.error
  const error = loaded?.error || (complete?.page === page && complete?.scale === scale && complete?.error)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setBounds({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(view.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => { onZoomReadout(Math.round(100 * scale / ACTUAL_SIZE)) }, [scale, onZoomReadout])
  useEffect(() => { onReady(Boolean(ready)) }, [ready, onReady])
  useEffect(() => {
    view.current.scrollTo(0, 0)
  }, [page?.id])
  useEffect(() => {
    if (placing && ready) canvasHost.current?.focus()
  }, [placing, ready])

  useEffect(() => {
    if (!pdfPage || !bounds.width) return
    const target = canvasHost.current
    const viewport = pageViewport(pdfPage, page.turns, scale)
    const draw = renderPage(pdfPage, page, viewport)
    let current = true
    draw.ready.then(
      (canvas) => {
        if (!current) return
        target.replaceChildren(canvas)
        setComplete({ page, pdfPage, scale, viewport })
      },
      () => { if (current) setComplete({ page, pdfPage, scale, error: true }) },
    )
    return () => {
      current = false
      draw.cancel()
    }
  }, [page, pdfPage, scale, Boolean(bounds.width)])

  function pick(horizontal, vertical) {
    const { viewport } = complete
    const [x, y] = viewport.convertToPdfPoint(horizontal * viewport.width, vertical * viewport.height)
    onPlace({ id: page.id, x, y, angle: viewport.rotation })
  }

  return (
    <section ref={view} className={`viewer${page ? '' : ' empty-viewer'}`} aria-label="Document view">
      {!page ? (
        <div className="empty-state">
          <div className="empty-art" aria-hidden="true"><Icon name="page" size={35} /></div>
          <h1>Open a PDF to start</h1>
          <p>Drop PDF files here to merge or organize their pages.</p>
          <button type="button" className="button primary" disabled={busy} onClick={onChoose}><Icon name="folder" /> Choose PDF files</button>
        </div>
      ) : (
        <div className="document-stage" aria-busy={!ready && !error}>
          <div ref={canvasHost} className={`page-canvas${placing && ready ? ' placing' : ''}${ready ? '' : ' pending'}`}
            role={placing && ready ? 'button' : 'img'}
            aria-label={placing && ready ? 'Place text on this page' : `Preview of page ${pageNumber}`}
            aria-hidden={!ready}
            tabIndex={placing && ready ? 0 : undefined}
            onClick={(event) => {
              if (!placing || !ready || busy) return
              const rect = event.currentTarget.getBoundingClientRect()
              pick((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
            }}
            onKeyDown={(event) => {
              if (!placing || !ready || busy) return
              if (event.key === 'Escape') onCancel()
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                pick(0.08, 0.12)
              }
            }} />
          {!ready && <p className="render-status" role="status">{error ? 'This page could not be previewed.' : 'Rendering page…'}</p>}
        </div>
      )}
    </section>
  )
}
