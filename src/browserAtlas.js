import {
  TILE_MARGIN,
  covers,
  indexCities,
  loadAtlas,
  renderTile,
} from './map.js'

async function localAtlas() {
  const atlas = await loadAtlas(
    (name) => fetch('/map/' + name).then((r) => r.json()),
    async (name) => {
      const img = new Image()
      img.src = '/map/' + name
      await img.decode()
      return img
    },
    (width, height) =>
      Object.assign(document.createElement('canvas'), { width, height }),
  )
  return { ...atlas, request: async (view) => renderTile(atlas, view) }
}

export async function readMap() {
  if (
    typeof Worker === 'undefined' ||
    !globalThis.OffscreenCanvas?.prototype.transferToImageBitmap
  )
    return localAtlas()
  let worker
  try {
    worker = new Worker(new URL('./map.worker.js', import.meta.url), {
      type: 'module',
    })
    const pending = new Map()
    let serial = 0,
      fallback
    const { cities, countries, flags } = await new Promise(
      (resolve, reject) => {
        worker.onerror = reject
        worker.onmessage = ({ data }) =>
          data.failed ? reject() : resolve(data)
      },
    )
    worker.onmessage = ({ data: { id, bitmap } }) => {
      pending.get(id).resolve(bitmap)
      pending.delete(id)
    }
    worker.onerror = () => {
      worker.terminate()
      fallback = localAtlas()
      for (const { view, resolve } of pending.values())
        resolve(fallback.then((atlas) => atlas.request(view)))
      pending.clear()
    }
    return {
      countries,
      flags,
      nearby: indexCities(cities),
      request(view) {
        if (fallback) return fallback.then((atlas) => atlas.request(view))
        return new Promise((resolve) => {
          const id = ++serial
          pending.set(id, { view, resolve })
          worker.postMessage({ ...view, id })
        })
      },
      dispose() {
        worker.terminate()
        flags.close()
        pending.clear()
      },
    }
  } catch {
    worker?.terminate()
    return localAtlas()
  }
}

// The picker and preview share one worker. Each consumer keeps one request
// in flight and a bounded cache, independent of the length of the trip.
export function mapCache(atlas, redraw, onError) {
  const tiles = []
  let globe,
    pending = false,
    closed = false,
    limit = 2
  function request(view) {
    if (pending || closed) return
    pending = true
    atlas
      .request(view)
      .then((bitmap) => {
        pending = false
        if (closed) return bitmap.close?.()
        if (view.point) {
          globe?.bitmap.close?.()
          globe = { ...view, bitmap }
        } else {
          tiles.push({ ...view, bitmap })
          limit = Math.max(
            3,
            Math.min(12, Math.floor(16000000 / (bitmap.width * bitmap.height))),
          )
          while (tiles.length > limit) tiles.shift().bitmap.close?.()
        }
        redraw()
      })
      .catch(() => {
        if (!closed) onError()
      })
  }
  function touch(tile) {
    const index = tiles.indexOf(tile)
    if (index < 0 || index === tiles.length - 1) return
    tiles.splice(index, 1)
    tiles.push(tile)
  }
  return {
    touch,
    get busy() {
      return pending
    },
    get limit() {
      return limit
    },
    globe(point, theme) {
      if (
        globe &&
        globe.theme === theme &&
        globe.point.lon === point.lon &&
        globe.point.lat === point.lat
      )
        return globe.bitmap
      request({ point, theme })
    },
    tile(cam, theme, w, h, u, ahead) {
      const cached = tiles.find(
        (tile) =>
          tile.w === w &&
          tile.h === h &&
          tile.theme === theme &&
          tile.u === u &&
          covers(tile, cam, w, h),
      )
      if (cached) {
        touch(cached)
        return cached
      }
      // Centre the spare margin along the next movement when both views fit.
      if (
        ahead &&
        covers(
          {
            cam: ahead,
            bitmap: { width: w * TILE_MARGIN, height: h * TILE_MARGIN },
          },
          cam,
          w,
          h,
          0.9,
        )
      )
        cam = ahead
      request({ cam, theme, w, h, u })
    },
    dispose() {
      closed = true
      for (const tile of tiles) tile.bitmap.close?.()
      globe?.bitmap.close?.()
    },
  }
}
