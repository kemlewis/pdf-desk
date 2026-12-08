import { StandardFontEmbedder } from 'pdf-lib'
import { fontName, graphemes, layoutText, setTextFont, textBoxInset } from './text-layout.js'
import { fallbackName, loadFallbackFont } from './unicode-fonts.js'

const fonts = new Map()

function canEncode(font, value) {
  try {
    font.encodeText(value)
    return true
  } catch {
    return false
  }
}

async function splitByFont(annotation, primary) {
  const choices = new Map()
  const segments = new Set([...graphemes.segment(annotation.value)].map(({ segment }) => segment))
  await Promise.all([...segments].filter((value) => value !== '\n' && !canEncode(primary, value)).map(async (value) => {
    const preferred = fallbackName(value)
    let fallback = await loadFallbackFont(preferred)
    const covers = (entry) => entry.font.layout(value).glyphs.every((glyph) => glyph.id !== 0)
    if (!covers(fallback) && preferred !== 'NotoSans') fallback = await loadFallbackFont('NotoSans')
    choices.set(value, covers(fallback) ? fallback : null)
  }))
  return (value) => {
    const parts = []
    for (const { segment } of graphemes.segment(value)) {
      const font = choices.get(segment)
      if (parts.length && parts.at(-1).font === font) parts.at(-1).value += segment
      else parts.push({ value: segment, font })
    }
    return parts
  }
}

export async function textBoxLayout(annotation, context, scale = 1) {
  const name = fontName(annotation)
  if (!fonts.has(name)) fonts.set(name, StandardFontEmbedder.for(name))
  const font = fonts.get(name)
  setTextFont(context, annotation, scale)
  const split = annotation.value.split('\n').every((line) => canEncode(font, line))
    ? (value) => [{ value }] : await splitByFont(annotation, font)
  const widthOf = ({ value, font: fallback }) => {
    if (fallback === null) {
      setTextFont(context, annotation, scale)
      return context.measureText(value).width / scale
    }
    if (!fallback) return font.widthOfTextAtSize(value, annotation.size)
    const { glyphs } = fallback.font.layout(value)
    return glyphs.reduce((width, glyph) => width + glyph.advanceWidth, 0) * annotation.size / fallback.font.unitsPerEm
  }
  const measured = new Map()
  const measure = (text) => {
    if (!measured.has(text)) measured.set(text, split(text).reduce((sum, part) => sum + widthOf(part), 0))
    return measured.get(text)
  }
  const inset = textBoxInset(annotation)
  const layout = layoutText({ ...annotation, boxWidth: Math.max(1, annotation.boxWidth - 2 * inset),
    boxHeight: Math.max(1, annotation.boxHeight - 2 * inset) }, measure)
  const runs = layout.runs.flatMap((run) => {
    let x = run.x + inset
    return split(run.value).map((part) => {
      const positioned = { ...part, fallback: part.font?.name, x, y: run.y + inset }
      x += widthOf(part)
      return positioned
    })
  })
  return { runs, height: layout.height + 2 * inset }
}
