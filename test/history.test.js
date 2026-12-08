import assert from 'node:assert/strict'
import test from 'node:test'
import { createHistory, recordEdit, stepHistory } from '../src/history.js'

test('undoing a merge restores the original page order and source set, and redo restores both', () => {
  const original = { id: 1 }
  const imported = { id: 2 }
  const initial = createHistory([original], ['original.pdf'], original.id)
  const merged = recordEdit(initial, 'PDF merge', { blocks: [original, imported], sources: ['original.pdf', 'extra.pdf'], activeId: imported.id })
  const reordered = recordEdit(merged, 'page move', { blocks: [imported, original] })
  const undone = stepHistory(stepHistory(reordered, 'undo'), 'undo')

  assert.equal(undone.current, initial.current)
  const redone = stepHistory(stepHistory(undone, 'redo'), 'redo')
  assert.deepEqual(redone, reordered)
})

test('a new edit drops the redo branch and undo history retains at most 100 edits', () => {
  let history = createHistory()
  for (let index = 0; index <= 100; index++) {
    history = recordEdit(history, 'page move', { activeId: index })
  }
  assert.equal(history.past.length, 100)
  assert.equal(history.past[0].activeId, 0)

  const edited = recordEdit(stepHistory(history, 'undo'), 'page rotation', { activeId: 101 })
  assert.equal(stepHistory(edited, 'redo'), edited)
  assert.equal(stepHistory(edited, 'undo').current.activeId, 99)
})
