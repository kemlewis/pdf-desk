import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import fontkit from '@pdf-lib/fontkit'
import { fallbackName } from '../src/unicode-fonts.js'

for (const [name, sample] of [['NotoSans', 'Ελληνικά'], ['NotoSansJP', '日本語'], ['NotoEmoji', '🙂']]) {
  test(`${name} covers its fallback characters and can be subset with short glyph offsets`, async () => {
    const bytes = await readFile(new URL(`../public/fonts/${name}-Regular.ttf`, import.meta.url))
    const font = fontkit.create(new Uint8Array(bytes))
    assert.equal(fallbackName(sample), name)
    assert.ok(font.layout(sample).glyphs.every((glyph) => glyph.id !== 0))
    // The PDF subsetter can shorten the loca table and relies on even source glyph offsets.
    assert.ok(font.loca.offsets.every((offset) => offset % 2 === 0))
  })
}
