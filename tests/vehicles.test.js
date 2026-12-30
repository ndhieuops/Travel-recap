import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { vehicle } from '../src/render.js'
import { vehicles } from '../src/trip.js'
test('All 13 vehicle modes produce distinct visible sprites', () => {
  const sprites = new Set()
  for (const mode of Object.keys(vehicles)) {
    const canvas = createCanvas(120, 120),
      c = canvas.getContext('2d')
    c.translate(60, 60)
    vehicle(c, mode, 0.4, 1.25)
    const pixels = canvas.data()
    let visible = 0
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 128) visible++
    assert.ok(visible > 150, mode)
    sprites.add(canvas.toBuffer('image/png').toString('base64'))
  }
  assert.equal(sprites.size, 13)
})
