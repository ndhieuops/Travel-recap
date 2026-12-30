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
  assert.ok(
    page.workers().some((worker) => worker.url().includes('map.worker')),
  )
  await page.waitForFunction(
    () => document.querySelector('.screen canvas').width > 300,
  )
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: process.env.SCREENSHOTS + '/chinh-sua.png' })
  if (process.env.BENCHMARK_PREVIEW) {
    await page.waitForTimeout(950)
    const stats = await page.evaluate(async () => {
      // Each render wraps all canvas operations in one outer save/restore.
      const ctx = document.querySelector('.screen canvas').getContext('2d')
      const times = []
      let depth = 0
      ctx.save = function () {
        if (depth++ === 0) times.push(performance.now())
        CanvasRenderingContext2D.prototype.save.call(this)
      }
      ctx.restore = function () {
        depth--
        CanvasRenderingContext2D.prototype.restore.call(this)
      }
      const play = document.querySelector('.play')
      play.click()
      const deadline = performance.now() + 45000
      do {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        if (performance.now() > deadline) throw Error('Playback timed out')
      } while (play.getAttribute('aria-label') !== 'Phát')
      delete ctx.save
      delete ctx.restore
      const gaps = times
        .slice(1)
        .map((t, i) => t - times[i])
        .sort((a, b) => a - b)
      return {
        frames: times.length,
        fps:
          Math.round(((1000 * gaps.length) / (times.at(-1) - times[0])) * 10) /
          10,
        p95ms: Math.round(gaps[Math.floor(gaps.length * 0.95)]),
        maxMs: Math.round(gaps.at(-1)),
        over50ms: gaps.filter((ms) => ms > 50).length,
      }
    })
    assert.ok(stats.frames > 1)
    console.log('Preview', stats)
  }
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
  await page.getByText('Kéo để di chuyển bản đồ', { exact: false }).waitFor()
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
  assert.equal(await page.locator('.swatches button').count(), 24)
  await click('#9142f4')
  assert.equal(await page.getByLabel('Màu tùy chỉnh').inputValue(), '#9142f4')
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
  assert.equal(
    await page
      .locator('.leg')
      .first()
      .evaluate((el) => el.style.getPropertyValue('--leg')),
    '#9142f4',
  )
  await click('Phát')
  const seek = page.getByLabel('Tua video')
  await page.waitForFunction(
    () => Number(document.querySelector('.scrub input').value) > 0.5,
  )
  await click('Tạm dừng')
  const paused = await seek.inputValue()
  assert.ok(Number(paused) > 0)
  await page.waitForTimeout(200)
  assert.equal(await seek.inputValue(), paused)
  await click('Về đầu')
  await page.waitForFunction(
    () => Number(document.querySelector('.scrub input').value) === 0,
  )
  await seek.press('End')
  await page.waitForFunction(() => {
    const input = document.querySelector('.scrub input')
    return (
      input.value === input.max &&
      document.querySelector('.played').style.width === '100%'
    )
  })
  await seek.press('Home')
  await page.waitForFunction(
    () => document.querySelector('.played').style.width === '0%',
  )
  await click('Toàn màn hình')
  await page.getByLabel('Tỷ lệ video').selectOption('16:9')
  await page.waitForFunction(() => {
    const c = document.querySelector('.screen canvas')
    return c.width * 9 === c.height * 16
  })
  await click('Thu nhỏ')
  await page.getByLabel('Tỷ lệ video').selectOption('9:16')
  await page.waitForFunction(() => {
    const c = document.querySelector('.screen canvas')
    return c.width * 16 === c.height * 9
  })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  )
  await page.locator('.leg button').first().click()
  await page.locator('.swatches').scrollIntoViewIfNeeded()
  assert.ok(
    await page
      .locator('dialog')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  )
  assert.equal(
    await page
      .locator('.swatches [aria-pressed=true]')
      .getAttribute('aria-label'),
    '#9142f4',
  )
  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: process.env.SCREENSHOTS + '/mau-chang-mobile.png',
    })
  await click('Đóng')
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
