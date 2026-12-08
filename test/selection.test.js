import assert from 'node:assert/strict'
import test from 'node:test'
import { groupSelectedPages, pageRange } from '../src/selection.js'

const pages = Array.from({ length: 8 }, (_, index) => ({ id: index + 1 }))
const ids = (group) => group.pages.map((page) => page.id)

test('a page range includes both endpoints in document order, regardless of click direction', () => {
  const reordered = [pages[2], pages[0], pages[1], ...pages.slice(3)]
  assert.deepEqual(pageRange(reordered, 3, 5), [3, 1, 2, 4, 5])
  assert.deepEqual(pageRange(reordered, 5, 3), [3, 1, 2, 4, 5])
  assert.deepEqual(pageRange(reordered, 4, 4), [4])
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
