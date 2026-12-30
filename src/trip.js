export const formats = {
  '1:1': [1080, 1080],
  '16:9': [1920, 1080],
  '9:16': [1080, 1920],
}
export const palette = [
  '#49adff',
  '#fa6189',
  '#5aefb6',
  '#ffaf61',
  '#ba91ff',
  '#ffdf6c',
  '#22d3ee',
  '#ff684f',
  '#b1ec57',
  '#818cf8',
  '#ef78e2',
  '#f1f5f9',
  '#1469ef',
  '#de174c',
  '#08a579',
  '#ef7b10',
  '#9142f4',
  '#eab308',
  '#0891b2',
  '#c53722',
  '#65a30d',
  '#5046df',
  '#c026ad',
  '#273854',
]
export const vehicles = {
  plane: 'Máy bay',
  paper: 'Máy bay giấy',
  helicopter: 'Trực thăng',
  car: 'Ô tô',
  motor: 'Xe máy',
  bus: 'Xe buýt',
  train: 'Tàu hỏa',
  bullet: 'Tàu cao tốc',
  truck: 'Xe tải',
  boat: 'Tàu thủy',
  sail: 'Thuyền buồm',
  bike: 'Xe đạp',
  walk: 'Đi bộ',
}
export const themes = {
  night: 'Đêm xanh',
  day: 'Ban ngày',
  forest: 'Địa hình',
  mono: 'Tối giản',
}
export const labels = {
  glass: 'Trong suốt',
  white: 'Nền trắng',
  plain: 'Chữ nổi',
  none: 'Ẩn nhãn',
}
export const defaults = {
  title: 'Việt Nam qua những chuyến bay',
  aspect: '1:1',
  theme: 'night',
  label: 'glass',
  globe: true,
  stats: true,
  follow: true,
  flags: true,
  speed: 1,
  stops: [],
}
export function stop(name, country, lon, lat, i = 0, mode = 'plane') {
  return {
    name,
    country,
    lon,
    lat,
    mode,
    color: palette[Math.max(0, i - 1) % palette.length],
    duration: 2.4,
  }
}
export const example = {
  ...defaults,
  stops: [
    stop('Hà Nội', 'VN', 105.8342, 21.0278),
    stop('Đà Nẵng', 'VN', 108.2022, 16.0544, 1),
    stop('Huế', 'VN', 107.59, 16.4637, 2, 'paper'),
    stop('Nha Trang', 'VN', 109.1967, 12.2388, 3),
    stop('Hồ Chí Minh', 'VN', 106.6297, 10.8231, 4),
    stop('Phú Quốc', 'VN', 103.984, 10.22, 5),
  ],
}
const rad = Math.PI / 180
export const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(n, b))
export const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180
export const mix = (a, b, t) => a + (b - a) * t
export function distance(a, b) {
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 2 * 6371.0088 * Math.asin(Math.sqrt(clamp(h)))
}
export const km = (n) => Math.round(n).toLocaleString('vi-VN') + ' km'
const regions = new Intl.DisplayNames('vi', { type: 'region' })
export const region = (code) => (code ? regions.of(code) : 'Tùy chỉnh')
export const ease = (t) => {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
export const FPS = 30
// Round each leg once. Accumulate integer frames so long sequences can't
// drift across frame boundaries through repeated floating-point additions.
export const legFrames = (duration, speed) =>
  Math.max(1, Math.round((duration / speed) * FPS))

export function formatTime(seconds) {
  const ms = Math.round(seconds * 1000)
  const hours = Math.floor(ms / 3600000)
  const mins = Math.floor(ms / 60000) % 60
  const secs = Math.floor(ms / 1000) % 60
  const pad = (n) => String(n).padStart(2, '0')
  const fraction = String(ms % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '')
  return (
    (hours ? pad(hours) + ':' : '') +
    pad(mins) +
    ':' +
    pad(secs) +
    (fraction ? '.' + fraction : '')
  )
}
function curvature(mode) {
  return ['plane', 'paper', 'helicopter'].includes(mode) ? 0.68 : 0.19
}

// A reversed chord has the opposite normal, so group each direction separately.
// At t = 1/2 the distance from the chord is bend × chord length / 4.
function separateRoutes(points) {
  const groups = new Map()
  const key = (p) =>
    Math.round(wrap(p.lon) * 1e6) + ',' + Math.round(p.lat * 1e6)
  for (let i = 1; i < points.length; i++) {
    const b = points[i]
    if (!b.d) continue
    const route = key(points[i - 1]) + '>' + key(b)
    if (!groups.has(route)) groups.set(route, [])
    groups.get(route).push(b)
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue
    // Keep ground travel on the inside, with a stable order for equal modes.
    group.sort((a, b) => curvature(a.mode) - curvature(b.mode))
    const center =
      group.reduce((sum, p) => sum + curvature(p.mode), 0) / group.length
    const span = Math.min(0.96, 0.32 * (group.length - 1))
    const start = clamp(center - span / 2, 0.15, 1.11 - span)
    group.forEach((p, i) => {
      p.bend = start + (span * i) / (group.length - 1)
      p.lanes = group.length
    })
  }
}
export function timeline(trip) {
  const points = []
  let cursor = trip.globe ? Math.round(2.2 * FPS) : 0,
    total = 0
  for (const [i, p] of trip.stops.entries()) {
    const prev = points.at(-1)
    const x = i ? prev.x + wrap(p.lon - prev.x) : p.lon
    const d = i ? distance(prev, p) : 0
    total += d
    const start = cursor / FPS
    const frames = i ? legFrames(p.duration, trip.speed) : 0
    cursor += frames
    points.push({ ...p, x, y: -p.lat, start, end: cursor / FPS, frames, d })
  }
  separateRoutes(points)
  const frames = cursor + Math.round((trip.stats ? 2.8 : 0.6) * FPS)
  return {
    points,
    total,
    frames,
    end: cursor / FPS,
    duration: frames / FPS,
    count: new Set(points.map((p) => p.lon + ',' + p.lat)).size,
    countries: new Set(points.map((p) => p.country).filter(Boolean)).size,
  }
}
export function arc(a, b, t) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    k = b.bend ?? curvature(b.mode)
  return {
    x: mix(a.x, b.x, t) + dy * k * t * (1 - t),
    y: mix(a.y, b.y, t) - dx * k * t * (1 - t),
  }
}
export function frame(points, w, h) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const x = (Math.min(...xs) + Math.max(...xs)) / 2,
    y = (Math.min(...ys) + Math.max(...ys)) / 2
  const stretch = clamp(Math.cos(y * rad), 0.3, 1) * 1.14
  const scale = Math.max(
    w / 360 / stretch,
    Math.min(
      (w * 0.62) / (Math.max(...xs) - Math.min(...xs) || 0.001) / stretch,
      (h * 0.58) / (Math.max(...ys) - Math.min(...ys) || 0.001),
      Math.min(w, h) * 1.3,
    ),
  )
  return { x, y, sx: scale * stretch, sy: scale }
}
export function project(cam, p, w, h) {
  return {
    x: w / 2 + (p.x - cam.x) * cam.sx,
    y: h / 2 + (p.y - cam.y) * cam.sy,
  }
}
export function invert(cam, x, y, w, h) {
  return {
    lon: wrap((x - w / 2) / cam.sx + cam.x),
    lat: clamp(-((y - h / 2) / cam.sy + cam.y), -90, 90),
  }
}
function blend(a, b, t) {
  return {
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    sx: Math.exp(mix(Math.log(a.sx), Math.log(b.sx), t)),
    sy: Math.exp(mix(Math.log(a.sy), Math.log(b.sy), t)),
  }
}
export function camera(trip, tl, w, h, t) {
  const { points: p, end } = tl
  const all = frame(p, w, h)
  if (trip.stats)
    all.y += ((Math.min(w, h) * 0.09) / all.sy) * ease((t - end) / 1.2)
  const i = Math.max(
    1,
    p.findIndex((v, j) => j > 0 && t < v.end),
  )
  const index = t >= end ? p.length - 1 : i
  const b = p[index],
    a = p[index - 1]
  const progress = clamp((t - b.start) / (b.end - b.start))
  const shot = (j) => frame([p[j - 1], p[j]], w, h)
  let cam = all
  if (trip.follow) {
    const focus = shot(index)
    cam = focus
    // Adjacent shots share the geometric mean of scales and a common
    // waypoint at their boundary. Ease has zero derivative on either end.
    const k = ease(Math.min(progress, 1 - progress) * 3)
    if (progress < 0.5 && index > 1)
      cam = blend(shot(index - 1), focus, 0.5 + 0.5 * k)
    if (progress >= 0.5 && index < p.length - 1)
      cam = blend(focus, shot(index + 1), 0.5 - 0.5 * k)
    const tip = arc(a, b, ease(progress))
    cam = { ...cam, x: mix(tip.x, focus.x, k), y: mix(tip.y, focus.y, k) }
    const fitX = (w * 0.39) / Math.max(0.00001, Math.abs(tip.x - cam.x))
    const fitY = (h * 0.39) / Math.max(0.00001, Math.abs(tip.y - cam.y))
    const factor = Math.min(1, fitX / cam.sx, fitY / cam.sy)
    cam.sx *= factor
    cam.sy *= factor
    if (t >= end)
      cam = blend(cam, all, ease((t - end) / (trip.stats ? 1.2 : 0.6)))
  }
  if (trip.globe && t < 2.2) {
    const start = { x: p[0].x, y: p[0].y, sx: w / 110, sy: w / 110 }
    cam = blend(start, cam, ease((t - 0.85) / 1.35))
  }
  return { cam, index, progress: ease(progress) }
}
