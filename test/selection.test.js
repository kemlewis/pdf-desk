import assert from 'node:assert/strict'
import test from 'node:test'
import { groupSelectedPages, movePageBetweenBlocks, pageRange } from '../src/selection.js'

const pages = Array.from({ length: 8 }, (_, index) => ({ id: index + 1 }))
const ids = (group) => group.pages.map((page) => page.id)

test('a page range includes both endpoints in document order, regardless of click direction', () => {
  const reordered = [pages[2], pages[0], pages[1], ...pages.slice(3)]
  assert.deepEqual(pageRange(reordered, 3, 5), [3, 1, 2, 4, 5])
  assert.deepEqual(pageRange(reordered, 5, 3), [3, 1, 2, 4, 5])
  assert.deepEqual(pageRange(reordered, 4, 4), [4])
})

test('moving individual pages works within and across groups with flat membership', () => {
  const first = { id: 'group-1', label: 'Group 1', pages: pages.slice(0, 3) }
  const second = { id: 'group-2', label: 'Group 2', pages: pages.slice(3, 6) }
  const single = { id: 7, pages: [pages[6]] }
  const original = [first, second, single]
  const reordered = movePageBetweenBlocks(original, 1, first.id, 3, 'after')
  assert.deepEqual(reordered.map(ids), [[2, 3, 1], [4, 5, 6], [7]])
  const moved = movePageBetweenBlocks(reordered, 3, second.id, 5, 'before')
  assert.deepEqual(moved.map(ids), [[2, 1], [4, 3, 5, 6], [7]])
  const ungrouped = movePageBetweenBlocks(moved, 3, 7, undefined, 'before')
  assert.deepEqual(ungrouped.map(ids), [[2, 1], [4, 5, 6], [3], [7]])
  assert.equal(ungrouped[2].id, 3)
  assert.equal(movePageBetweenBlocks(ungrouped, 3, 7, undefined, 'before'), ungrouped)
})

test('grouping part of an existing group only moves the selected pages', () => {
  const original = { id: 'old group', pages: pages.slice(0, 5) }
  const untouched = { id: 6, pages: [pages[5]] }
  const second = { id: 'second group', pages: pages.slice(6) }
  const marked = new Set([2, 4, 7])
  const group = { id: 'new group', pages: pages.filter((page) => marked.has(page.id)) }
  const blocks = groupSelectedPages([original, untouched, second], marked, group, (remaining) => ({
    id: 'continued group',
    pages: remaining,
  }))
  assert.deepEqual(blocks.map(ids), [[1], [2, 4, 7], [3, 5], [6], [8]])
  assert.equal(blocks[0].id, original.id)
  assert.equal(blocks[3], untouched)
})
