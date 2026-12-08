const loadedFonts = new Map()

export class MissingTextGlyphError extends Error {
  constructor(value) {
    const codes = Array.from(value, (character) => `U+${character.codePointAt(0).toString(16).toUpperCase()}`)
    super(`A text box contains characters outside the available PDF fonts (${codes.join(' ')}).`)
  }
}

export function fallbackName(segment) {
  if (/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(segment)) return 'NotoEmoji'
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u.test(segment)) return 'NotoSansJP'
  return 'NotoSans'
}

export function loadFallbackFont(name) {
  if (!loadedFonts.has(name)) {
    const load = async () => {
      const url = new URL(`fonts/${name}-Regular.ttf`, new URL(import.meta.env.BASE_URL, window.location.href))
      const [response, { default: fontkit }] = await Promise.all([fetch(url), import('@pdf-lib/fontkit')])
      if (!response.ok) throw new Error(`Could not load the ${name} fallback font.`)
      const buffer = await response.arrayBuffer()
      const font = fontkit.create(new Uint8Array(buffer))
      const face = await new FontFace(`PDFDesk${name}`, buffer).load()
      document.fonts.add(face)
      return { name, fontkit, font, buffer }
    }
    loadedFonts.set(name, load().catch((error) => {
      loadedFonts.delete(name)
      throw error
    }))
  }
  return loadedFonts.get(name)
}
