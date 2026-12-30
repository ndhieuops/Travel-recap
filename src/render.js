import {
  timeline,
  arc,
  project,
  camera,
  clamp,
  ease,
  km,
  region,
} from './trip.js'
import { mapPainter, makeGlobe } from './map.js'
import flags from './flags.json' with { type: 'json' }

function round(c, x, y, w, h, r, fill) {
  c.fillStyle = fill
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function circle(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}
function path(c, points, fill) {
  c.fillStyle = fill
  c.beginPath()
  c.moveTo(...points[0])
  for (const p of points.slice(1)) c.lineTo(...p)
  c.closePath()
  c.fill()
}
function sideView(c, mode, angle, time) {
  // Face the direction of travel while keeping windows, wheels and riders upright.
  c.save()
  if (Math.cos(angle) < 0) c.scale(-1, 1)
  c.rotate(Math.sin(angle) * 0.18)
  const ink = '#142743',
    white = '#fafcff'
  const stroke = (pts, color, width) => {
    c.beginPath()
    c.moveTo(...pts[0])
    for (const v of pts.slice(1)) c.lineTo(...v)
    c.lineWidth = width
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = color
    c.stroke()
  }
  function wheel(x, y, r) {
    circle(c, x, y, r + 1.6, white)
    circle(c, x, y, r, ink)
    circle(c, x, y, r * 0.52, '#acc7df')
    circle(c, x, y, r * 0.2, ink)
  }
  if (mode === 'motor' || mode === 'bike') {
    const bike = mode === 'bike',
      body = bike ? '#53dfb2' : '#ff534b'
    for (const x of [-20, 20]) wheel(x, 11, 10)
    stroke(
      [
        [-20, 11],
        [0, 11],
        [12, -4],
        [20, 11],
      ],
      white,
      5,
    )
    stroke(
      [
        [-20, 11],
        [-10, -4],
        [12, -4],
        [20, 11],
      ],
      body,
      3.2,
    )
    stroke(
      [
        [-15, -7],
        [-7, -7],
      ],
      ink,
      5,
    )
    if (!bike) {
      path(
        c,
        [
          [-28, -6],
          [-12, -6],
          [1, -1],
          [12, -7],
          [8, 8],
          [-5, 11],
          [-12, 4],
          [-28, 0],
        ],
        body,
      )
      stroke(
        [
          [-26, -4],
          [-12, -3],
          [0, 2],
        ],
        '#ffac70',
        2.4,
      )
      circle(c, 14, -4, 4, '#ffdf66')
      stroke(
        [
          [-23, 5],
          [-4, 9],
        ],
        '#adbbc7',
        4,
      )
    }
    const pedal = bike ? Math.sin(time * 12) * 5 : 0
    stroke(
      [
        [-9, -5],
        [1, 0],
        [pedal, 11],
      ],
      ink,
      6,
    )
    stroke(
      [
        [-9, -7],
        [-4, -17],
      ],
      '#36a7f2',
      10,
    )
    stroke(
      [
        [-3, -16],
        [4, -9],
        [12, -10],
      ],
      white,
      4,
    )
    circle(c, -1, -24, 8, white)
    round(c, -1, -26, 8, 6, 2, ink)
    stroke(
      [
        [11, -10],
        [14, -4],
      ],
      white,
      2,
    )
  } else if (mode === 'walk') {
    const swing = Math.sin(time * 10)
    stroke(
      [
        [-2, 2],
        [-14 * swing, 23],
      ],
      '#78b7fd',
      7,
    )
    stroke(
      [
        [-2, 2],
        [12 * swing, 21],
        [12 * swing + 5, 22],
      ],
      white,
      7,
    )
    round(c, -15, -14, 12, 17, 4, '#ff7e58')
    stroke(
      [
        [-2, 3],
        [2, -13],
      ],
      '#ffbe4f',
      12,
    )
    stroke(
      [
        [2, -11],
        [swing * 11, -5],
        [swing * 11 + 5, -2],
      ],
      white,
      5,
    )
    circle(c, 4, -24, 7, white)
  } else if (mode === 'sail') {
    path(
      c,
      [
        [-34, 9],
        [33, 9],
        [24, 21],
        [-22, 21],
      ],
      '#ff9b45',
    )
    stroke(
      [
        [-30, 13],
        [28, 13],
      ],
      white,
      3,
    )
    stroke(
      [
        [-4, -31],
        [-4, 9],
      ],
      white,
      3,
    )
    path(
      c,
      [
        [-8, -28],
        [-8, 4],
        [-29, 4],
      ],
      '#ff7558',
    )
    path(
      c,
      [
        [0, -25],
        [0, 5],
        [28, 5],
      ],
      white,
    )
  } else if (mode === 'bullet') {
    path(
      c,
      [
        [-41, -14],
        [13, -14],
        [24, -10],
        [42, 8],
        [42, 13],
        [-41, 13],
      ],
      white,
    )
    path(
      c,
      [
        [-40, -7],
        [26, -7],
        [33, 0],
        [-40, 0],
      ],
      '#20496f',
    )
    stroke(
      [
        [-40, 7],
        [39, 7],
      ],
      '#2d89fa',
      4,
    )
    for (let x = -33; x < 15; x += 11) round(c, x, -7, 2, 8, 1, white)
    stroke(
      [
        [-36, 15],
        [34, 15],
      ],
      '#8db0ca',
      3,
    )
  } else if (mode === 'truck') {
    round(c, -34, -19, 42, 33, 3, '#f5fbff')
    round(c, 10, -12, 22, 26, 4, '#ff654f')
    round(c, 16, -9, 16, 10, 2, ink)
    for (let x = -29; x < 6; x += 6) round(c, x, -16, 2, 26, 1, '#b6cadf')
    for (const x of [-24, -11, 22]) wheel(x, 15, 6)
  } else {
    const train = mode === 'train',
      color = train ? '#f44d43' : '#ffb834'
    if (train)
      stroke(
        [
          [-11, -17],
          [-3, -25],
          [8, -17],
        ],
        white,
        3,
      )
    round(c, -34, -18, 68, 34, 6, white)
    round(c, -34, -2, 68, 17, 4, color)
    for (let x = -30; x <= 21; x += 10) round(c, x, -14, 8, 11, 2, ink)
    if (!train) round(c, 10, -14, 8, 26, 2, '#314663')
    round(c, 29, 5, 6, 5, 2, '#fffed4')
    for (const x of train ? [-25, -14, 14, 25] : [-20, 20])
      wheel(x, 15, train ? 5 : 6)
  }
  c.restore()
}

export function vehicle(c, mode, angle, time = 0) {
  if (!['plane', 'paper', 'boat', 'car', 'helicopter'].includes(mode)) {
    sideView(c, mode, angle, time)
    return
  }

  c.save()
  c.rotate(angle + Math.PI / 2)
  c.shadowBlur = 9
  c.shadowColor = '#061326bc'
  c.shadowOffsetY = 6
  if (mode === 'plane') {
    for (const s of [-1, 1]) {
      round(c, s * 12 - 2.6, -10, 5.2, 14, 2, '#d2e2fa')
      path(
        c,
        [
          [s * 2, -11],
          [s * 31, 7],
          [s * 32, 12],
          [s * 3, 4],
        ],
        '#f3f8ff',
      )
      path(
        c,
        [
          [s * 2, 18],
          [s * 12, 26],
          [s * 12, 29],
          [s * 2, 27],
        ],
        '#e6f2ff',
      )
    }
    const g = c.createLinearGradient(-5, 0, 5, 0)
    g.addColorStop(0, '#a4b7d1')
    g.addColorStop(0.45, '#fff')
    g.addColorStop(1, '#dbebff')
    c.fillStyle = g
    c.beginPath()
    c.ellipse(0, -2, 5.2, 33, 0, 0, Math.PI * 2)
    c.fill()
    c.shadowColor = 'transparent'
    path(
      c,
      [
        [-3.5, -24],
        [0, -26],
        [3.5, -24],
        [3.5, -21],
        [0, -22],
        [-3.5, -21],
      ],
      '#244064',
    )
    path(
      c,
      [
        [0, 12],
        [2, 29],
        [0, 33],
        [-2, 29],
      ],
      '#3175dd',
    )
  } else if (mode === 'paper') {
    path(
      c,
      [
        [0, -32],
        [-25, 23],
        [0, 13],
        [25, 23],
      ],
      '#ff5586',
    )
    c.shadowColor = 'transparent'
    path(
      c,
      [
        [0, -32],
        [-6, 17],
        [1, 26],
        [6, 17],
      ],
      '#b02657',
    )
    path(
      c,
      [
        [0, -32],
        [1, 26],
        [6, 17],
      ],
      '#ffe2ea',
    )
  } else if (mode === 'helicopter') {
    for (const x of [-14, 14]) round(c, x - 1, -16, 3, 36, 1, '#c6dced')
    path(
      c,
      [
        [-6, 4],
        [6, 4],
        [2, 34],
        [-2, 34],
      ],
      '#fbb438',
    )
    round(c, -10, 27, 20, 4, 2, '#ffce56')
    round(c, -11, -25, 22, 39, 10, '#ffb638')
    c.shadowColor = 'transparent'
    round(c, -9, -22, 18, 12, 6, '#19436b')
    c.translate(0, -4)
    c.rotate(time * 14)
    for (let i = 0; i < 4; i++) {
      round(c, -2, 3, 4, 32, 2, '#edf8ff')
      c.rotate(Math.PI / 2)
    }
    circle(c, 0, 0, 4, '#153b66')
  } else if (mode === 'boat') {
    path(
      c,
      [
        [0, -30],
        [14, -9],
        [12, 23],
        [-12, 23],
        [-14, -9],
      ],
      '#f7fbff',
    )
    round(c, -9, -10, 18, 27, 4, '#4081cc')
    round(c, -6, -4, 12, 15, 2, '#fff')
  } else {
    round(c, -13, -24, 26, 48, 8, '#ffb443')
    c.shadowColor = 'transparent'
    round(c, -11, -16, 22, 11, 4, '#15344c')
    round(c, -10, 10, 20, 7, 3, '#264867')

    for (const x of [-9, 6]) round(c, x, -23, 4, 4, 2, '#fff')
  }
  c.restore()
}
function nameTag(c, p, x, y, trip, atlas, boxes, W, H, below = false) {
  const white = trip.label === 'white',
    plain = trip.label === 'plain'
  const flag = trip.flags ? flags.indexOf(p.country) : -1
  c.font = '23px VoyageMap'
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  let name = p.name
  const maxWidth = Math.min(W * 0.54, 350)
  while (c.measureText(name).width > maxWidth) name = name.slice(0, -2) + '…'
  const width = c.measureText(name).width + (flag >= 0 ? 65 : 28),
    height = 46
  const opts = [
    [-width / 2, below ? 17 : -65],
    [-width / 2, below ? -65 : 17],
    [19, -23],
    [-width - 19, -23],
  ]
  for (const [dx, dy] of opts) {
    const left = clamp(x + dx, 8, W - 8 - width),
      top = y + dy
    if (
      top < 4 ||
      top + height > H - 4 ||
      boxes.some(
        (b) =>
          left < b.x + b.w + 4 &&
          left + width + 4 > b.x &&
          top < b.y + b.h + 4 &&
          top + height + 4 > b.y,
      )
    )
      continue
    boxes.push({ x: left, y: top, w: width, h: height })
    c.save()
    c.translate(left, top)
    if (!plain) {
      round(c, 0, 0, width, height, 13, white ? '#fdfdff' : '#101d32db')
      c.lineWidth = 1
      c.strokeStyle = '#ffffff55'
      c.stroke()
    } else {
      c.shadowColor = '#000'
      c.shadowBlur = 6
    }
    if (flag >= 0)
      c.drawImage(
        atlas.flags,
        (flag % 16) * 64,
        Math.floor(flag / 16) * 48,
        64,
        48,
        14,
        12,
        29,
        22,
      )
    c.fillStyle = white ? '#132641' : 'white'
    if (plain) {
      c.lineWidth = 3
      c.strokeStyle = '#12223e'
      c.strokeText(name, flag >= 0 ? 51 : 14, 24)
    }
    c.fillText(name, flag >= 0 ? 51 : 14, 24)
    c.restore()
    return
  }
}
function line(c, a, b, progress, point) {
  const mid = point(0.5),
    tip = point(progress)
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.quadraticCurveTo(
    a.x + (mid.x * 2 - (a.x + b.x) / 2 - a.x) * progress,
    a.y + (mid.y * 2 - (a.y + b.y) / 2 - a.y) * progress,
    tip.x,
    tip.y,
  )
  c.lineCap = 'round'
  const weight = b.lanes ? clamp(4 / b.lanes, 0.38, 1) : 1
  for (const [width, color] of [
    [b.lanes ? 12 : 18, b.color + '32'],
    [8, '#10192d70'],
    [6, b.color],
    [1.5, '#ffffff90'],
  ]) {
    c.lineWidth = width * weight
    c.strokeStyle = color
    c.stroke()
  }
}
export function viewAt(trip, tl, w, h, t) {
  if (tl.points.length < 2) {
    const p = tl.points[0]
    return {
      cam: { x: p?.x ?? 106, y: p?.y ?? -16, sx: w / 28, sy: w / 28 },
      fading: 0,
    }
  }
  return {
    ...camera(trip, tl, w, h, t),
    fading: trip.globe ? 1 - ease((t - 0.78) / 0.42) : 0,
  }
}

export function renderer(atlas) {
  const map = mapPainter(atlas)
  let globe, key
  return (ctx, trip, time, tl = timeline(trip), prepared) => {
    const { width: w, height: h } = ctx.canvas,
      u = Math.min(w, h) / 800,
      W = w / u,
      H = h / u
    const t = clamp(time, 0, tl.duration),
      { points, end } = tl
    const { cam, index, progress, fading } =
      prepared ?? viewAt(trip, tl, w, h, t)
    ctx.save()
    if (fading < 1) map(ctx, cam, trip.theme, u, points, prepared?.tile)
    if (points.length < 2) {
      const p = points[0]
      if (p) {
        ctx.scale(u, u)
        circle(ctx, W / 2, H / 2, 9, 'white')
        nameTag(ctx, p, W / 2, H / 2, trip, atlas, [], W, H)
      }
      ctx.restore()
      return
    }
    ctx.scale(u, u)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    const ps = points.map((p) => {
      const v = project(cam, p, w, h)
      return { ...p, x: v.x / u, y: v.y / u }
    })
    if (fading > 0) {
      const p = points[0],
        id = [p.lon, p.lat, trip.theme].join()
      if (!prepared && key !== id) {
        globe = makeGlobe(atlas, p, trip.theme)
        key = id
      }
      ctx.save()
      ctx.globalAlpha = fading
      ctx.fillStyle = '#080f1e'
      ctx.fillRect(0, 0, W, H)
      const r = 290 + t * 42 + ease((t - 0.45) / 0.85) * Math.max(W, H) * 0.52
      if (prepared) {
        const glow = ctx.createRadialGradient(
          W / 2,
          H / 2,
          r - 1,
          W / 2,
          H / 2,
          r + 55,
        )
        glow.addColorStop(0, '#2a80c996')
        glow.addColorStop(1, '#2a80c900')
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, W, H)
      } else {
        ctx.shadowBlur = 40 * u
        ctx.shadowColor = '#2a80c9'
      }
      ctx.drawImage(
        prepared?.globe ?? globe,
        W / 2 - r,
        H / 2 - r,
        r * 2,
        r * 2,
      )
      ctx.shadowBlur = 0
      ctx.font = '34px VoyageMap'
      ctx.fillStyle = '#fff'
      ctx.fillText(region(p.country), W / 2, H * 0.92)
      ctx.restore()
    }
    // Project the same world-space quadratic that the camera tracks.
    function segment(j) {
      return (fraction) => {
        const v = project(cam, arc(points[j - 1], points[j], fraction), w, h)
        return { x: v.x / u, y: v.y / u }
      }
    }
    const a = ps[index - 1],
      b = ps[index],
      tip = segment(index)(progress)
    const active = t >= points[0].end && t < end
    for (let j = 1; j <= index; j++)
      line(ctx, ps[j - 1], ps[j], j === index ? progress : 1, segment(j))
    const candidates = [b, a, ...ps.slice(0, index - 1).reverse()].filter(
      (p) =>
        p.x >= 0 &&
        p.x <= W &&
        p.y >= 0 &&
        p.y <= H &&
        (p !== b || t > points[0].end - 0.3),
    )
    const ordered = candidates.filter(
      (p, i) =>
        !candidates
          .slice(0, i)
          .some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 8),
    )
    const boxes =
      trip.stats && t >= end + 0.6
        ? [{ x: W / 2 - 376, y: H - 159, w: 752, h: 132 }]
        : []
    if (active) boxes.push({ x: tip.x - 25, y: tip.y - 25, w: 50, h: 50 })
    for (const p of ordered) {
      const r = p === a || p === b ? 8 : 6
      if (p === b && active)
        circle(ctx, p.x, p.y, 14 + 7 * ((t * 2) % 1), '#ffffff40')
      circle(ctx, p.x, p.y, r + 3, '#fff')
      circle(ctx, p.x, p.y, r, p.color)
      boxes.push({ x: p.x - r, y: p.y - r, w: r * 2, h: r * 2 })
    }
    if (trip.label !== 'none')
      for (const p of ordered) {
        const below =
          (a.lanes || b.lanes) &&
          (p === a || p === b) &&
          p.y > (p === a ? b.y : a.y)
        nameTag(ctx, p, p.x, p.y, trip, atlas, boxes, W, H, below)
      }
    if (active) {
      const next = segment(index)(progress + 0.001)
      ctx.save()
      ctx.translate(tip.x, tip.y)
      vehicle(ctx, b.mode, Math.atan2(next.y - tip.y, next.x - tip.x), t)
      ctx.restore()
      ctx.textAlign = 'center'
      ctx.font = '20px VoyageMap'
      round(ctx, W / 2 - 74, H - 66, 148, 40, 20, '#07162dab')
      ctx.fillStyle = 'white'
      ctx.fillText('+ ' + km(b.d * progress), W / 2, H - 45)
    }
    if (trip.stats && t > end + 0.55) {
      ctx.globalAlpha = ease((t - end - 0.55) / 0.7)
      const y = H - 94 + (1 - ctx.globalAlpha) * 40
      round(ctx, W / 2 - 376, y - 65, 752, 132, 26, '#0a182fe6')
      ctx.textAlign = 'center'
      ;[
        [tl.count, 'ĐỊA ĐIỂM'],
        [ps.length - 1, 'CHẶNG'],
        [tl.countries, 'QUỐC GIA'],
        [Math.round(tl.total).toLocaleString('vi-VN'), 'KM'],
      ].forEach(([n, l], i) => {
        const x = W / 2 + (i - 1.5) * 182
        ctx.fillStyle = '#fff'
        ctx.font = '40px VoyageMap'
        ctx.fillText(n, x, y - 15)
        ctx.fillStyle = '#c8ddff'
        ctx.font = '16px VoyageMap'
        ctx.fillText(l, x, y + 30)
      })
    }
    ctx.restore()
  }
}
