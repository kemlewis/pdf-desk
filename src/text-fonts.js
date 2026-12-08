import { StandardFontEmbedder } from 'pdf-lib'
import { fontName } from './text-layout.js'

const fonts = new Map()

export function textMeasure(annotation) {
  const name = fontName(annotation)
  if (!fonts.has(name)) fonts.set(name, StandardFontEmbedder.for(name))
  const font = fonts.get(name)
  return (text) => font.widthOfTextAtSize(text, annotation.size)
}
