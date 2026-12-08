import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Icon } from './Icon'
import { TextEditor } from './TextEditor'
import { CommentEditor } from './CommentEditor'
import { SignatureBox } from './SignatureBox'
import { commentSize } from './annotations'
import { pageViewport, renderPage } from './render-page'
import { firstVisibleRow } from './visible-row'
import { wheelPageTurn } from './page-turn'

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
      ({ canvas }) => { if (current) target.replaceChildren(canvas) },
      () => {},
    )
    return () => {
      current = false
      render.cancel()
    }
  }, [pdfPage, page])
  return <span ref={element} className="thumbnail" aria-hidden="true" />
}

export function Inspector({ blocks, activeId, marked, visible, busy, onChoose, onMark, onMove, onMovePage, onToggle }) {
  const [collapsed, setCollapsed] = useState(new Set())
  const [drop, setDrop] = useState(null)
  const dragging = useRef(null)
  const items = useRef(null)
  const active = useRef(null)
  const pageCount = blocks.reduce((count, block) => count + block.pages.length, 0)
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

  function dragStart(event, blockId, pageId) {
    if (busy) {
      event.preventDefault()
      return
    }
    dragging.current = { blockId, pageId }
    event.dataTransfer.setData(pageDragType, String(pageId ?? blockId))
    event.dataTransfer.effectAllowed = 'move'
  }

  function endDrag() {
    dragging.current = null
    setDrop(null)
  }

  function dragOver(event, blockId, pageId) {
    const source = dragging.current
    if (!source || (pageId !== undefined && source.pageId === undefined)) return
    event.stopPropagation()
    if (source.pageId === pageId && source.blockId === blockId) {
      setDrop(null)
      return
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const slot = event.currentTarget.getBoundingClientRect()
    const position = event.clientY < slot.top + slot.height / 2 ? 'before' : 'after'
    setDrop((previous) => previous?.blockId === blockId && previous.pageId === pageId && previous.position === position
      ? previous : { blockId, pageId, position })
    const list = items.current.getBoundingClientRect()
    if (event.clientY > list.bottom - 35) items.current.scrollBy(0, 26)
    if (event.clientY < list.top + 35) items.current.scrollBy(0, -26)
  }

  function dropBlock(event, blockId, pageId) {
    const source = dragging.current
    if (!source || (pageId !== undefined && source.pageId === undefined)) return
    event.preventDefault()
    event.stopPropagation()
    const slot = event.currentTarget.getBoundingClientRect()
    const position = event.clientY < slot.top + slot.height / 2 ? 'before' : 'after'
    if (source.pageId === undefined) onMove(source.blockId, blockId, position)
    else onMovePage(source.pageId, blockId, pageId, position)
    endDrag()
  }

  return (
    <aside className="inspector" id="page-pane" aria-label="Page thumbnails" hidden={!visible}>
      <div className="pane-heading">
        <div><h2>Pages</h2><span className="page-count">{marked.size ? `${marked.size} selected` : pageCount}</span></div>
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
            const count = block.pages.filter((page) => marked.has(page.id)).length
            const checked = count === block.pages.length
            const partlyChecked = count > 0 && !checked
            const folded = collapsed.has(block.id)
            const label = isGroup ? block.label : `page ${start}`
            return (
              <section key={block.id} aria-label={isGroup ? block.label : undefined}
                className={`page-block${count ? ' marked' : ''}${drop?.blockId === block.id && drop.pageId === undefined ? ` drop-${drop.position}` : ''}`}
                onDragOver={(event) => dragOver(event, block.id)} onDrop={(event) => dropBlock(event, block.id)}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setDrop((item) => item?.blockId === block.id ? null : item)
                }}
                onDragEnd={endDrag}>
                <div className={isGroup ? `group-heading${isActive ? ' active' : ''}` : 'single-selection'}
                  draggable={isGroup && !busy} onDragStart={(event) => dragStart(event, block.id)}>
                  <input type="checkbox" checked={checked} disabled={busy} aria-label={`Select ${label}`}
                    ref={(element) => { if (element) element.indeterminate = partlyChecked }}
                    onChange={(event) => onMark(block, event.nativeEvent.shiftKey)} />
                  {isGroup && (
                    <>
                      <button type="button" className="group-toggle" aria-expanded={!folded}
                        aria-label={`${folded ? 'Expand' : 'Collapse'} ${block.label}`} onClick={() => toggleGroup(block.id)}>
                        <Icon name={folded ? 'right' : 'down'} size={14} />
                      </button>
                      <button type="button" className="group-label" onClick={(event) => onChoose(block.pages[0].id, event)}>
                        <span>{block.label}</span><small>{block.pages.length} pages</small>
                      </button>
                    </>
                  )}
                </div>
                {(!isGroup || !folded) && block.pages.map((page, index) => (
                  <button key={page.id} type="button" className={`thumbnail-button${page.id === activeId ? ' active' : ''}${marked.has(page.id) ? ' marked' : ''}${drop?.pageId === page.id ? ` drop-${drop.position}` : ''}`}
                    ref={page.id === activeId ? active : null} aria-current={page.id === activeId ? 'page' : undefined}
                    aria-pressed={marked.has(page.id)}
                    aria-label={`Page ${start + index}, ${page.source.file.name}, original page ${page.number}`}
                    draggable={!busy}
                    onDragStart={(event) => dragStart(event, block.id, page.id)}
                    onDragOver={isGroup ? (event) => dragOver(event, block.id, page.id) : undefined}
                    onDrop={isGroup ? (event) => dropBlock(event, block.id, page.id) : undefined}
                    onClick={(event) => onChoose(page.id, event)}>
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

function PreviewPage({ page, pageNumber, width, height, placeholderHeight, zoom, active, selected, grid, placing, busy,
  onSelect, onPlace, onCancel, onZoomReadout, onReady, showAnnotations, onEditAnnotation,
  annotationEditor, onSaveAnnotation, onCloseAnnotation, onMoveAnnotation, onDeleteAnnotation,
  onChangeText, onSaveText, selectedSignature, onSelectSignature, onChangeSignature, onDeleteSignature, onDeselectSignature }) {
  const canvasHost = useRef(null)
  const [complete, setComplete] = useState(null)
  const { id, text, turns } = page
  const loaded = usePage(page)
  const pdfPage = loaded?.pdfPage
  const editing = showAnnotations && annotationEditor?.id === page.id ? annotationEditor : null
  const editingIndex = editing?.kind === 'text' ? editing.index : undefined
  const base = pdfPage ? pageViewport(pdfPage, page.turns, ACTUAL_SIZE) : null
  let scale = ACTUAL_SIZE
  if (base && typeof zoom === 'number') scale = ACTUAL_SIZE * zoom / 100
  if (base && zoom === 'width') scale = ACTUAL_SIZE * Math.max(0.05, width / base.width)
  if (base && zoom === 'page') {
    scale = ACTUAL_SIZE * Math.max(0.05, Math.min(width / base.width, height / base.height))
  }
  const currentPreview = complete?.id === id && complete.pdfPage === pdfPage && complete.scale === scale &&
    complete.text === text && complete.turns === turns
  const ready = Boolean(currentPreview && !complete.error)
  const error = loaded?.error || (currentPreview && complete.error)
  useEffect(() => {
    if (active) onZoomReadout(Math.round(100 * scale / ACTUAL_SIZE))
  }, [active, scale, onZoomReadout])
  useEffect(() => { if (active) onReady(ready) }, [active, ready, onReady])
  useEffect(() => {
    if (active && placing && ready) canvasHost.current?.focus({ preventScroll: true })
  }, [active, placing, ready])

  const canRender = width > 0
  useEffect(() => {
    if (!pdfPage || !canRender) return
    const target = canvasHost.current
    const viewport = pageViewport(pdfPage, turns, scale)
    const draw = renderPage(pdfPage, { text }, viewport, grid ? 1_500_000 : undefined, editingIndex, true)
    let current = true
    draw.ready.then(
      ({ canvas, regions }) => {
        if (!current) return
        target.replaceChildren(canvas)
        setComplete({ id, text, turns, pdfPage, scale, viewport, regions })
      },
      () => { if (current) setComplete({ id, text, turns, pdfPage, scale, error: true }) },
    )
    return () => {
      current = false
      draw.cancel()
    }
  }, [id, text, turns, pdfPage, scale, canRender, grid, editingIndex])

  function pick(horizontal, vertical) {
    const { viewport } = complete
    let left = horizontal * viewport.width
    let top = vertical * viewport.height
    if (placing === 'text') {
      left = Math.max(0, Math.min(left, viewport.width - 100))
      top = Math.min(top + 18 * viewport.scale * pdfPage.userUnit * .85, viewport.height - 25)
    }
    if (placing === 'comment' || placing?.kind === 'comment') {
      const half = Math.min(commentSize * viewport.scale * pdfPage.userUnit, viewport.width, viewport.height) / 2
      left = Math.max(half, Math.min(left, viewport.width - half))
      top = Math.max(half, Math.min(top, viewport.height - half))
    }
    const [x, y] = viewport.convertToPdfPoint(left, top)
    const dimensions = placing === 'text' ? {
      boxWidth: Math.max(24, Math.min(240, Math.floor((viewport.width - left) / viewport.scale / pdfPage.userUnit))),
      boxHeight: Math.max(18, Math.min(78, Math.floor((viewport.height - top) / viewport.scale / pdfPage.userUnit + 18 * .85))),
    } : {}
    onPlace({ id: page.id, x, y, angle: viewport.rotation, ...dimensions })
  }

  const placingHere = placing && ready && (active || placing === 'comment')
  const placementLabel = placing === 'comment' ? 'Place comment on this page'
    : placing === 'text' ? 'Place text on this page'
    : placing?.moving ? 'Move annotation on this page' : 'Place signature on this page'
  const viewport = complete?.id === page.id ? complete.viewport : null
  const pins = page.comments ?? []
  const newComment = editing?.kind === 'comment' && editing.index === undefined ? editing : null
  const points = viewport && pdfPage ? viewport.scale * pdfPage.userUnit : 1
  return (
    <div className={`${grid ? 'grid-page' : 'single-preview'}${active ? ' active' : ''}${selected ? ' marked' : ''}`}
      aria-busy={!ready && !error} style={placeholderHeight && !ready ? { minHeight: placeholderHeight } : undefined}>
      <div className="annotation-surface">
      <div ref={canvasHost} className={`page-canvas${placingHere ? ' placing' : ''}${ready ? '' : ' pending'}`}
        role="button"
        aria-label={placingHere ? placementLabel : grid ? `View page ${pageNumber}` : `Preview of page ${pageNumber}`}
        aria-current={active ? 'page' : undefined}
        aria-hidden={!ready}
        aria-disabled={busy || undefined}
        aria-pressed={placingHere ? undefined : selected}
        tabIndex={ready && !busy ? 0 : undefined}
        onClick={(event) => {
          if (!ready || busy) return
          if (placingHere && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
            const rect = event.currentTarget.getBoundingClientRect()
            pick((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
          } else onSelect(page.id, event)
        }}
        onKeyDown={(event) => {
          if (!ready || busy) return
          if (placingHere && event.key === 'Escape') onCancel()
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (placingHere && !event.shiftKey && !event.ctrlKey && !event.metaKey) pick(0.08, 0.12)
            else onSelect(page.id, event)
          }
        }} />
        {ready && showAnnotations && !placing && !busy && !editing && complete.regions.map(({ kind, index, x, y, angle, width, height, baseline }) => {
          const label = `Edit text: ${page.text[index].value}`
          return <button key={`${kind}-${index}`} type="button" className="annotation-hit" aria-label={label} title={label}
            style={{ left: x, top: y, width: Math.max(width, 14), height: Math.max(height, 14),
              transform: `rotate(${angle}deg)${kind === 'text' ? ` translateY(-${baseline}px)` : ''}` }}
            onClick={(event) => {
              if (event.shiftKey || event.ctrlKey || event.metaKey) onSelect(page.id, event)
              else onEditAnnotation(page, kind, index)
            }} />
        })}
        {viewport && (page.signatures ?? []).map((signature, index) => (
          <SignatureBox key={index} signature={signature} index={index} viewport={viewport} points={points}
            interactive={showAnnotations && !busy && !placing && !editing}
            selected={selectedSignature?.id === page.id && selectedSignature.index === index}
            onSelect={() => onSelectSignature(page.id, index)} onPageSelect={(event) => onSelect(page.id, event)}
            onChange={(changes) => onChangeSignature(page.id, index, changes)}
            onDelete={() => onDeleteSignature(page.id, index)} onDeselect={onDeselectSignature} />
        ))}
        {ready && (newComment ? [...pins, newComment] : pins).map((comment, index) => {
          const [x, y] = viewport.convertToViewportPoint(comment.x, comment.y)
          const draft = comment === newComment
          const label = draft ? 'New sticky note' : `Edit comment: ${comment.value.replace(/\s+/g, ' ').slice(0, 64)}`
          return <button key={comment.uuid ?? 'new'} className="comment-pin" type="button"
            aria-label={label} title={label} aria-hidden={draft || undefined}
            aria-expanded={editing?.kind === 'comment' && editing.index === index}
            tabIndex={placing || editing || busy ? -1 : undefined}
            style={{ left: x, top: y, width: Math.max(22, commentSize * points), pointerEvents: placing || draft ? 'none' : undefined }}
            disabled={busy || draft}
            onClick={(event) => {
              if (event.shiftKey || event.ctrlKey || event.metaKey) onSelect(page.id, event)
              else onEditAnnotation(page, 'comment', index)
            }}><Icon name="comment" size={15} /></button>
        })}
        {editing?.kind === 'text' && viewport && <TextEditor key={editing.index ?? 'new'} annotation={editing}
          viewport={viewport} points={points} onChange={onChangeText} onSave={onSaveText} onClose={onCloseAnnotation} />}
        {editing?.kind === 'comment' && viewport && <CommentEditor key={editing.index ?? 'new'} annotation={editing}
          viewport={viewport}
          onSave={onSaveAnnotation} onClose={onCloseAnnotation} onMove={onMoveAnnotation} onDelete={onDeleteAnnotation} />}
      </div>
      {grid && <span aria-hidden="true" className="grid-page-number">{pageNumber}</span>}
      {!ready && <p className="render-status" role="status">{error ? 'This page could not be previewed.' : 'Rendering page…'}</p>}
    </div>
  )
}

function ContinuousPages({ view, bounds, pages, pageIndex, marked, layout, cellWidth, cellHeight, navigation, onVisiblePage, ...preview }) {
  const { columns, rows } = layout
  const grid = columns * rows > 1
  const width = grid ? cellWidth - 12 : bounds.width - 40
  const height = grid ? cellHeight - 28 : bounds.height - 36
  let estimate = height
  if (preview.zoom === 'width') estimate = width * 1.35
  if (typeof preview.zoom === 'number') estimate = 1056 * preview.zoom / 100
  const rowHeight = Math.max(grid ? cellHeight : 90, estimate + (grid ? 28 : 0))

  // Annotation edits replace page objects without changing the order or size of the rows.
  const pageGeometry = useMemo(() => pages.map(({ id, turns }) => `${id}.${turns}`).join(','), [pages])
  const getItemKey = useMemo(() => {
    const pageKeys = pageGeometry.split(',')
    return (index) => pageKeys.slice(index * columns, (index + 1) * columns).join(',')
  }, [pageGeometry, columns])

  const virtualizer = useVirtualizer({
    count: Math.ceil(pages.length / columns),
    getScrollElement: () => view.current,
    estimateSize: () => rowHeight,
    getItemKey,
    overscan: 1,
    paddingStart: 14,
    paddingEnd: 14,
    gap: 12,
  })

  const scrollToCurrent = useEffectEvent(() => {
    if (pageIndex >= 0) virtualizer.scrollToIndex(Math.floor(pageIndex / columns), { align: 'auto' })
  })
  useLayoutEffect(() => {
    virtualizer.measure()
  }, [virtualizer, columns, rows, width, height, preview.zoom])
  useLayoutEffect(() => {
    if (bounds.width && bounds.height) scrollToCurrent()
  }, [pageGeometry, columns, rows, navigation, bounds.width, bounds.height, preview.zoom])

  const reportVisiblePage = useEffectEvent(() => {
    const element = view.current
    if (!element || preview.busy || preview.placing) return
    const nextRow = firstVisibleRow(
      virtualizer.getVirtualItems(), Math.floor(pageIndex / columns), element.scrollTop, element.clientHeight,
    )
    if (nextRow !== undefined) {
      const firstVisible = pages[nextRow * columns]
      if (firstVisible) onVisiblePage(firstVisible.id)
    }
  })
  useEffect(() => {
    const element = view.current
    let frame
    function onScroll() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(reportVisiblePage)
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      element.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [view])

  return (
    <div className="scroll-document" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((row) => {
        const start = row.index * columns
        return (
          <div key={row.key} data-index={row.index} ref={virtualizer.measureElement}
            className={grid ? 'scroll-row grid-stage scroll-grid' : 'scroll-row scroll-page'}
            style={{
              transform: `translateY(${row.start}px)`,
              '--columns': columns,
              '--cell-width': `${cellWidth}px`,
              '--cell-height': `${cellHeight}px`,
            }}>
            {pages.slice(start, start + columns).map((item, index) => (
              <PreviewPage key={item.id} {...preview} page={item} pageNumber={start + index + 1}
                active={start + index === pageIndex} selected={marked.has(item.id)} grid={grid}
                width={width} height={height} placeholderHeight={grid ? undefined : rowHeight} />
            ))}
          </div>
        )
      })}
    </div>
  )
}

export function Viewer({ pages, pageIndex, marked, layout, scrollMode, wheelThreshold, navigation, onVisiblePage, onPageTurn, onChoose, ...preview }) {
  const view = useRef(null)
  const touchStart = useRef(null)
  const [bounds, setBounds] = useState({ width: 0, height: 0 })
  const { columns, rows } = layout
  const page = pages[pageIndex]
  const capacity = columns * rows
  const grid = capacity > 1
  const start = Math.floor(Math.max(0, pageIndex) / capacity) * capacity
  const continuous = scrollMode === 'continuous'
  const pageTurns = scrollMode === 'page-turn'
  const turnFromWheel = useEffectEvent(onPageTurn)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setBounds({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(view.current)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (!continuous) view.current.scrollTo(0, 0)
  }, [continuous, start, columns, rows])
  useEffect(() => {
    if (!pageTurns) return
    const element = view.current
    const gesture = { lastEvent: -Infinity, lastTurn: -Infinity, direction: 0, distance: 0 }
    function wheel(event) {
      if (event.target.closest('.inline-text-editor, .inline-comment-editor') || event.ctrlKey || event.shiftKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      event.preventDefault()
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1
      const direction = wheelPageTurn(gesture, event.deltaY * scale, event.timeStamp, wheelThreshold)
      if (direction) turnFromWheel(direction)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [pageTurns, wheelThreshold])

  const cellWidth = Math.max(75, (bounds.width - 28 - (columns - 1) * 12) / columns)
  const cellHeight = Math.max(90, (bounds.height - 28 - (rows - 1) * 12) / rows)

  return (
    <section ref={view} className={`viewer${page ? '' : ' empty-viewer'}${continuous && page ? ' continuous-view' : ''}${pageTurns ? ' page-turn-view' : ''}`}
      aria-label="Document view" tabIndex={page ? 0 : undefined}
      onKeyDown={(event) => {
        if (!pageTurns || event.target.closest('.inline-text-editor, .inline-comment-editor') || !['PageUp', 'PageDown'].includes(event.key)) return
        event.preventDefault()
        onPageTurn(event.key === 'PageDown' ? 1 : -1)
      }}
      onTouchStart={(event) => {
        touchStart.current = pageTurns && !event.target.closest('.inline-text-editor, .inline-comment-editor, .placed-signature') && event.touches.length === 1
          ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
          : null
      }}
      onTouchCancel={() => { touchStart.current = null }}
      onTouchEnd={(event) => {
        const start = touchStart.current
        touchStart.current = null
        if (!pageTurns || !start || event.touches.length || !event.changedTouches.length) return
        const { clientX, clientY } = event.changedTouches[0]
        const delta = start.y - clientY
        if (Math.abs(delta) >= 40 && Math.abs(delta) > Math.abs(start.x - clientX)) onPageTurn(Math.sign(delta))
      }}>
      {!page ? (
        <div className="empty-state">
          <div className="empty-art" aria-hidden="true"><Icon name="page" size={35} /></div>
          <h1>Open a PDF to start</h1>
          <p>Drop PDF files here to merge or organize their pages.</p>
          <button type="button" className="button primary" disabled={preview.busy} onClick={onChoose}><Icon name="folder" /> Choose PDF files</button>
        </div>
      ) : continuous ? (
        <ContinuousPages {...preview} view={view} bounds={bounds} pages={pages} pageIndex={pageIndex} layout={layout}
          marked={marked} navigation={navigation} onVisiblePage={onVisiblePage} cellWidth={cellWidth} cellHeight={cellHeight} />
      ) : grid ? (
        <div className="grid-stage" style={{ '--columns': columns, '--cell-width': `${cellWidth}px`, '--cell-height': `${cellHeight}px` }}>
          {pages.slice(start, start + capacity).map((item, index) => (
            <PreviewPage key={item.id} {...preview} page={item} pageNumber={start + index + 1} active={item.id === page.id}
              selected={marked.has(item.id)} grid width={cellWidth - 12} height={cellHeight - 28} />
          ))}
        </div>
      ) : (
        <div className="document-stage">
          <PreviewPage {...preview} page={page} pageNumber={pageIndex + 1} active selected={marked.has(page.id)}
            width={bounds.width - 40} height={bounds.height - 36} />
        </div>
      )}
    </section>
  )
}
