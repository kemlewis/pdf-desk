import assert from 'node:assert/strict'
import test from 'node:test'
import { resizeSignature, signatureOrigin } from '../src/annotations.js'
import { fontName, layoutText } from '../src/text-layout.js'

test('free resize anchors the opposite corner, with the resulting height used during export', () => {
  const signature = { x: 25, y: 60, angle: 90, width: 40, aspect: .5 }
  const result = resizeSignature(signature, 'nw', -10, -10, false)
  assert.deepEqual({ ...result, x: Math.round(result.x), y: Math.round(result.y) }, { x: 15, y: 50, width: 50, height: 30 })
  assert.deepEqual(signatureOrigin({ ...signature, ...result }), { x: 45, y: 50, width: 50, height: 30 })
})

test('Shift resizing from an edge keeps the proportions and centers the other dimension', () => {
  const signature = { x: 20, y: 45, angle: 0, width: 40, height: 30 }
  assert.deepEqual(resizeSignature(signature, 'e', 20, 0, true), { x: 20, y: 52.5, width: 60, height: 45 })
})

test('justified text spreads wrapped lines and applies vertical alignment and spacing', () => {
  const annotation = { value: 'aaaa bbbb cccc', size: 10, boxWidth: 100, boxHeight: 80, lineSpacing: 1.5,
    align: 'justify', vertical: 'bottom', family: 'Times', bold: true, italic: true }
  assert.equal(fontName(annotation), 'Times-BoldItalic')
  assert.deepEqual(layoutText(annotation, (value) => value.length * 10), {
    runs: [{ value: 'aaaa', x: 0, y: 55 }, { value: 'bbbb', x: 60, y: 55 }, { value: 'cccc', x: 0, y: 70 }],
    height: 25, fits: true,
  })
})

test('wrapping keeps combining characters and joined emoji together', () => {
  const value = 'e\u0301👩‍💻Z'
  const units = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const annotation = { value, size: 10, boxWidth: 10, boxHeight: 40, lineSpacing: 1.2 }
  assert.deepEqual(layoutText(annotation, (text) => [...units.segment(text)].length * 10).runs.map((run) => run.value),
    ['e\u0301', '👩‍💻', 'Z'])
})
