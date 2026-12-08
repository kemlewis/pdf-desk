export function pageRange(pages, anchorId, targetId) {
  const anchor = pages.findIndex((page) => page.id === anchorId)
  const target = pages.findIndex((page) => page.id === targetId)
  if (target < 0) return []
  if (anchor < 0) return [targetId]
  return pages.slice(Math.min(anchor, target), Math.max(anchor, target) + 1).map((page) => page.id)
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
