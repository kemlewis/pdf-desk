import { StandardFontEmbedder } from 'pdf-lib'
import { fontName, layoutText, setTextFont } from './text-layout.js'

const fonts = new Map()

export function textBoxLayout(annotation, context, scale = 1) {
  const name = fontName(annotation)
  if (!fonts.has(name)) fonts.set(name, StandardFontEmbedder.for(name))
  const font = fonts.get(name)
  setTextFont(context, annotation, scale)
  try {
    // Check the font once, then use its metrics for selectable PDF text.
    for (const line of annotation.value.split('\n')) font.encodeText(line)
  } catch {
    const measure = (text) => context.measureText(text).width / scale
    return { ...layoutText(annotation, measure), raster: true, measure }
  }
  return layoutText(annotation, (text) => font.widthOfTextAtSize(text, annotation.size))
}
