import { fork } from 'node:child_process'
import { readdirSync, rmSync } from 'node:fs'
import { timeline } from '../src/trip.js'
import { dir, token } from './db.js'

const jobs = new Map()
let worker
for (const f of readdirSync(dir))
  if (/^[0-9a-f]{64}\.mp4$/.test(f)) rmSync(dir + '/' + f)
function run() {
  if (worker) return
  const job = [...jobs.values()].find((j) => j.state === 'queued')
  if (!job) return
  job.state = 'rendering'
  worker = fork(new URL('render.js', import.meta.url), [], {
    env: { ...process.env, RAYON_NUM_THREADS: '2' },
  })
  worker.on('message', (frame) => {
    job.frame = frame
    job.progress = Math.min(99, Math.floor((frame / job.frames) * 100))
  })
  worker.once('close', (code) => {
    if (job.state !== 'cancelled') {
      job.state = code === 0 ? 'done' : 'error'
      job.progress = code === 0 ? 100 : 0
      job.expires = Date.now() + 3600000
    }
    if (job.state !== 'done') rmSync(job.file, { force: true })
    worker = null
    run()
  })
  worker.send({ trip: job.trip, file: job.file })
}
export function enqueue(user, trip) {
  const pending = [...jobs.values()].filter((j) => !j.expires)
  if (pending.length >= 12 || pending.some((j) => j.user === user)) return null
  const id = token()
  jobs.set(id, {
    id,
    user,
    trip,
    state: 'queued',
    frame: 0,
    frames: timeline(trip).frames,
    progress: 0,
    file: dir + '/' + id + '.mp4',
  })
  run()
  return id
}
export function cancelJob(user, id) {
  const job = getJob(user, id)
  if (!job || job.expires) return false
  const running = job.state === 'rendering'
  job.state = 'cancelled'
  job.expires = Date.now() + 3600000
  if (running) worker.kill()
  return true
}
export function activeJob(user) {
  return [...jobs.values()].find((j) => j.user === user && !j.expires)
}
export function getJob(user, id) {
  const job = jobs.get(id)
  return job?.user === user ? job : null
}
setInterval(() => {
  for (const [key, job] of jobs)
    if (job.expires < Date.now()) {
      rmSync(job.file, { force: true })
      jobs.delete(key)
    }
}, 60000).unref()
