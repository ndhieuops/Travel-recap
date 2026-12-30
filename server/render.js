// Isolate Skia and FFmpeg from the HTTP event loop. One process per job.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { serverAtlas } from './atlas.js'
import { renderer } from '../src/render.js'
import { timeline, formats, FPS } from '../src/trip.js'
process.once('message', async ({ trip, file }) => {
  const atlas = await serverAtlas()
  const draw = renderer(atlas),
    [w, h] = formats[trip.aspect],
    canvas = atlas.makeCanvas(w, h)
  const ctx = canvas.getContext('2d'),
    tl = timeline(trip),
    { frames } = tl
  const ff = spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-nostdin',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      w + 'x' + h,
      '-framerate',
      String(FPS),
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-threads',
      '3',
      '-preset',
      'veryfast',
      '-crf',
      '17',
      '-vf',
      'scale=out_color_matrix=bt709,format=yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-movflags',
      '+faststart',
      file,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const result = once(ff, 'close')
  const abort = () => {
    ff.kill('SIGKILL')
    process.exit(1)
  }
  process.once('disconnect', abort)
  process.once('SIGTERM', abort)
  for (let i = 0; i < frames; i++) {
    draw(ctx, trip, i / FPS, tl)
    if (!ff.stdin.write(canvas.data())) await once(ff.stdin, 'drain')
    if (i % FPS === 0 || i + 1 === frames) process.send(i + 1)
  }
  ff.stdin.end()
  const [code] = await result
  process.exit(code === 0 ? 0 : 1)
})
