import fs from 'node:fs/promises'
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import { loadAtlas } from '../src/map.js'
import { existsSync } from 'node:fs'
export const root = existsSync('dist/map') ? 'dist' : 'public'
export async function serverAtlas() {
  if (
    !GlobalFonts.registerFromPath(
      root + '/fonts/BeVietnamPro-SemiBold.ttf',
      'VoyageMap',
    )
  )
    throw Error('Font unavailable')
  return loadAtlas(
    async (name) => JSON.parse(await fs.readFile(root + '/map/' + name)),
    (name) => loadImage(root + '/map/' + name),
    createCanvas,
  )
}
