import { test } from 'node:test'
import assert from 'node:assert/strict'
import { covers, indexCities } from '../src/map.js'
import { mapCache } from '../src/browserAtlas.js'
import { wrap } from '../src/trip.js'

test('Cached tile coverage agrees with inverse-projected corners under pan and zoom', () => {
  const tile = {
    cam: { x: 178, y: -8, sx: 20, sy: 30 },
    bitmap: { width: 1160, height: 870 },
  }
  for (let i = 0; i < 1000; i++) {
    const cam = {
      x: 178 + 14 * Math.cos(i),
      y: -8 + 6 * Math.sin(i),
      sx: 13 + (i % 15),
      sy: 24 + (i % 16),
    }
    const x = (u) => 580 + (cam.x - 178 + u / cam.sx) * 20
    const y = (v) => 435 + (cam.y + 8 + v / cam.sy) * 30
    const expected =
      x(-400) >= 0 &&
      x(400) <= 1160 &&
      y(-300) >= 0 &&
      y(300) <= 870 &&
      20 / cam.sx >= 0.81 &&
      30 / cam.sy >= 0.81
    assert.equal(covers(tile, cam, 800, 600), expected)
  }
})

test('City index preserves priority and finds both sides of the date line', () => {
  const cities = [
    ['B', '', -179.8, 5],
    ['C', '', 16, 5],
    ['A', '', 179.3, 6],
    ['D', '', -179, 45],
  ]
  const nearby = indexCities(cities)
  for (const x of [180, -180, 179.7, -179.7, 540, 16]) {
    const list = nearby({ x, y: -5, sx: 100, sy: 100 }, 500, 500)
    assert.deepEqual(
      list,
      cities.filter(
        ([, , lon, lat]) =>
          Math.abs(wrap(lon - x)) <= 2.5 && Math.abs(lat - 5) <= 2.5,
      ),
    )
  }
})

test('Map cache coalesces requests, respects view changes and releases bitmaps', async () => {
  const images = []
  const atlas = {
    async request() {
      const image = {
        width: 1450,
        height: 1450,
        close() {
          this.closed = true
        },
      }
      images.push(image)
      return image
    },
  }
  const cache = mapCache(atlas, () => {}, assert.fail)
  const get = (x, theme = 'night') =>
    cache.tile({ x, y: 0, sx: 200, sy: 200 }, theme, 1000, 1000, 1.25)
  get(0)
  get(1)
  assert.equal(images.length, 1)
  await Promise.resolve()
  assert.equal(get(1).bitmap, images[0])
  assert.equal(get(0, 'day'), undefined)
  await Promise.resolve()
  for (let i = 1; i <= 40; i++) {
    get(i * 3)
    await Promise.resolve()
    assert.ok(images.filter((img) => !img.closed).length <= cache.limit)
  }
  get(-20)
  cache.dispose()
  await Promise.resolve()
  assert.ok(images.every((img) => img.closed))
})
