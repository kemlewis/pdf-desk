export function pageRange(pages, anchorId, targetId) {
  const anchor = pages.findIndex((page) => page.id === anchorId)
  const target = pages.findIndex((page) => page.id === targetId)
  if (target < 0) return []
  if (anchor < 0) return [targetId]
  return pages.slice(Math.min(anchor, target), Math.max(anchor, target) + 1).map((page) => page.id)
}

export function parsePageSelection(value, pages) {
  if (!value.trim()) return { error: 'Enter at least one page number or range.' }

  const marked = new Set()
  for (const entry of value.split(',')) {
    const match = entry.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/)
    if (!match) return { error: 'Use comma-separated page numbers and ranges, like 2, 8, 20–25.' }

    const start = Number(match[1])
    const end = Number(match[2] ?? match[1])
    if (start < 1 || end < 1 || start > pages.length || end > pages.length) {
      return { error: `Enter page numbers between 1 and ${pages.length}.` }
    }
    if (end < start) return { error: 'Put the lower page number first in each range.' }

    for (let index = start - 1; index < end; index++) marked.add(pages[index].id)
  }
  return { marked }
}

export function groupSelectedPages(blocks, marked, group, createContinuation) {
  const next = []
  let placed = false
  for (const block of blocks) {
    const first = block.pages.findIndex((page) => marked.has(page.id))
    if (first < 0) {
      next.push(block)
      continue
    }

    if (!placed) {
      const before = block.pages.slice(0, first)
      const after = block.pages.slice(first).filter((page) => !marked.has(page.id))
      if (before.length) next.push({ ...block, pages: before })
      next.push(group)
      if (after.length) {
        next.push(before.length ? createContinuation(after) : { ...block, pages: after })
      }
      placed = true
    } else {
      const remaining = block.pages.filter((page) => !marked.has(page.id))
      if (remaining.length) next.push({ ...block, pages: remaining })
    }
  }
  return next
}

export function movePageBetweenBlocks(blocks, pageId, targetBlockId, targetPageId, position) {
  const source = blocks.find((block) => block.pages.some((page) => page.id === pageId))
  const target = blocks.find((block) => block.id === targetBlockId)
  if (!source || !target || targetPageId === pageId || (source === target && !source.label)) return blocks
  if (targetPageId != null && !target.pages.some((item) => item.id === targetPageId)) return blocks
  const page = source.pages.find((item) => item.id === pageId)
  const remaining = source.pages.filter((item) => item.id !== pageId)
  const after = position === 'after'
  const next = blocks.flatMap((block) => {
    if (block === target && block.label) {
      const destination = [...(block === source ? remaining : block.pages)]
      const index = targetPageId == null ? (after ? destination.length : 0)
        : destination.findIndex((item) => item.id === targetPageId) + Number(after)
      destination.splice(index, 0, page)
      return destination.every((item, index) => item === block.pages[index]) ? [block] : [{ ...block, pages: destination }]
    }
    if (block === source) return remaining.length ? [{ ...block, pages: remaining }] : []
    if (block === target) {
      const single = source.label ? { id: page.id, pages: [page] } : source
      return after ? [block, single] : [single, block]
    }
    return [block]
  })
  return next.length === blocks.length && next.every((block, index) => block === blocks[index]) ? blocks : next
}
