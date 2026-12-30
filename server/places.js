import { z } from 'zod'

const base = process.env.PHOTON_URL || 'https://photon.komoot.io'
const query = z.union([
  z.object({ q: z.string().trim().min(2).max(100) }).strict(),
  z
    .object({
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
    })
    .strict(),
])
const cache = new Map()
const pending = new Map()
let retryAt = 0
const clean = (s) =>
  typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : ''

// Photon returns GeoJSON, with longitude before latitude. Never pass
// arbitrary provider properties or markup into a trip or downstream URL.
function normalize(features) {
  const unique = new Map()
  for (const f of features) {
    const p = f?.properties
    if (
      !p ||
      f.geometry?.type !== 'Point' ||
      !Array.isArray(f.geometry.coordinates)
    )
      continue
    const [lon, lat] = f.geometry.coordinates
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180
    )
      continue
    const street = [p.housenumber, p.street]
      .map(clean)
      .filter(Boolean)
      .join(' ')
    const name = (
      clean(p.name) ||
      street ||
      clean(p.locality) ||
      clean(p.city) ||
      clean(p.state) ||
      clean(p.country)
    )
      .slice(0, 100)
      .trim()
    if (!name) continue
    const details = [street, p.district, p.city, p.county, p.state, p.country]
      .map(clean)
      .filter((s) => s && s !== name)
    const address = [...new Set(details)].join(', ').slice(0, 300)
    const code = clean(p.countrycode).toUpperCase()
    const country = /^[A-Z]{2}$/.test(code) ? code : ''
    unique.set(JSON.stringify([name, lat, lon]), {
      name,
      address,
      country,
      lat,
      lon,
    })
    if (unique.size === 10) break
  }
  return [...unique.values()]
}

async function request(params) {
  const search = 'q' in params
  const url = new URL(
    search ? 'api' : 'reverse',
    base.replace(/\/+$/, '') + '/',
  )
  url.search = new URLSearchParams({
    ...params,
    limit: 10,
    ...(search ? {} : { radius: 5 }),
  })
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'vi,en;q=0.8',
      'User-Agent':
        'TravelRecap/1.0 (+https://github.com/ndhieuops/Travel-recap)',
    },
  })
  if (response.status === 429) {
    const seconds = Number(response.headers.get('Retry-After')) || 60
    retryAt = Date.now() + Math.max(60, seconds) * 1000
  }
  if (!response.ok) throw Error('Provider HTTP ' + response.status)
  const { features } = await response.json()
  if (!Array.isArray(features)) throw Error('Unexpected GeoJSON')
  return normalize(features)
}

export async function onlinePlaces(req, res) {
  const params = query.parse(req.body)
  if (params.q) params.q = params.q.normalize('NFC').replace(/\s+/g, ' ')
  const key = JSON.stringify(params)
  const hit = cache.get(key)
  if (hit && hit.until > Date.now()) return res.json(hit.items)
  if (Date.now() < retryAt)
    return res
      .status(429)
      .json({ error: 'Dịch vụ bản đồ đang bận. Vui lòng thử lại sau.' })
  try {
    let task = pending.get(key)
    if (!task) {
      task = request(params)
        .then((items) => {
          if (cache.size >= 500) cache.delete(cache.keys().next().value)
          cache.set(key, {
            items,
            until: Date.now() + (items.length ? 86400000 : 300000),
          })
          return items
        })
        .finally(() => pending.delete(key))
      pending.set(key, task)
    }
    res.json(await task)
  } catch (err) {
    console.warn(
      'Photon:',
      err.cause?.code || err.name,
      err.message.startsWith('Provider HTTP') ? err.message : '',
    )
    res
      .status(503)
      .json({
        error:
          Date.now() < retryAt
            ? 'Dịch vụ bản đồ đang bận. Vui lòng thử lại sau.'
            : 'Không kết nối được dịch vụ bản đồ. Bạn vẫn có thể tìm trong máy hoặc ghim thủ công.',
      })
  }
}
