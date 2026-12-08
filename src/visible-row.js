export function firstVisibleRow(rows, activeIndex, top, height) {
  const bottom = top + height
  let first
  for (const row of rows) {
    const overlap = Math.min(row.end, bottom) - Math.max(row.start, top)
    const minimumVisible = Math.min(row.size, height) / 4
    if (overlap <= 0 || overlap < minimumVisible) continue
    if (row.index === activeIndex) return undefined
    first ??= row.index
  }
  return first
}
