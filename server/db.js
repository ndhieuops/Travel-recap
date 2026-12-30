import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import {
  labels,
  themes,
  formats,
  vehicles,
  timeline,
  FPS,
} from '../src/trip.js'

export const dir = process.env.DATA_DIR || 'storage'
mkdirSync(dir, { recursive: true, mode: 0o700 })
export const db = new DatabaseSync(dir + '/voyage.sqlite')
db.exec(`
 PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,username TEXT UNIQUE COLLATE NOCASE,password TEXT NOT NULL,admin INTEGER DEFAULT 0,disabled INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER REFERENCES users(id) ON DELETE CASCADE,doc TEXT NOT NULL,updated INTEGER NOT NULL,revision INTEGER DEFAULT 1);
 CREATE INDEX IF NOT EXISTS by_owner ON projects(owner,updated);
`)
if (
  !db
    .prepare('PRAGMA table_info(users)')
    .all()
    .some((c) => c.name === 'mustChange')
) {
  db.exec('ALTER TABLE users ADD COLUMN mustChange INTEGER NOT NULL DEFAULT 0')
}
export async function initializeAdmin() {
  if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) return
  const encoded = await hash('admin')
  db.prepare(
    `INSERT INTO users(username,password,admin,mustChange)
    SELECT 'admin',?,1,1 WHERE NOT EXISTS (SELECT 1 FROM users)`,
  ).run(encoded)
}
export const token = () => randomBytes(32).toString('hex')
export const digest = (s) => createHash('sha256').update(s).digest('hex')
const derive = promisify(scrypt)
export async function hash(s, salt = token()) {
  const buf = await derive(s, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  })
  return salt + ':' + buf.toString('hex')
}
export async function matches(raw, stored) {
  const computed = await hash(raw, stored?.split(':')[0])
  return !!stored && timingSafeEqual(Buffer.from(computed), Buffer.from(stored))
}
export const password = z.string().min(10).max(128)
export const username = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_.-]{3,40}$/)
export const credentials = z.object({ username, password })
const choice = (o) => z.enum(Object.keys(o))
export const project = z
  .object({
    title: z.string().trim().min(1).max(96),
    aspect: choice(formats),
    theme: choice(themes),
    label: choice(labels),
    globe: z.boolean(),
    stats: z.boolean(),
    flags: z.boolean(),
    follow: z.boolean(),
    speed: z.number().min(0.5).max(3),
    stops: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(100),
          country: z.string().regex(/^([A-Z]{2})?$/),
          lon: z.number().min(-180).max(180),
          lat: z.number().min(-90).max(90),
          color: z.string().regex(/^#[\da-fA-F]{6}$/),
          mode: choice(vehicles),
          duration: z
            .number()
            .positive()
            .refine((n) => Number.isSafeInteger(Math.round(n * FPS))),
        }),
      )
      .max(50),
  })
  .refine((trip) => Number.isSafeInteger(timeline(trip).frames))
