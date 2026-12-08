import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFDocument, PDFHexString, PDFName, PDFString } from 'pdf-lib'
import { copyDocumentNavigation } from '../src/bookmarks.js'

const name = PDFName.of

async function sourcePdf(prefix, includeChildren = false) {
  const document = await PDFDocument.create()
  document.addPage()
  const other = document.addPage()
  const { context } = document

  const outline = context.obj({ Type: 'Outlines' })
  const rootRef = context.register(outline)
  const heading = context.obj({
    Title: PDFHexString.fromText(prefix),
    Parent: rootRef,
    A: { S: 'GoTo', D: PDFString.of('shared') },
  })
  const headingRef = context.register(heading)
  outline.set(name('First'), headingRef)
  outline.set(name('Last'), headingRef)
  outline.set(name('Count'), context.obj(1))
  document.catalog.set(name('Outlines'), rootRef)
  if (includeChildren) {
    const child = context.obj({
      Title: PDFHexString.fromText('Removed page'),
      Parent: headingRef,
      Dest: [other.ref, name('Fit')],
    })
    const childRef = context.register(child)
    heading.set(name('First'), childRef)
    heading.set(name('Last'), childRef)
    heading.set(name('Count'), context.obj(-1))
  }

  const source = {
    document: {
      getDestination: async (key) => key === 'shared' ? [0, { name: 'XYZ' }, null, 100, null] : null,
    },
  }
  return { source, document }
}

test('merging maps same-named destinations independently and retains nested bookmarks to deleted pages', async () => {
  const first = await sourcePdf('First outline', true)
  const second = await sourcePdf('Second outline')
  const output = await PDFDocument.create()
  const [fromSecond] = await output.copyPages(second.document, [0])
  const [fromFirst] = await output.copyPages(first.document, [0])
  output.addPage(fromSecond)
  output.addPage(fromFirst)

  await copyDocumentNavigation(
    output,
    new Map([[first.source, first.document], [second.source, second.document]]),
    new Map([[first.source, new Map([[1, fromFirst]])], [second.source, new Map([[1, fromSecond]])]]),
  )

  const saved = await PDFDocument.load(await output.save())
  const outline = saved.catalog.lookup(name('Outlines'))
  const firstHeading = outline.lookup(name('First'))
  const secondHeading = firstHeading.lookup(name('Next'))
  const child = firstHeading.lookup(name('First'))
  const [firstPage, secondPage] = saved.getPages()
  assert.equal(firstHeading.lookup(name('Title')).decodeText(), 'First outline')
  assert.equal(firstHeading.lookup(name('A')).lookup(name('D')).get(0), secondPage.ref)
  assert.equal(secondHeading.lookup(name('A')).lookup(name('D')).get(0), firstPage.ref)
  assert.equal(secondHeading.lookup(name('Prev')), firstHeading)
  assert.equal(firstHeading.lookup(name('Count')).asNumber(), -1)
  assert.equal(child.lookup(name('Title')).decodeText(), 'Removed page')
  assert.equal(child.has(name('Dest')), false)
})

test('reordering repairs page links and keeps the URL base from each source', async () => {
  const document = await PDFDocument.create()
  const containing = document.addPage()
  const deleted = document.addPage()
  const target = document.addPage()
  const { context } = document
  document.catalog.set(name('URI'), context.obj({ Base: PDFString.of('https://example.com/docs/') }))
  const addLink = (entries) => {
    const link = context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [4, 4, 20, 20], ...entries })
    containing.node.addAnnot(context.register(link))
  }
  addLink({ Dest: [target.ref, name('FitH'), 200] })
  addLink({ Dest: [deleted.ref, name('Fit')] })
  addLink({ A: { S: 'GoTo', D: PDFString.of('named-page') } })
  addLink({ A: { S: 'URI', URI: PDFString.of('../attachment.html') } })
  const source = {
    document: { getDestination: async () => [2, { name: 'Fit' }] },
  }
  const output = await PDFDocument.create()
  const [targetCopy, containingCopy] = await output.copyPages(document, [2, 0])
  output.addPage(targetCopy)
  output.addPage(containingCopy)
  await copyDocumentNavigation(output, new Map([[source, document]]), new Map([[source, new Map([
    [1, containingCopy], [3, targetCopy],
  ])]]))

  const saved = await PDFDocument.load(await output.save())
  const [targetPage, linkedPage] = saved.getPages()
  const links = linkedPage.node.Annots()
  assert.equal(links.lookup(0).lookup(name('Dest')).get(0), targetPage.ref)
  assert.equal(links.lookup(0).lookup(name('Dest')).get(2).asNumber(), 200)
  assert.equal(links.lookup(1).has(name('Dest')), false)
  assert.equal(links.lookup(2).lookup(name('A')).lookup(name('D')).get(0), targetPage.ref)
  assert.equal(links.lookup(3).lookup(name('A')).lookup(name('URI')).decodeText(), 'https://example.com/attachment.html')
})
