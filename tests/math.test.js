import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  arc,
  distance,
  camera,
  example,
  formats,
  timeline,
  formatTime,
  legFrames,
  invert,
  project,
  wrap,
  stop,
} from '../src/trip.js'
const near = (a, b, epsilon = 1e-8) =>
  assert.ok(Math.abs(a - b) < epsilon, a + ' ≠ ' + b)
const origin = stop('A', '', 0, 0)
test('Haversine: zero, equator, antipodes, date line', () => {
  near(distance(origin, origin), 0)
  near(distance(origin, { lon: 90, lat: 0 }), (6371.0088 * Math.PI) / 2)
  near(distance(origin, { lon: 180, lat: 0 }), 6371.0088 * Math.PI)
  near(distance({ lon: 179, lat: 0 }, { lon: -179, lat: 0 }), 222.39016, 0.0001)
  near(distance(...example.stops), 607, 1)
})
test('Independent 3D dot product oracle for 1000 great-circle distances', () => {
  function vector(p) {
    const x = (p.lon * Math.PI) / 180,
      y = (p.lat * Math.PI) / 180
    return [Math.cos(x) * Math.cos(y), Math.sin(x) * Math.cos(y), Math.sin(y)]
  }
  for (let i = 1; i <= 1000; i++) {
    const a = { lat: 89 * Math.cos(i), lon: wrap(i * 56) },
      b = { lat: 87 * Math.sin(2 * i), lon: wrap(i * 131) }
    const dot = vector(a).reduce((s, n, k) => s + n * vector(b)[k], 0)
    near(distance(a, b), 6371.0088 * Math.acos(dot), 1e-7)
  }
})
test('Arc endpoints, projection round-trip and short antimeridian crossing', () => {
  const p = timeline({
    ...example,
    stops: [stop('A', '', 179, 30), stop('B', '', -178, 35)],
  }).points
  near(p[1].x - p[0].x, 3)
  const cam = { x: 180, y: -30, sx: 100, sy: 120 }
  for (const f of [0, 1]) {
    const v = arc(...p, f)
    near(v.x, p[f].x)
    near(v.y, p[f].y)
    const { x, y } = project(cam, v, 1080, 1920)
    const q = invert(cam, x, y, 1080, 1920)
    near(q.lon, p[f].lon)
    near(q.lat, p[f].lat)
  }
})
test('Shot transitions share the same center and zoom on both sides', () => {
  const tl = timeline(example)
  for (const [w, h] of Object.values(formats)) {
    for (const point of tl.points) {
      const { cam: l } = camera(example, tl, w, h, point.end - 1e-6)
      const { cam: r } = camera(example, tl, w, h, point.end + 1e-6)
      for (const key of ['x', 'y', 'sx', 'sy']) near(l[key], r[key], 0.00001)
    }
  }
})
test('Count unique stops, sum distances and keep moving vehicle in frame at 30 fps', () => {
  const trip = { ...example, stops: [...example.stops, example.stops[0]] }
  const tl = timeline(trip)
  assert.equal(tl.count, 6)
  assert.equal(tl.countries, 1)
  near(timeline(example).duration * 30, 510)
  near(tl.total, 1805 + distance(trip.stops.at(-2), trip.stops[0]), 1)
  for (const [w, h] of Object.values(formats))
    for (let frame = 66; frame < tl.end * 30; frame++) {
      const { cam, index, progress } = camera(trip, tl, w, h, frame / 30)
      const tip = arc(tl.points[index - 1], tl.points[index], progress)
      const v = project(cam, tip, w, h)
      assert.ok(v.x >= 0 && v.x <= w && v.y >= 0 && v.y <= h)
    }
})

test('Time is accumulated in whole frames across hours and speed changes', () => {
  assert.equal(formatTime(3600 * 26 + 59.5), '26:00:59.5')
  assert.equal(legFrames(185 * 1.5, 1.5), 5550)
  assert.equal(legFrames(1 / 30, 3), 1)
  const trip = {
    ...example,
    speed: 1.5,
    stops: Array.from({ length: 50 }, () => ({ ...origin, duration: 5400.05 })),
  }
  const result = timeline(trip)
  assert.equal(result.frames, 49 * 108001 + 150)
  near(result.duration, result.frames / 30)
})

test('Repeated legs have unique offsets while keeping timing, distance and endpoints', () => {
  const a = stop('A', '', 179, 30)
  const b = stop('B', '', -178, 35)
  const modes = ['plane', 'bus', 'train', 'plane', 'car', 'plane', 'paper']
  const trip = {
    ...example,
    stops: modes.map((mode, i) => ({
      ...(i % 2 ? b : a),
      mode,
      name: String(i),
    })),
  }
  const tl = timeline(trip)
  const p = tl.points
  assert.equal(tl.frames, 6 * 72 + 150)
  near(tl.total, 6 * distance(a, b))
  assert.equal(tl.count, 2)
  assert.ok(trip.stops.every((stop) => !('bend' in stop)))
  const dx = p[1].x - p[0].x,
    dy = p[1].y - p[0].y
  for (const fraction of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const offsets = []
    for (let i = 1; i < p.length; i++) {
      const from = p[i - 1],
        to = p[i]
      const pt = arc(from, to, fraction)
      // Signed perpendicular displacement divided by the chord length.
      const offset =
        ((pt.x - p[0].x) * dy - (pt.y - p[0].y) * dx) / (dx ** 2 + dy ** 2)
      assert.equal(Math.sign(offset), i % 2 ? 1 : -1)
      assert.ok(
        offsets.every(
          (old) => Math.abs(old - offset) >= 0.29 * fraction * (1 - fraction),
        ),
      )
      offsets.push(offset)
      for (const t of [0, 1]) {
        const endpoint = arc(from, to, t)
        near(endpoint.x, p[i - 1 + t].x)
        near(endpoint.y, p[i - 1 + t].y)
      }
    }
  }
  for (const [w, h] of Object.values(formats)) {
    for (let i = 66; i < tl.end * 30; i++) {
      const { cam, index, progress } = camera(trip, tl, w, h, i / 30)
      const pt = project(cam, arc(p[index - 1], p[index], progress), w, h)
      assert.ok(pt.x >= 0 && pt.x <= w && pt.y >= 0 && pt.y <= h)
    }
  }
})
test('One-off routes keep their shape, including after stops are removed', () => {
  for (const mode of ['plane', 'car']) {
    const [a, b] = example.stops
    const [start, end] = timeline({
      ...example,
      stops: [a, { ...b, mode }],
    }).points
    const mid = arc(start, end, 0.5)
    const k = mode === 'plane' ? 0.68 : 0.19
    near(mid.x, (start.x + end.x) / 2 + ((end.y - start.y) * k) / 4)
    near(mid.y, (start.y + end.y) / 2 - ((end.x - start.x) * k) / 4)
  }
})
