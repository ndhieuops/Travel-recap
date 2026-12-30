import express from 'express'
import { onlinePlaces } from './places.js'
import helmet from 'helmet'
import compression from 'compression'
import { rateLimit } from 'express-rate-limit'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { z } from 'zod'
import {
  db,
  initializeAdmin,
  project,
  credentials,
  password,
  hash,
  matches,
  token,
  digest,
} from './db.js'
import { enqueue, getJob, cancelJob, activeJob } from './jobs.js'

const dev = process.argv.includes('--dev'),
  secure = process.env.SECURE_COOKIE === '1'
await initializeAdmin()
const app = express()
app.disable('x-powered-by')
if (secure) app.set('trust proxy', 1)
app.use(
  helmet({
    contentSecurityPolicy: dev
      ? false
      : { directives: { 'upgrade-insecure-requests': secure ? [] : null } },
  }),
)
app.use(compression())
app.get('/healthz', (req, res) =>
  res.json({ ok: !!db.prepare('SELECT 1').get() }),
)
const api = express.Router()
app.use('/api', api)
const fail = (res, code, error) => res.status(code).json({ error })
api.use(
  (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD'].includes(req.method) && req.get('X-Voyage') !== '1')
      return fail(res, 403, 'Yêu cầu không hợp lệ.')
    req.token = digest(
      req.get('cookie')?.match(/(?:^|; *)voyage=([a-f0-9]{64})(?:;|$)/)?.[1] ||
        '',
    )
    next()
  },
  express.json({ limit: '64kb' }),
)
const cookie = { httpOnly: true, secure, sameSite: 'lax', path: '/' }
const protect = rateLimit({
  windowMs: 60000,
  limit: 12,
  handler: (_, res) => fail(res, 429, 'Thử lại sau một phút.'),
})
api.post('/login', protect, async (req, res) => {
  const { username, password, remember } = credentials
    .extend({ password: z.string().max(128), remember: z.boolean().optional() })
    .parse(req.body)
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(username)
  if (
    !(await matches(password, user?.password)) ||
    !db
      .prepare('SELECT id FROM users WHERE id=? AND disabled=0 AND password=?')
      .get(user.id, user.password)
  )
    return fail(res, 401, 'Tên đăng nhập hoặc mật khẩu chưa đúng.')
  const value = token(),
    ttl = (remember ? 30 * 24 : 12) * 3600000
  db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(
    Date.now(),
    req.token,
  )
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(
    digest(value),
    user.id,
    Date.now() + ttl,
  )
  res
    .cookie('voyage', value, remember ? { ...cookie, maxAge: ttl } : cookie)
    .json({
      username: user.username,
      admin: user.admin,
      mustChange: user.mustChange,
    })
})
api.use((req, res, next) => {
  req.user = db
    .prepare(
      'SELECT id,username,admin,mustChange FROM users JOIN sessions ON user=id WHERE disabled=0 AND token=? AND expires>?',
    )
    .get(req.token, Date.now())
  if (!req.user) return fail(res, 401, 'Vui lòng đăng nhập lại.')
  next()
})
api.get('/me', (req, res) => res.json(req.user))
api.post('/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(req.token)
  res.clearCookie('voyage', cookie).json({})
})
api.post('/password', protect, async (req, res) => {
  const { old, next } = z
    .object({ old: z.string().max(128).optional(), next: password })
    .parse(req.body)
  const row = db
    .prepare('SELECT password FROM users WHERE id=?')
    .get(req.user.id)
  if (!req.user.mustChange && (!old || !(await matches(old, row.password))))
    return fail(res, 400, 'Mật khẩu hiện tại chưa đúng.')
  const changed = db
    .prepare(
      'UPDATE users SET password=?,mustChange=0 WHERE id=? AND password=?',
    )
    .run(await hash(next), req.user.id, row.password)
  if (!changed.changes) return fail(res, 409, 'Mật khẩu vừa thay đổi.')
  db.prepare('DELETE FROM sessions WHERE user=? AND token!=?').run(
    req.user.id,
    req.token,
  )
  res.json({})
})
api.use((req, res, next) =>
  req.user.mustChange
    ? fail(res, 403, 'Hãy đổi mật khẩu mặc định trước khi tiếp tục.')
    : next(),
)
api.use('/users', (req, res, next) =>
  req.user.admin ? next() : fail(res, 403, 'Cần quyền quản trị.'),
)
api.get('/users', (req, res) =>
  res.json(
    db
      .prepare('SELECT id,username,admin,disabled FROM users ORDER BY id DESC')
      .all(),
  ),
)
api.post('/users', protect, async (req, res) => {
  const user = credentials.parse(req.body)
  const result = db
    .prepare('INSERT OR IGNORE INTO users(username,password) VALUES (?,?)')
    .run(user.username, await hash(user.password))
  if (!result.changes) return fail(res, 409, 'Tên đăng nhập đã tồn tại.')
  res.json({})
})
api.patch('/users/:id', protect, async (req, res) => {
  const data = z
    .union([z.object({ disabled: z.boolean() }), z.object({ password })])
    .parse(req.body)
  const id = Number(req.params.id)
  const result = data.password
    ? db
        .prepare('UPDATE users SET password=? WHERE id=? AND admin=0')
        .run(await hash(data.password), id)
    : db
        .prepare('UPDATE users SET disabled=? WHERE id=? AND admin=0')
        .run(Number(data.disabled), id)
  if (!result.changes) return fail(res, 404, 'Không thể cập nhật.')
  db.prepare('DELETE FROM sessions WHERE user=?').run(id)
  res.json({})
})
const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .replace(/[^\p{L}\d]/gu, '')
const places = JSON.parse(
  gunzipSync(fs.readFileSync('data/places.json.gz')),
).map(([name, country, lon, lat, code, city]) => ({
  name,
  country,
  lon,
  lat,
  code,
  key: norm(name),
  city: norm(city || ''),
}))
api.post(
  '/places/online',
  rateLimit({
    windowMs: 60000,
    limit: 12,
    keyGenerator: (req) => 'user:' + req.user.id,
    handler: (_, res) =>
      fail(res, 429, 'Bạn tìm quá nhanh. Vui lòng đợi một phút.'),
  }),
  onlinePlaces,
)
api.get('/places', rateLimit({ windowMs: 60000, limit: 180 }), (req, res) => {
  const q = norm(z.string().max(100).parse(req.query.q)),
    out = [[], [], [], []]
  if (q)
    for (const p of places) {
      const rank =
        p.code?.toLowerCase() === q
          ? 0
          : p.key === q
            ? 1
            : p.key.startsWith(q) || p.city === q
              ? 2
              : p.key.includes(q) || p.city.startsWith(q)
                ? 3
                : -1
      if (rank !== -1 && out[rank].length < 20)
        out[rank].push({
          name: p.name,
          country: p.country,
          lon: p.lon,
          lat: p.lat,
          code: p.code,
        })
    }
  res.json(out.flat().slice(0, 20))
})
api.get('/projects', (req, res) =>
  res.json(
    db
      .prepare(
        'SELECT id,doc,updated,revision FROM projects WHERE owner=? ORDER BY updated DESC',
      )
      .all(req.user.id)
      .map((p) => ({ ...p, doc: JSON.parse(p.doc) })),
  ),
)
api.post('/projects', (req, res) => {
  const doc = project.parse(req.body),
    updated = Date.now()
  const result = db
    .prepare(
      'INSERT INTO projects(owner,doc,updated) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM projects WHERE owner=?)<100',
    )
    .run(req.user.id, JSON.stringify(doc), updated, req.user.id)
  if (!result.changes) return fail(res, 409, 'Bạn đã có 100 dự án.')
  res.json({ id: result.lastInsertRowid, revision: 1, updated })
})
api.put('/projects/:id', (req, res) => {
  const { doc, revision } = z
    .object({ doc: project, revision: z.number().int() })
    .parse(req.body)
  const updated = Date.now()
  const result = db
    .prepare(
      'UPDATE projects SET doc=?,updated=?,revision=revision+1 WHERE owner=? AND id=? AND revision=?',
    )
    .run(JSON.stringify(doc), updated, req.user.id, req.params.id, revision)
  if (!result.changes)
    return fail(
      res,
      409,
      'Dự án đã thay đổi ở cửa sổ khác. Lưu bản sao để giữ chỉnh sửa.',
    )
  res.json({ revision: revision + 1, updated })
})
api.delete('/projects/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM projects WHERE owner=? AND id=?')
    .run(req.user.id, req.params.id)
  if (!result.changes) return fail(res, 404, 'Không tìm thấy dự án.')
  res.json({})
})
api.post(
  '/exports',
  rateLimit({
    windowMs: 3600000,
    limit: 30,
    keyGenerator: (req) => 'user:' + req.user.id,
    handler: (_, res) => fail(res, 429, 'Giới hạn 30 video mỗi giờ.'),
  }),
  (req, res) => {
    const trip = project.parse(req.body)
    if (trip.stops.length < 2)
      return fail(res, 400, 'Cần ít nhất hai địa điểm.')
    const id = enqueue(req.user.id, trip)
    if (!id) return fail(res, 429, 'Đã có video đang xử lý hoặc hàng đợi đầy.')
    res.status(202).json({ id })
  },
)
const jobStatus = ({ id, state, progress, frame, frames, trip }) => ({
  id,
  state,
  progress,
  frame,
  frames,
  title: trip.title,
})
api.get('/exports', (req, res) => {
  const job = activeJob(req.user.id)
  res.json(job ? jobStatus(job) : null)
})
api.delete('/exports/:id', (req, res) => {
  if (!cancelJob(req.user.id, req.params.id))
    return fail(res, 404, 'Không có video đang xử lý.')
  res.json({})
})
api.get('/exports/:id', (req, res) => {
  const job = getJob(req.user.id, req.params.id)
  if (!job) return fail(res, 404, 'Video không tồn tại hoặc đã hết hạn.')
  if (req.query.download && job.state === 'done')
    return res.download(
      job.file,
      'hanh-trinh-' + job.trip.aspect.replace(':', 'x') + '.mp4',
    )
  res.json(jobStatus(job))
})
api.use((_, res) => fail(res, 404, 'Không tìm thấy.'))
api.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  if (err instanceof z.ZodError || err.status === 400)
    return fail(res, 400, 'Dữ liệu chưa hợp lệ. Kiểm tra lại các trường.')
  console.error(err.message)
  fail(res, 500, 'Máy chủ gặp lỗi.')
})
if (dev) {
  const { createServer } = await import('vite')
  app.use(
    (await createServer({ server: { middlewareMode: true } })).middlewares,
  )
} else app.use(express.static('dist', { dotfiles: 'deny' }))
const server = app.listen(Number(process.env.PORT || 8080), '0.0.0.0', () =>
  console.log('Listening on ' + server.address().port),
)
