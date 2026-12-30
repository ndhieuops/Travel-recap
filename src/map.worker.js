import { loadAtlas, renderTile } from './map.js'

async function start() {
  const atlas = await loadAtlas(
    (name) => fetch('/map/' + name).then((r) => r.json()),
    async (name) =>
      createImageBitmap(await (await fetch('/map/' + name)).blob()),
    (w, h) => new OffscreenCanvas(w, h),
  )
  const { cities, countries, flags } = atlas
  self.postMessage({ cities, countries, flags }, [flags])
  self.onmessage = ({ data }) => {
    const bitmap = renderTile(atlas, data).transferToImageBitmap()
    self.postMessage({ id: data.id, bitmap }, [bitmap])
  }
}
start().catch(() => self.postMessage({ failed: true }))
