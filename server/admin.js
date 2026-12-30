import { db, hash, username } from './db.js'
import { randomBytes } from 'node:crypto'
const name = username.parse(process.argv[2] || 'admin')
const reset = process.argv.includes('--reset')
const pass = randomBytes(18).toString('base64url')
const encoded = await hash(pass)
db.exec('BEGIN IMMEDIATE')
const row = db.prepare('SELECT id,admin FROM users WHERE username=?').get(name)
if (row && (!row.admin || !reset)) {
  db.exec('ROLLBACK')
  console.error(
    'Tài khoản đã tồn tại. Dùng --reset để cấp lại mật khẩu cho quản trị viên.',
  )
  process.exit(1)
}
if (row) {
  db.prepare(
    'UPDATE users SET password=?, disabled=0, mustChange=0 WHERE id=?',
  ).run(encoded, row.id)
  db.prepare('DELETE FROM sessions WHERE user=?').run(row.id)
} else
  db.prepare('INSERT INTO users(username,password,admin) VALUES (?,?,1)').run(
    name,
    encoded,
  )
db.exec('COMMIT')
console.log(
  'Voyage • Quản trị viên:',
  name,
  '\nMật khẩu:',
  pass + '\nĐổi mật khẩu trong menu tài khoản sau khi đăng nhập.',
)
