// Optional end-to-end test: encode, download and decode a real >3 minute flight.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { example, stop } from '../src/trip.js'

const dir = mkdtempSync(tmpdir() + '/travel-export-')
const env = { ...process.env, PORT: '0', SECURE_COOKIE: '0', DATA_DIR: dir }
const password = execFileSync(process.execPath, ['server/admin.js'], {
  env,
  encoding: 'utf8',
}).match(/Mật khẩu: (\S+)/)[1]
const server = spawn(process.execPath, ['server/index.js'], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
})
try {
  const [ready] = await once(server.stdout, 'data')
  const base =
    'http://127.0.0.1:' + String(ready).trim().split(' ').at(-1) + '/api/'
  const headers = { 'Content-Type': 'application/json', 'X-Voyage': '1' }
  const api = async (path, body) => {
    const res = await fetch(base + path, {
      headers,
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
    })
    assert.ok(res.ok, path + ' returned ' + res.status)
    return res
  }
  const login = await api('login', { username: 'admin', password })
  headers.cookie = login.headers.get('set-cookie').split(';')[0]
  const trip = {
    ...example,
    title: 'Hà Nội – Tokyo',
    follow: false,
    stops: [
      example.stops[0],
      { ...stop('Tokyo', 'JP', 139.6917, 35.6895), duration: 185 },
    ],
  }
  const { id } = await (await api('exports', trip)).json()
  let last = -1
  for (;;) {
    const state = await (await api('exports/' + id)).json()
    assert.equal(state.frames, 5700)
    if (state.progress !== last)
      console.log(state.progress + '%', state.frame, '/', state.frames)
    last = state.progress
    if (state.state === 'done') break
    assert.ok(['queued', 'rendering'].includes(state.state))
    await sleep(2000)
  }
  const file = process.argv[2] || dir + '/flight.mp4'
  const download = await api('exports/' + id + '?download=1')
  writeFileSync(file, Buffer.from(await download.arrayBuffer()), { flag: 'wx' })
  const [s] = JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-count_frames',
      '-show_streams',
      '-of',
      'json',
      file,
    ]),
  ).streams
  assert.equal(+s.nb_read_frames, 5700)
  assert.equal(+s.duration, 190)
  assert.equal(s.r_frame_rate, '30/1')
  assert.equal(s.width, 1080)
  assert.equal(s.height, 1080)
  console.log('Verified 5700 frames at 1080x1080, 30 fps, 190 s')
} finally {
  server.kill()
  if (server.exitCode === null) await once(server, 'exit')
  rmSync(dir, { recursive: true, force: true })
}
