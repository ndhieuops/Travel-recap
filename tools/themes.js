import { serverAtlas } from '../server/atlas.js'
import { paintMap } from '../src/map.js'
import { themes } from '../src/trip.js'
import fs from 'node:fs'
const atlas = await serverAtlas()
for (const key in themes) {
  const canvas = atlas.makeCanvas(360, 180)
  paintMap(
    canvas.getContext('2d'),
    atlas,
    { x: 108, y: -18, sx: 22, sy: 22 },
    key,
    1.5,
  )
  fs.writeFileSync(
    'public/map/' + key + '.jpg',
    canvas.toBuffer('image/jpeg', 88),
  )
}
