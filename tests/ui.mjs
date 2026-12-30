import { photonFixture } from './photon-fixture.mjs'
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const dir = mkdtempSync(tmpdir() + '/travel-ui-')
const photon = await photonFixture()
const env = {
  ...process.env,
  PHOTON_URL: photon.url,
  PORT: '0',
  SECURE_COOKIE: '0',
  DATA_DIR: dir,
}
const server = spawn(process.execPath, ['server/index.js'], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
})
const [ready] = await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => {
  console.log(e.message)
  errors.push(e.message)
})
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('401'))
    console.log(m.text().slice(0, 220))
})
page.setDefaultTimeout(15000)
const click = (name) => page.getByRole('button', { name, exact: true }).click()
try {
  await page.goto('http://localhost:' + String(ready).trim().split(' ').at(-1))
  await page.locator('input[name=username]').waitFor()
  await page.waitForLoadState('networkidle')
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: process.env.SCREENSHOTS + '/dang-nhap.png' })
  await page.fill('input[name=username]', 'admin')
  await page.fill('input[name=password]', 'admin')
  await click('Đăng nhập')
  const newPassword = randomUUID()
  await page.fill('input[name=next]', newPassword)
  await page.fill('input[name=confirm]', newPassword)
  await click('Lưu mật khẩu')
  await page.waitForSelector('.play:enabled')
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: process.env.SCREENSHOTS + '/chinh-sua.png' })
  await click('Tài khoản')
  await click('Quản lý tài khoản')
  await click('Tạo tài khoản')
  await page.fill('input[name=username]', 'member')
  await page.fill('input[name=password]', randomUUID())
  await click('Tạo tài khoản')
  await page.getByText('member', { exact: true }).waitFor()
  await click('Đóng')
  await click('Bản đồ')
  await click('Ban ngày')
  await click('Nền trắng')
  await click('Hiệu ứng')
  await click('1.5×')
  await click('Hành trình')
  await click('Thêm địa điểm')
  await page.getByPlaceholder('Tên thành phố', { exact: false }).fill('LAX')
  await page.locator('.places button').first().click()
  await click('Thêm địa điểm')
  await click('Ghim trên bản đồ')
  await page.locator('.picker canvas').click()
  await click('Tìm quanh điểm ghim')
  await page.getByText('7 Rue de Rivoli', { exact: false }).waitFor()
  assert.equal(photon.requests[0].pathname, '/reverse')
  await page.getByPlaceholder('Tên địa điểm', { exact: true }).fill('Điểm mới')
  await click('Chọn')
  await click('Thêm địa điểm')
  const term = page.getByLabel('Tên địa điểm cần tìm')
  await term.fill('Tour Eiffel, Paris')
  await page.waitForTimeout(400)
  assert.equal(photon.requests.length, 1)
  await term.press('Enter')
  const landmark = page.locator('.online-results button').first()
  await landmark.waitFor()
  const flag = await landmark.locator('.flag').boundingBox()
  assert.equal(flag.width, 20)
  assert.equal(flag.height, 15)
  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: process.env.SCREENSHOTS + '/tim-dia-danh.png',
    })
  await landmark.click()
  await page.locator('.leg button').first().click()
  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: process.env.SCREENSHOTS + '/phuong-tien.png',
    })
  await click('Xe máy')
  await page.getByLabel('Thời gian chặng', { exact: true }).fill('185')
  await page.getByLabel('Đơn vị thời gian').selectOption('frames')
  assert.equal(await page.locator('#leg-time').inputValue(), '5550')
  await click('Áp dụng')
  await click('Lưu dự án')
  await page.getByText('Đã lưu', { exact: true }).waitFor()
  await page.reload()
  await page.getByText('Điểm mới', { exact: true }).waitFor()
  await page.getByText('Tour Eiffel', { exact: true }).waitFor()
  await page.waitForSelector('.play:enabled')
  assert.match(await page.locator('.leg small').first().innerText(), /03:05$/)
  await click('Phát')
  await page.waitForTimeout(660)
  await click('Tạm dừng')
  assert.ok(Number(await page.locator('.scrub input').inputValue()) > 0)
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  )
  assert.deepEqual(errors, [])
  console.log('UI checks passed')
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(0, 240))
  throw e
} finally {
  photon.close()
  await browser.close()
  server.kill()
  await once(server, 'exit')
  rmSync(dir, { recursive: true, force: true })
}
