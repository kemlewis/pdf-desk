import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { addPageComments } from '../src/comments.js'

const key = PDFName.of

test('sticky notes keep their text, appearance, and existing annotations after copying pages', async () => {
  const original = await PDFDocument.create()
  const page = original.addPage([300, 400])
  const existing = original.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 20, 20] })
  page.node.addAnnot(original.context.register(existing))
  addPageComments(page, [{
    x: 60, y: 220, value: 'Review (this)\\item\n日本語 — résumé', uuid: 'review-note', modified: Date.UTC(2026, 11, 8),
  }])
  original.addPage()

  const reopened = await PDFDocument.load(await original.save())
  const combined = await PDFDocument.create()
  const copies = await combined.copyPages(reopened, [1, 0])
  for (const copy of copies) combined.addPage(copy)
  const combinedReopened = await PDFDocument.load(await combined.save())
  assert.equal(combinedReopened.getPage(0).node.Annots(), undefined)
  const annotations = combinedReopened.getPage(1).node.Annots()
  assert.equal(annotations.size(), 2)
  assert.equal(annotations.lookup(0).lookup(key('Subtype')), key('Link'))
  const note = annotations.lookup(1)
  assert.equal(note.lookup(key('Subtype')), key('Text'))
  assert.equal(note.lookup(key('Name')), key('Comment'))
  assert.equal(note.lookup(key('Contents')).decodeText(), 'Review (this)\\item\r日本語 — résumé')
  assert.equal(note.lookup(key('NM')).decodeText(), 'review-note')
  assert.deepEqual(note.lookup(key('Rect')).asArray().map((number) => number.asNumber()), [51, 211, 69, 229])
  assert.ok(note.lookup(key('AP')).lookup(key('N')) instanceof PDFRawStream)
})
