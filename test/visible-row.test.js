import assert from 'node:assert/strict'
import test from 'node:test'
import { firstVisibleRow } from '../src/visible-row.js'

const row = (index, start, end) => ({ index, start, end, size: end - start })

test('the page counter advances when only a sliver of the previous page is visible', () => {
  const rows = [row(998, 400, 1044), row(999, 1056, 1700)]
  assert.equal(firstVisibleRow(rows, 998, 1034, 680), 999)
})

test('the counter keeps the selected row while it is substantially visible', () => {
  const rows = [row(0, 0, 800), row(1, 812, 1500), row(2, 1512, 2100)]
  assert.equal(firstVisibleRow(rows, 1, 624, 680), undefined)
  assert.equal(firstVisibleRow(rows, 2, 624, 680), 0)
})
