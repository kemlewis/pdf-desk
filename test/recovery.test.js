import assert from 'node:assert/strict'
import test from 'node:test'
import { createHistory, recordEdit, stepHistory } from '../src/history.js'
import { decodeRecovery, encodeRecovery } from '../src/recovery.js'

test('a recovery copy stores each source once and reconstructs the undo and redo snapshots', async () => {
  const first = { id: 1, file: new File(['first'], 'first.pdf'), task: { destroy: async () => {} } }
  const second = { id: 2, file: new File(['second'], 'second.pdf'), task: { destroy: async () => {} } }
  const original = { id: 1, pages: [{ id: 1, source: first, number: 1, turns: 0, text: [] }] }
  const inserted = { id: 2, pages: [{ id: 2, source: second, number: 1, turns: 0, text: [] }] }
  const start = createHistory([original], [first], 1)
  const grouped = recordEdit(start, 'insertion', { blocks: [original, inserted], sources: [first, second], activeId: 2 })
  const history = stepHistory(grouped, 'undo')
  const view = { layout: { columns: 2, rows: 2 }, marked: [1] }

  const { workspace, files } = encodeRecovery(history, view)
  assert.equal(files.size, 2)
  assert.equal(workspace.history.current.blocks[0].pages[0].source, 1)
  assert.equal(workspace.history.future[0].blocks[0], workspace.history.current.blocks[0])

  const saved = structuredClone({ ...workspace, files })
  const restored = await decodeRecovery(saved, async (file) => ({ file }))
  const redo = stepHistory(restored.history, 'redo')
  assert.equal(redo.current.activeId, 2)
  assert.equal(redo.current.blocks[1].pages[0].source.file.name, 'second.pdf')
  assert.equal(redo.current.blocks[0].pages[0].source, redo.current.sources[0])
  assert.deepEqual(restored.view, view)
})

test('recovery fails cleanly if a saved source is missing', async () => {
  let closed = false
  const source = { id: 1, file: new File(['first'], 'first.pdf') }
  const page = { id: 1, source }
  const history = createHistory([{ id: 1, pages: [page] }], [source], 1)
  const { workspace, files } = encodeRecovery(history, {})
  workspace.history.current.sources.push(2)
  await assert.rejects(decodeRecovery({ ...workspace, files }, async () => ({
    task: { destroy: async () => { closed = true } },
  })), /source is missing/)
  assert.equal(closed, true)
})
