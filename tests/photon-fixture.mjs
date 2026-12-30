import { createServer } from 'node:http'
import { once } from 'node:events'

// Stand-in for Photon's GeoJSON API. Never send test queries to a public host.
export async function photonFixture() {
  const requests = []
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    requests.push(url)
    const q = url.searchParams.get('q')
    const reverse = url.pathname === '/reverse'
    if (q === 'offline') {
      res.writeHead(503).end()
      return
    }
    const point = reverse
      ? [
          Number(url.searchParams.get('lon')),
          Number(url.searchParams.get('lat')),
        ]
      : [2.2945, 48.8584]
    const place = {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: point },
      properties: reverse
        ? { street: 'Rue de Rivoli', housenumber: '7', countrycode: 'fr' }
        : {
            name: 'Tour Eiffel',
            countrycode: 'fr',
            city: 'Paris',
            country: 'France',
          },
    }
    res.setHeader('Content-Type', 'application/json')
    res.end(
      JSON.stringify({
        features:
          q === 'empty'
            ? []
            : [
                place,
                place,
                { ...place, geometry: { type: 'Point', coordinates: [0, 91] } },
              ],
      }),
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    requests,
    close: () => server.close(),
  }
}
