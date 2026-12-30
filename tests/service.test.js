import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { example } from '../src/trip.js'
test('Login, role checks, search, private projects, stale edit and revocation', async (t) => {
  const dir = mkdtempSync(tmpdir() + '/recap-')
  const env = { ...process.env, PORT: '0', SECURE_COOKIE: '0', DATA_DIR: dir }
  const admin = execFileSync(process.execPath, ['server/admin.js'], {
    env,
    encoding: 'utf8',
  }).match(/Mật khẩu: (\S+)/)[1]
  const child = spawn(process.execPath, ['server/index.js'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill()
      await once(child, 'exit')
    }
    rmSync(dir, { recursive: true, force: true })
  })
  const [ready] = await once(child.stdout, 'data')
  const base =
    'http://127.0.0.1:' + String(ready).trim().split(' ').at(-1) + '/api/'
  function client() {
    let cookie
    return async (path, method = 'GET', body, status = 200) => {
      const r = await fetch(base + path, {
        method,
        headers: {
          cookie: cookie || '',
          'X-Voyage': '1',
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      })
      if (r.headers.has('set-cookie'))
        cookie = r.headers.get('set-cookie').split(';')[0]
      assert.equal(r.status, status, path + ' returned ' + r.status)
      return r.json()
    }
  }
  const a = client(),
    b = client()
  await a('projects', 'GET', undefined, 401)
  assert.equal((await fetch(base + 'login', { method: 'POST' })).status, 403)
  await a('login', 'POST', { username: 'admin', password: admin })
  const credentials = { username: 'member', password: randomUUID() }
  await a('users', 'POST', credentials)
  await b('login', 'POST', credentials)
  await b('users', 'GET', undefined, 403)
  assert.equal((await b('places?q=HAN'))[0].code, 'HAN')
  assert.equal((await b('places?q=Da%20Nang'))[0].name, 'Đà Nẵng')
  const { id } = await b('projects', 'POST', example)
  assert.equal((await a('projects')).length, 0)
  await a('projects/' + id, 'PUT', { doc: example, revision: 1 }, 409)
  await a('projects/' + id, 'DELETE', undefined, 404)
  await b('projects/' + id, 'PUT', {
    doc: { ...example, title: 'Edited' },
    revision: 1,
  })
  await b('projects/' + id, 'PUT', { doc: example, revision: 1 }, 409)
  assert.equal((await b('projects'))[0].doc.title, 'Edited')
  await b(
    'projects',
    'POST',
    { ...example, stops: [{ ...example.stops[0], lat: -91 }] },
    400,
  )
  await b('exports', 'POST', { ...example, stops: [] }, 400)
  const long = {
    ...example,
    stops: example.stops.slice(0, 2).map((p) => ({ ...p, duration: 7200 })),
  }
  await b('projects', 'POST', long)
  const running = await b('exports', 'POST', long, 202)
  const queued = await a('exports', 'POST', long, 202)
  assert.equal((await b('exports')).frames, 216150)
  await a('exports/' + running.id, 'DELETE', undefined, 404)
  await a('exports/' + queued.id, 'DELETE')
  await b('exports/' + running.id, 'DELETE')
  assert.equal(await b('exports'), null)
  assert.equal((await b('exports/' + running.id)).state, 'cancelled')
  await b(
    'exports',
    'POST',
    { ...long, stops: long.stops.map((p) => ({ ...p, duration: 0 })) },
    400,
  )
  await a('users/' + (await b('me')).id, 'PATCH', { disabled: true })
  await b('projects', 'GET', undefined, 401)
  await b('login', 'POST', credentials, 401)
})
