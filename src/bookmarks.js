import { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFObjectCopier, PDFRef, PDFString } from 'pdf-lib'

const name = PDFName.of

function readString(value) {
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : null
}

export async function copyDocumentNavigation(output, documents, copiedPages) {
  const outline = output.context.obj({ Type: 'Outlines' })
  const outlineRef = output.context.register(outline)
  const roots = []

  for (const [source, document] of documents) {
    const original = document.catalog.lookup(name('Outlines'))
    const pages = document.getPages()
    const mappedPages = copiedPages.get(source)
    const pageRefs = new Map(pages.map((page, index) => [page.ref, mappedPages?.get(index + 1)?.ref]))
    const copier = PDFObjectCopier.for(document.context, output.context)
    const seen = new Set()
    const uriDictionary = document.catalog.lookup(name('URI'))
    const uriBase = uriDictionary instanceof PDFDict ? readString(uriDictionary.lookup(name('Base'))) : null

    async function remapDestination(destination) {
      if (destination instanceof PDFDict) destination = destination.lookup(name('D'))
      if (destination instanceof PDFArray) {
        const target = destination.get(0)
        const newRef = target instanceof PDFRef ? pageRefs.get(target)
          : target instanceof PDFNumber ? mappedPages?.get(target.asNumber() + 1)?.ref
            : undefined
        if (!newRef) return null
        const result = output.context.obj([newRef])
        for (const argument of destination.asArray().slice(1)) result.push(copier.copy(argument))
        return result
      }
      if (destination instanceof PDFName || destination instanceof PDFString || destination instanceof PDFHexString) {
        const resolved = await source.document.getDestination(destination.decodeText()).catch(() => null)
        if (!resolved) return null
        const [target, kind, ...parameters] = resolved
        if (!target && target !== 0) return null
        const index = Number.isInteger(target) ? target : await source.document.getPageIndex(target).catch(() => -1)
        const newRef = mappedPages?.get(index + 1)?.ref
        if (!newRef || !kind?.name) return null
        return output.context.obj([newRef, name(kind.name), ...parameters])
      }
      return null
    }

    async function copyAction(action, ancestors = new Set()) {
      if (!(action instanceof PDFDict) || ancestors.has(action)) return null
      const local = action.lookup(name('S')) === name('GoTo')
      const destination = local ? await remapDestination(action.lookup(name('D'))) : null
      if (local && !destination) return null

      const result = output.context.obj({})
      for (const [key, value] of action.entries()) {
        if (key !== name('Next') && (!local || key !== name('D'))) result.set(key, copier.copy(value))
      }
      if (destination) result.set(name('D'), destination)
      if (uriBase && action.lookup(name('S')) === name('URI')) {
        const uri = readString(action.lookup(name('URI')))
        if (uri && !/^[a-z][a-z0-9+.-]*:/i.test(uri)) {
          try {
            result.set(name('URI'), PDFHexString.fromText(new URL(uri, uriBase).href))
          } catch {
            // Keep the original URI if its base is invalid.
          }
        }
      }
      const next = action.lookup(name('Next'))
      if (next) {
        const path = new Set(ancestors).add(action)
        if (next instanceof PDFArray) {
          const chain = await Promise.all(next.asArray().map((entry) => copyAction(document.context.lookup(entry), path)))
          if (chain.some(Boolean)) result.set(name('Next'), output.context.obj(chain.filter(Boolean)))
        } else {
          const following = await copyAction(next, path)
          if (following) result.set(name('Next'), following)
        }
      }
      return result
    }

    async function readSiblings(parent) {
      const siblings = []
      let item = parent.lookup(name('First'))
      while (item instanceof PDFDict && !seen.has(item)) {
        seen.add(item)
        const dictionary = output.context.obj({})
        for (const key of ['Title', 'C', 'F'].map(name)) {
          const value = item.get(key)
          if (value) dictionary.set(key, copier.copy(value))
        }
        const destination = await remapDestination(item.lookup(name('Dest')))
        if (destination) dictionary.set(name('Dest'), destination)
        const action = await copyAction(item.lookup(name('A')))
        if (action) dictionary.set(name('A'), action)
        const count = item.lookup(name('Count'))
        const collapsed = count instanceof PDFNumber && count.asNumber() < 0
        siblings.push({ dictionary, ref: output.context.register(dictionary), collapsed, children: await readSiblings(item) })
        item = item.lookup(name('Next'))
      }
      return siblings
    }

    if (original instanceof PDFDict) {
      for (const root of await readSiblings(original)) roots.push(root)
    }
    if (!mappedPages) continue
    for (const [number, copiedPage] of mappedPages) {
      const originalLinks = pages[number - 1].node.lookup(name('Annots'))
      const copiedLinks = copiedPage.node.lookup(name('Annots'))
      if (!(originalLinks instanceof PDFArray) || !(copiedLinks instanceof PDFArray)) continue
      for (let index = 0; index < originalLinks.size(); index++) {
        const link = originalLinks.lookup(index)
        const copied = copiedLinks.lookup(index)
        if (!(link instanceof PDFDict) || !(copied instanceof PDFDict) || link.lookup(name('Subtype')) !== name('Link')) continue
        if (link.has(name('Dest'))) {
          const destination = await remapDestination(link.lookup(name('Dest')))
          if (destination) copied.set(name('Dest'), destination)
          else copied.delete(name('Dest'))
        }
        if (link.has(name('A'))) {
          const action = await copyAction(link.lookup(name('A')))
          if (action) copied.set(name('A'), action)
          else copied.delete(name('A'))
        }
      }
    }
  }

  function linkSiblings(parent, parentRef, siblings) {
    if (!siblings.length) return 0
    parent.set(name('First'), siblings[0].ref)
    parent.set(name('Last'), siblings.at(-1).ref)
    let visible = siblings.length
    siblings.forEach(({ dictionary, ref, collapsed, children }, index) => {
      dictionary.set(name('Parent'), parentRef)
      if (siblings[index - 1]) dictionary.set(name('Prev'), siblings[index - 1].ref)
      if (siblings[index + 1]) dictionary.set(name('Next'), siblings[index + 1].ref)
      const descendants = linkSiblings(dictionary, ref, children)
      if (descendants) dictionary.set(name('Count'), PDFNumber.of(collapsed ? -descendants : descendants))
      if (!collapsed) visible += descendants
    })
    return visible
  }

  const count = linkSiblings(outline, outlineRef, roots)
  if (count) {
    outline.set(name('Count'), PDFNumber.of(count))
    output.catalog.set(name('Outlines'), outlineRef)
    output.catalog.set(name('PageMode'), name('UseOutlines'))
  } else {
    output.context.delete(outlineRef)
  }
}
