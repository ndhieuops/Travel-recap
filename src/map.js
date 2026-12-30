import { feature } from 'topojson-client'
import { wrap, clamp, ease } from './trip.js'

const styles = {
  night: [
    '#101f32',
    '#132b43',
    '#253239',
    '#21445b',
    '#43535b',
    '#64808e',
    '#9bb5cb',
    '#a1b4c7',
    '#14202d',
  ],
  forest: [
    '#336e89',
    '#72aaba',
    '#416553',
    '#689586',
    '#89b3a4',
    '#a7c6aa',
    '#c9e2d6',
    '#e3f6ee',
    '#1d453e',
  ],
  day: [
    '#8bccf4',
    '#c1e6fa',
    '#eef3e2',
    '#87bed7',
    '#bbcbb9',
    '#a1b4a3',
    '#73959b',
    '#54746f',
    '#fcffff',
  ],
  mono: [
    '#dce1ed',
    '#e8edf5',
    '#ffffff',
    '#ced9eb',
    '#dae0ed',
    '#b9c4d6',
    '#98a3ba',
    '#7b859c',
    '#fff',
  ],
}
const layers = [
  'admin_0_countries',
  'lakes',
  'rivers_lake_centerlines',
  'admin_1_states_provinces_lines',
  'roads',
  'urban',
]
function decode(topology, key) {
  const paths = []
  function split(path) {
    if (typeof path[0][0] !== 'number') {
      path.forEach(split)
      return
    }
    let l = 180,
      r = -180,
      t = 90,
      b = -90
    const coords = new Float32Array(path.length * 2)
    for (let i = 0; i < path.length; i++) {
      const [x, y] = path[i]
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, -y)
      b = Math.max(b, -y)
      coords[i * 2] = x
      coords[i * 2 + 1] = -y
    }
    paths.push({ l, r, t, b, coords })
  }
  for (const f of feature(topology, topology.objects[key]).features)
    if (f.geometry) split(f.geometry.coordinates)
  return paths
}
export async function loadAtlas(json, image, makeCanvas) {
  const [shapes, countries, cities, terrain, flags] = await Promise.all([
    Promise.all(
      layers.map(async (key) => decode(await json(key + '.topo.json'), key)),
    ),
    json('countries.json'),
    json('cities.json'),
    image('terrain.webp'),
    image('flags.png'),
  ])
  return {
    shapes,
    countries,
    cities,
    nearby: indexCities(cities),
    terrain,
    flags,
    makeCanvas,
    roads: indexTiles(shapes[4]),
    urban: indexTiles(shapes[5]),
  }
}
function terrainLayer(c, img, left, top, sx, sy, w, h) {
  const x0 = clamp(left + 180, 0, 360),
    x1 = clamp(left + 180 + w / sx, 0, 360)
  const y0 = clamp(top + 90, 0, 180),
    y1 = clamp(top + 90 + h / sy, 0, 180)
  if (x1 <= x0 || y1 <= y0) return
  c.drawImage(
    img,
    (x0 * img.width) / 360,
    (y0 * img.height) / 180,
    ((x1 - x0) * img.width) / 360,
    ((y1 - y0) * img.height) / 180,
    (x0 - left - 180) * sx,
    (y0 - top - 90) * sy,
    (x1 - x0) * sx,
    (y1 - y0) * sy,
  )
}
export function paintMap(c, atlas, cam, theme, unit, details = true) {
  const { width: w, height: h } = c.canvas
  const { sx, sy } = cam
  const colors = styles[theme],
    [sea, shelf, land, river, province, edge, boundary] = colors
  const top = cam.y - h / 2 / sy,
    bottom = cam.y + h / 2 / sy
  const left = wrap(cam.x) - w / 2 / sx
  const ocean = c.createLinearGradient(0, 0, w, h)
  ocean.addColorStop(0, shelf)
  ocean.addColorStop(0.85, sea)
  c.fillStyle = ocean
  c.fillRect(0, 0, w, h)
  c.lineJoin = 'round'
  for (
    let offset = Math.floor((left + 180) / 360) * 360;
    offset < left + w / sx + 180;
    offset += 360
  ) {
    const x0 = left - offset,
      x1 = x0 + w / sx
    function path(layer) {
      c.beginPath()
      for (const { l, r, t, b, coords: v } of atlas.shapes[layer]) {
        if (
          l > x1 ||
          r < x0 ||
          b < top ||
          t > bottom ||
          ((r - l) * sx < 0.65 && (b - t) * sy < 0.65)
        )
          continue
        c.moveTo((v[0] - x0) * sx, (v[1] - top) * sy)
        let x = v[0],
          y = v[1]
        for (let i = 2; i < v.length; i += 2) {
          if (
            i < v.length - 2 &&
            Math.abs(v[i] - x) * sx < 0.75 &&
            Math.abs(v[i + 1] - y) * sy < 0.75
          )
            continue
          // Only skip a vertex when both incident segments lie beyond
          // the SAME edge. This preserves polygon winding at viewport corners.
          if (
            i < v.length - 2 &&
            ((x < x0 && v[i] < x0 && v[i + 2] < x0) ||
              (x > x1 && v[i] > x1 && v[i + 2] > x1) ||
              (y < top && v[i + 1] < top && v[i + 3] < top) ||
              (y > bottom && v[i + 1] > bottom && v[i + 3] > bottom))
          )
            continue
          x = v[i]
          y = v[i + 1]
          c.lineTo((x - x0) * sx, (y - top) * sy)
        }
      }
    }
    path(0)
    c.fillStyle = land
    c.fill('evenodd')
    c.strokeStyle = edge
    c.lineWidth = 1.4 * unit
    c.stroke()
    if (theme !== 'mono' && sy / unit < 190) {
      c.save()
      c.globalCompositeOperation = 'overlay'
      c.globalAlpha =
        (theme === 'night' ? 0.16 : 0.4) * (1 - ease((sy / unit - 26) / 164))
      terrainLayer(c, atlas.terrain, x0, top, sx, sy, w, h)
      c.restore()
    }
    if (details)
      localStreets(c, atlas, x0, x1, top, bottom, sx, sy, unit, theme)
    if (details && sy > 8 * unit) {
      path(3)
      c.lineWidth = 0.65 * unit
      c.strokeStyle = province
      c.globalAlpha = 0.68
      c.stroke()
      path(2)
      c.strokeStyle = river
      c.lineWidth = unit
      c.stroke()
      c.globalAlpha = 1
    }
    path(1)
    c.fillStyle = river
    c.fill('evenodd')
  }
}
// A tile covers the view if the inverse-projected viewport fits fully
// inside it and zoom will not magnify the source by more than 1 / minScale.
export function covers(tile, cam, w, h, minScale = 0.81) {
  const { cam: base, bitmap } = tile
  const inside = (delta, scale, ratio, view, size) =>
    ratio >= minScale && 2 * Math.abs(delta) * scale + view * ratio <= size
  return (
    inside(cam.x - base.x, base.sx, base.sx / cam.sx, w, bitmap.width) &&
    inside(cam.y - base.y, base.sy, base.sy / cam.sy, h, bitmap.height)
  )
}

// Browser workers bake the roads into an oversized tile. MP4 rendering
// draws road vectors directly at the target resolution on every frame.
export const TILE_MARGIN = 1.45
export function renderTile(atlas, { cam, theme, w, h, u, point }) {
  if (point) return makeGlobe(atlas, point, theme)
  const bitmap = atlas.makeCanvas(
    Math.ceil(w * TILE_MARGIN),
    Math.ceil(h * TILE_MARGIN),
  )
  const c = bitmap.getContext('2d')
  paintMap(c, atlas, cam, theme, u)
  if (cam.sy / u > 30) streets(c, atlas, cam, theme, u, true)
  return bitmap
}

export function mapPainter(atlas) {
  let base
  return (ctx, cam, theme, u, omit = [], tile) => {
    const { width: w, height: h } = ctx.canvas
    if (!tile) {
      if (
        !base ||
        base.theme !== theme ||
        base.u !== u ||
        base.w !== w ||
        base.h !== h
      ) {
        const bitmap = atlas.makeCanvas(
          Math.ceil(w * 1.35),
          Math.ceil(h * 1.35),
        )
        base = { bitmap, theme, w, h, u, cam: null }
      }
      if (!base.cam || !covers(base, cam, w, h)) {
        base.cam = cam
        paintMap(base.bitmap.getContext('2d'), atlas, cam, theme, u)
      }
    }
    const { bitmap, cam: origin } = tile ?? base
    const sw = (w * origin.sx) / cam.sx,
      sh = (h * origin.sy) / cam.sy
    ctx.drawImage(
      bitmap,
      (bitmap.width - sw) / 2 + (cam.x - origin.x) * origin.sx,
      (bitmap.height - sh) / 2 + (cam.y - origin.y) * origin.sy,
      sw,
      sh,
      0,
      0,
      w,
      h,
    )
    if (!tile) streets(ctx, atlas, cam, theme, u)
    cityLabels(ctx, atlas, cam, theme, u, omit)
    if (cam.sy / u > 110) return
    ctx.save()
    ctx.textAlign = 'center'
    ctx.fillStyle = styles[theme][7]
    ctx.font = 14 * u + 'px VoyageMap'
    ctx.globalAlpha = 0.75
    const used = []
    for (const [name, , lon, lat, rank] of atlas.countries) {
      const x = w / 2 + wrap(lon - cam.x) * cam.sx,
        y = h / 2 + (-lat - cam.y) * cam.sy
      if (
        x < 0 ||
        x > w ||
        y < 0 ||
        y > h ||
        cam.sy / u < rank * 5 ||
        omit.some(
          (p) =>
            Math.abs(wrap(p.lon - lon)) * cam.sx < 100 * u &&
            Math.abs(p.lat - lat) * cam.sy < 90 * u,
        )
      )
        continue
      if (
        used.some(
          (p) => Math.abs(p.x - x) < 125 * u && Math.abs(p.y - y) < 23 * u,
        )
      )
        continue
      used.push({ x, y })
      ctx.fillText(name.toUpperCase().split('').join(' '), x, y)
    }
    ctx.restore()
  }
}
// Inverse orthographic projection onto an equirectangular texture.
export function makeGlobe(atlas, point, theme) {
  const size = 768
  const tex = atlas.makeCanvas(2048, 1024),
    src = tex.getContext('2d')
  paintMap(
    src,
    atlas,
    { x: 0, y: 0, sx: 2048 / 360, sy: 1024 / 180 },
    theme,
    1,
    false,
  )
  const rgb = src.getImageData(0, 0, 2048, 1024).data
  const disc = atlas.makeCanvas(size, size),
    c = disc.getContext('2d'),
    out = c.createImageData(size, size)
  const phi = (point.lat * Math.PI) / 180,
    cos = Math.cos(phi),
    sin = Math.sin(phi)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) * 2) / size - 1,
        y = 1 - ((j + 0.5) * 2) / size,
        r = x * x + y * y
      if (r > 1) continue
      const z = Math.sqrt(1 - r)
      const lon = wrap(
        point.lon + (Math.atan2(x, z * cos - y * sin) * 180) / Math.PI,
      )
      const lat = (Math.asin(clamp(z * sin + y * cos, -1, 1)) * 180) / Math.PI
      const k =
        4 *
        (Math.floor(((lon + 180) * 2048) / 360) +
          2048 * clamp(Math.floor(((90 - lat) * 1024) / 180), 0, 1023))
      const n = (j * size + i) * 4
      for (let a = 0; a < 3; a++)
        out.data[n + a] =
          rgb[k + a] * (0.6 + 0.55 * z - 0.2 * x + 0.22 * y) +
          r ** 8 * [30, 88, 140][a]
      out.data[n + 3] = 255
    }
  c.putImageData(out, 0, 0)
  return disc
}

// Index long paths by all intersecting 4° cells.
function indexTiles(lines) {
  const grid = new Map()
  for (const line of lines) {
    for (let i = Math.floor(line.l / 4); i <= line.r / 4; i++)
      for (let j = Math.floor(line.t / 4); j <= line.b / 4; j++) {
        const k = i * 100 + j
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(line)
      }
  }
  return (l, t, r, b) => {
    const items = new Set()
    for (let i = Math.floor(l / 4); i <= r / 4; i++)
      for (let j = Math.floor(t / 4); j <= b / 4; j++)
        for (const line of grid.get(i * 100 + j) || [])
          if (line.l < r && line.r > l && line.t < b && line.b > t)
            items.add(line)
    return items
  }
}
function streets(c, atlas, cam, theme, u, preview = false) {
  const { width: w, height: h } = c.canvas,
    { sx, sy } = cam,
    z = sy / u
  if (z < 20) return
  const dark = ['night', 'forest'].includes(theme)
  const left = wrap(cam.x) - w / 2 / sx,
    top = cam.y - h / 2 / sy
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (
    let offset = Math.floor((left + 180) / 360) * 360;
    offset < left + w / sx + 180;
    offset += 360
  ) {
    const l = left - offset,
      t = top,
      r = l + w / sx,
      b = t + h / sy
    const trace = ({ coords }) => {
      let x = (coords[0] - l) * sx,
        y = (coords[1] - t) * sy
      c.moveTo(x, y)
      for (let i = 2; i < coords.length; i += 2) {
        const X = (coords[i] - l) * sx,
          Y = (coords[i + 1] - t) * sy
        if (
          preview &&
          i < coords.length - 2 &&
          Math.abs(x - X) < 0.8 &&
          Math.abs(y - Y) < 0.8
        )
          continue
        x = X
        y = Y
        c.lineTo(x, y)
      }
    }
    const fade = ease((z - 20) / 60)
    if (z > 45) {
      const towns = atlas.urban(l, t, r, b)
      c.beginPath()
      for (const town of towns) trace(town)
      c.fillStyle = dark ? '#47505d' : '#d3d6d7'
      c.globalAlpha = fade * 0.76
      c.fill('evenodd')
      // Illustrative blocks, clipped to urban footprints, only at close range.
      if (z > 230) {
        c.save()
        c.clip('evenodd')
        c.globalAlpha = 0.55 * ease((z - 230) / 300)
        c.beginPath()
        for (const town of towns) {
          const x0 = (town.l - l) * sx,
            y0 = (town.t - t) * sy,
            x1 = (town.r - l) * sx,
            y1 = (town.b - t) * sy
          const step = 0.012 * sx
          for (let x = x0; x < x1; x += step) {
            c.moveTo(x, y0)
            c.lineTo(x + (y1 - y0) * 0.19, y1)
          }
          for (let y = y0; y < y1; y += step * 1.3) {
            c.moveTo(x0, y)
            c.lineTo(x1, y - (x1 - x0) * 0.19)
          }
        }
        c.strokeStyle = dark ? '#909ba8' : '#fff'
        c.lineWidth = u
        c.stroke()
        c.restore()
      }
    }
    c.beginPath()
    for (const road of atlas.roads(l, t, r, b)) trace(road)
    const weight = clamp(Math.sqrt(z / 155), 0.55, 2.2)
    c.globalAlpha = 0.65 * fade
    c.strokeStyle = dark ? '#19242e' : '#b3ac99'
    c.lineWidth = u * (weight + 1.25)
    c.stroke()
    c.globalAlpha = 0.86 * fade
    c.strokeStyle =
      theme === 'night'
        ? '#7e8490'
        : theme === 'forest'
          ? '#e7d899'
          : theme === 'day'
            ? '#fff2c7'
            : '#ffffff'
    c.lineWidth = u * weight
    c.stroke()
  }
  c.restore()
}

// Keep the original population priority for label collisions, including
// when the viewport straddles the date line.
export function indexCities(cities) {
  const cells = new Map()
  cities.forEach(([, , lon, lat], i) => {
    const key = Math.floor(lon / 4) * 100 + Math.floor(-lat / 4)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push(i)
  })
  return (cam, w, h) => {
    const x = wrap(cam.x),
      dx = w / 2 / cam.sx,
      dy = h / 2 / cam.sy
    const ids = []
    for (const center of [x, x - 360, x + 360]) {
      const l = Math.max(-180, center - dx),
        r = Math.min(180, center + dx)
      if (r < l) continue
      for (let i = Math.floor(l / 4); i <= r / 4; i++)
        for (
          let j = Math.floor(Math.max(-90, cam.y - dy) / 4);
          j <= Math.min(90, cam.y + dy) / 4;
          j++
        ) {
          const cell = cells.get(i * 100 + j)
          if (cell) ids.push(...cell)
        }
    }
    return ids.sort((a, b) => a - b).map((i) => cities[i])
  }
}
function cityLabels(c, atlas, cam, theme, u, omit) {
  const { width: w, height: h } = c.canvas,
    { sx, sy } = cam,
    z = sy / u
  if (z <= 40) return
  const dark = ['night', 'forest'].includes(theme)
  const filled = []
  c.save()
  c.lineJoin = 'round'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.font = 12 * u + 'px VoyageMap'
  for (const [name, , lon, lat, pop] of atlas.nearby(cam, w, h)) {
    const x = w / 2 + wrap(lon - cam.x) * sx,
      y = h / 2 + (-lat - cam.y) * sy
    if (
      x < 0 ||
      y < 0 ||
      x > w ||
      y > h ||
      pop * z * z < 6e8 ||
      omit.some(
        (p) =>
          Math.abs(wrap(p.lon - lon)) * sx < 95 * u &&
          Math.abs(p.lat - lat) * sy < 78 * u,
      )
    )
      continue
    if (
      filled.some(
        (p) => Math.abs(p.x - x) < 96 * u && Math.abs(p.y - y) < 50 * u,
      )
    )
      continue
    filled.push({ x, y })
    c.globalAlpha = 0.78 * ease((z - 40) / 55)
    c.fillStyle = dark ? '#c2cedd' : '#415066'
    c.strokeStyle = dark ? '#253239' : '#fff'
    c.lineWidth = u * 3
    c.strokeText(name, x, y + 12 * u)
    c.fillText(name, x, y + 12 * u)
    c.beginPath()
    c.arc(x, y, 2 * u, 0, 2 * Math.PI)
    c.fill()
  }
  c.restore()
}
// Extra schematic streets, anchored to actual roads and clipped to land.
// All pseudo-random offsets depend only on geographic coordinates, never time.
function localStreets(c, atlas, x0, x1, top, bottom, sx, sy, u, theme) {
  const z = sy / u
  if (z < 130) return
  const dark = theme === 'night' || theme === 'forest'
  c.save()
  c.clip('evenodd')
  c.globalAlpha = ease((z - 130) / 300) * 0.76
  const roads = atlas.roads(x0 - 0.2, top - 0.2, x1 + 0.2, bottom + 0.2)
  let seed
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function link(x, y, X, Y, d) {
    if (!d) {
      c.lineTo((X - x0) * sx, (Y - top) * sy)
      return
    }
    const k = (random() - 0.5) * 0.52
    const a = (x + X) / 2 + (Y - y) * k,
      b = (y + Y) / 2 + (x - X) * k
    link(x, y, a, b, d - 1)
    link(a, b, X, Y, d - 1)
  }
  c.beginPath()
  for (const { coords: v } of roads) {
    let prev = null
    for (let i = 0; i < v.length; i += 2) {
      const x = v[i],
        y = v[i + 1]
      if (x < x0 - 0.24 || x > x1 + 0.24 || y < top - 0.24 || y > bottom + 0.24)
        continue
      seed = (x * 127318 + y * 837482) | 0
      if (random() > 0.52) continue
      const angle = random() * Math.PI * 2,
        r = 0.033 + 0.115 * random()
      const X = x + r * Math.sin(angle),
        Y = y + r * Math.cos(angle)
      c.moveTo((x - x0) * sx, (y - top) * sy)
      link(x, y, X, Y, 4)
      if (prev && Math.hypot(prev[0] - X, prev[1] - Y) < 0.16)
        link(X, Y, ...prev, 4)
      prev = [X, Y]
    }
  }
  c.strokeStyle = dark ? '#53616b' : '#c3bda8'
  c.lineWidth = u * 1.1
  c.stroke()
  for (const [, , lon, lat, pop] of atlas.cities) {
    if (
      lon < x0 - 0.2 ||
      lon > x1 + 0.2 ||
      -lat < top - 0.2 ||
      -lat > bottom + 0.2
    )
      continue
    seed = (lon * 214354 + lat * 583547) | 0
    c.save()
    c.translate((lon - x0) * sx, (-lat - top) * sy)
    c.rotate(random() * 0.9 - 0.45)
    const size = clamp(Math.sqrt(pop) * 0.00018, 0.03, 0.15) * sy
    for (let area = 0; area < 6; area++) {
      c.save()
      c.translate(size * (random() - 0.5) * 1.6, size * (random() - 0.5) * 1.6)
      c.rotate(random() * 0.8 - 0.4)
      const a = (0.2 + 0.38 * random()) * size,
        b = (0.2 + 0.42 * random()) * size
      c.fillStyle = dark ? '#3a4652' : '#dadbd6'
      c.fillRect(-a, -b, 2 * a, 2 * b)
      c.beginPath()
      for (let x = -a; x < a; x += 0.008 * sy) {
        c.moveTo(x, -b)
        c.lineTo(x, b)
      }
      for (let y = -b; y < b; y += 0.01 * sy) {
        c.moveTo(-a, y)
        c.lineTo(a, y)
      }
      c.strokeStyle = dark ? '#65707d' : '#ffffff'
      c.lineWidth = 0.82 * u
      c.stroke()
      c.restore()
    }
    c.restore()
  }
  c.restore()
}
