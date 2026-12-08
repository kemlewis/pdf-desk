import { StandardFontEmbedder } from 'pdf-lib'
import { fontName, layoutText, setTextFont, textBoxInset } from './text-layout.js'

const fonts = new Map()

export function textBoxLayout(annotation, context, scale = 1) {
  const name = fontName(annotation)
  if (!fonts.has(name)) fonts.set(name, StandardFontEmbedder.for(name))
  const font = fonts.get(name)
  setTextFont(context, annotation, scale)
  let raster = false
  try {
    // Check the font once, then use its metrics for selectable PDF text.
    for (const line of annotation.value.split('\n')) font.encodeText(line)
  } catch {
    raster = true
  }
  const measure = raster ? (text) => context.measureText(text).width / scale
    : (text) => font.widthOfTextAtSize(text, annotation.size)
  const inset = textBoxInset(annotation)
  const layout = layoutText({ ...annotation, boxWidth: Math.max(1, annotation.boxWidth - 2 * inset),
    boxHeight: Math.max(1, annotation.boxHeight - 2 * inset) }, measure)
  const runs = layout.runs.map((run) => ({ ...run, x: run.x + inset, y: run.y + inset }))
  return { runs, height: layout.height + 2 * inset, raster, measure }
}
