import assert from 'node:assert/strict'
import test from 'node:test'
import { wheelPageTurn } from '../src/page-turn.js'
import { signatureOrigin } from '../src/annotations.js'

test('a sustained wheel gesture keeps turning pages and limits rapid wheel events', () => {
  const gesture = { lastEvent: -Infinity, lastTurn: -Infinity, direction: 0, distance: 0 }
  const results = [0, 40, 80, 120, 160, 200, 240, 320].map((time) => wheelPageTurn(gesture, 40, time, 80))
  assert.deepEqual(results, [0, 1, 0, 0, 0, 1, 0, 0])
  assert.equal(wheelPageTurn(gesture, 40, 360, 80), 1)
  assert.equal(wheelPageTurn(gesture, -90, 370, 80), -1)
})

test('lower sensitivity requires more scrolling and pauses reset partial gestures', () => {
  const gesture = { lastEvent: -Infinity, lastTurn: -Infinity, direction: 0, distance: 0 }
  assert.equal(wheelPageTurn(gesture, 90, 0, 160), 0)
  assert.equal(wheelPageTurn(gesture, 90, 300, 160), 0)
  assert.equal(wheelPageTurn(gesture, 80, 370, 160), 1)
  assert.equal(wheelPageTurn(gesture, 40, 600, 35), 1)
})

test('a rotated signature converts its preview origin to the PDF image origin', () => {
  const coordinates = { x: 80, y: 100, width: 60, aspect: 0.5 }
  assert.deepEqual(signatureOrigin({ ...coordinates, angle: 0 }), { x: 80, y: 70, width: 60, height: 30 })
  assert.deepEqual(signatureOrigin({ ...coordinates, angle: 90 }), { x: 110, y: 100, width: 60, height: 30 })
})
