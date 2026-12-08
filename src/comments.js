import { PDFHexString, PDFString } from 'pdf-lib'
import { commentSize } from './annotations.js'

export function addPageComments(page, comments) {
  if (!comments?.length) return
  const { context } = page.doc
  // A standard annotation appearance lets readers draw the pin without their own icon assets.
  const appearance = context.register(context.flateStream([
    'q',
    '1 .84 .32 rg .38 .24 .03 RG .9 w',
    '2 4 m 2 16 l 16 16 l 16 4 l 8 4 l 4 1 l 4 4 l h B',
    '5 12 m 13 12 l 5 9 m 11 9 l S',
    'Q',
  ].join('\n'), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, commentSize, commentSize], Resources: {} }))
  for (const { x, y, value, uuid, modified } of comments) {
    const half = commentSize / 2
    const note = context.obj({
      Type: 'Annot',
      Subtype: 'Text',
      Rect: [x - half, y - half, x + half, y + half],
      Contents: PDFHexString.fromText(value.replace(/\r\n?|\n/g, '\r')),
      NM: PDFHexString.fromText(uuid),
      M: PDFString.fromDate(new Date(modified)),
      Name: 'Comment',
      Open: false,
      C: [1, .84, .32],
      AP: { N: appearance },
    })
    page.node.addAnnot(context.register(note))
  }
}
