import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
  Plane,
  MapPin,
  Search,
  Globe2,
  Plus,
  Minus,
  MapPinned,
  ArrowDown,
  ArrowUp,
  Trash2,
} from 'lucide-react'
import { api, Icon, Flag, Modal } from './ui'
import { region, distance, invert, project, clamp, stop, wrap } from './trip'
import { mapPainter } from './map'
import { mapCache } from './browserAtlas'

function useOnlinePlaces() {
  const [result, setResult] = useState(null)
  const serial = useRef(0)
  function clear() {
    serial.current++
    setResult(null)
  }
  async function search(payload) {
    const id = ++serial.current
    setResult({ loading: true })
    try {
      const items = await api('places/online', 'POST', payload)
      if (id === serial.current) setResult({ items })
    } catch (e) {
      if (id === serial.current) setResult({ error: e.message })
    }
  }
  return { result, search, clear }
}
function OnlineResults({ result, pick, pin }) {
  if (!result) return null
  return (
    <section className="online-results" aria-live="polite">
      <div className="source">
        <strong>{pin ? 'Gần điểm ghim' : 'Kết quả Internet'}</strong>
        <a
          href="https://www.openstreetmap.org/copyright"
          rel="noopener noreferrer"
          target="_blank"
        >
          © OpenStreetMap · Photon
        </a>
      </div>
      {result.loading ? (
        <p>Đang tìm trên bản đồ thế giới…</p>
      ) : result.error ? (
        <p role="alert">{result.error}</p>
      ) : !result.items.length ? (
        <p>
          {pin
            ? 'Không có kết quả trong 5 km quanh ghim.'
            : 'Chưa tìm thấy. Hãy thêm tên thành phố hoặc quốc gia.'}
        </p>
      ) : (
        result.items.map((v) => (
          <button
            className="row"
            key={JSON.stringify([v.name, v.lat, v.lon])}
            onClick={() => pick(v)}
          >
            <MapPin />
            <span>
              {v.name}
              <small>{v.address || region(v.country)}</small>
              {pin && (
                <small>
                  Cách ghim{' '}
                  {Math.round(distance(pin, v) * 1000).toLocaleString('vi-VN')}{' '}
                  m
                </small>
              )}
            </span>
            <Flag code={v.country} />
          </button>
        ))
      )}
    </section>
  )
}
function Picker({ atlas, initial, pick }) {
  const nearby = useOnlinePlaces()
  const ref = useRef(),
    displayed = useRef(),
    drag = useRef()
  const [pin, set] = useState(null),
    [name, rename] = useState('')
  const [cam, move] = useState({
    x: initial?.lon ?? 106,
    y: -(initial?.lat ?? 16),
    sx: initial ? 28 : 5,
    sy: initial ? 28 : 5,
  })
  const paint = useMemo(() => mapPainter(atlas), [atlas])
  const [revision, refresh] = useState(0)
  const [failed, fail] = useState(false)
  const cache = useMemo(
    () =>
      mapCache(
        atlas,
        () => refresh((n) => n + 1),
        () => fail(true),
      ),
    [atlas],
  )
  useEffect(() => () => cache.dispose(), [cache])
  const w = 1120,
    h = 640
  function zoom(factor, x = w / 2, y = h / 2) {
    const scale = clamp(cam.sx * factor, w / 360, 1500)
    const k = 1 / cam.sx - 1 / scale
    move({
      x: wrap(cam.x + (x - w / 2) * k),
      y: clamp(cam.y + (y - h / 2) * k, -90, 90),
      sx: scale,
      sy: scale,
    })
  }
  function xy(e) {
    const rect = ref.current.getBoundingClientRect()
    return [
      ((e.clientX - rect.left) * w) / rect.width,
      ((e.clientY - rect.top) * h) / rect.height,
    ]
  }
  useEffect(() => {
    const c = ref.current.getContext('2d')
    const tile = cache.tile(cam, 'day', w, h, 1.5)
    if (!tile) return
    paint(c, cam, 'day', 1.5, [], tile)
    displayed.current = cam
    if (pin) {
      const p = project(
        cam,
        { x: cam.x + wrap(pin.lon - cam.x), y: -pin.lat },
        w,
        h,
      )
      c.beginPath()
      c.arc(p.x, p.y, 13, 0, Math.PI * 2)
      c.fillStyle = '#215bea'
      c.fill()
      c.lineWidth = 5
      c.strokeStyle = '#fff'
      c.stroke()
    }
  }, [cam, pin, paint, cache, revision])
  return (
    <div className="stack">
      <p>
        {failed
          ? 'Không tải được bản đồ. Hãy tải lại trang.'
          : revision
            ? 'Kéo để di chuyển bản đồ, chạm để ghim vị trí.'
            : 'Đang tải bản đồ…'}
      </p>
      <div className="picker">
        <canvas
          ref={ref}
          width={w}
          height={h}
          onWheel={(e) => zoom(e.deltaY < 0 ? 1.5 : 1 / 1.5, ...xy(e))}
          onPointerDown={(e) => {
            ref.current.setPointerCapture(e.pointerId)
            drag.current = { p: xy(e), cam }
          }}
          onPointerMove={(e) => {
            if (!drag.current) return
            const { p, cam } = drag.current,
              [x, y] = xy(e)
            if (Math.hypot(x - p[0], y - p[1]) < 7) return
            drag.current.moved = true
            move({
              ...cam,
              x: wrap(cam.x - (x - p[0]) / cam.sx),
              y: clamp(cam.y - (y - p[1]) / cam.sy, -90, 90),
            })
          }}
          onPointerCancel={() => (drag.current = null)}
          onPointerUp={(e) => {
            if (drag.current && !drag.current.moved && displayed.current) {
              nearby.clear()
              set(invert(displayed.current, ...xy(e), w, h))
            }
            drag.current = null
          }}
        />
        <div>
          <Icon label="Phóng to" onClick={() => zoom(2)}>
            <Plus />
          </Icon>
          <Icon label="Thu nhỏ" onClick={() => zoom(0.5)}>
            <Minus />
          </Icon>
        </div>
      </div>
      {pin && (
        <>
          <small>
            {pin.lat.toFixed(5)}, {pin.lon.toFixed(5)}
          </small>
          <form
            className="flex"
            onSubmit={(e) => {
              e.preventDefault()
              pick({ ...pin, name: name.trim(), country: '' })
            }}
          >
            <input
              className="input"
              placeholder="Tên địa điểm"
              maxLength={60}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <button className="primary" disabled={!name.trim()}>
              Chọn
            </button>
          </form>
          <button
            className="secondary"
            onClick={() => nearby.search(pin)}
            disabled={nearby.result?.loading}
          >
            <Globe2 />
            Tìm quanh điểm ghim
          </button>
          {nearby.result && (
            <div className="places">
              <OnlineResults result={nearby.result} pick={pick} pin={pin} />
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function Places({ atlas, trip, index, close, apply }) {
  const online = useOnlinePlaces()
  const [q, query] = useState(''),
    [items, list] = useState([]),
    [mode, setMode] = useState('search'),
    [msg, say] = useState('')
  const points = trip.stops,
    p = points[index]
  const [name, rename] = useState(p?.name ?? '')
  useEffect(() => {
    if (!q.trim()) {
      list([])
      say('')
      return
    }
    list([])
    say('Đang tìm…')
    let active = true
    const id = setTimeout(async () => {
      try {
        const r = await api('places?q=' + encodeURIComponent(q))
        if (active) {
          list(r)
          say(
            r.length
              ? ''
              : 'Chưa có trong dữ liệu có sẵn. Nhấn Enter để tìm trên Internet.',
          )
        }
      } catch (e) {
        if (active) say(e.message)
      }
    }, 200)
    return () => {
      active = false
      clearTimeout(id)
    }
  }, [q])
  function update(stops) {
    apply({ stops })
    close()
  }
  function pick({ name, country, lat, lon }) {
    const next = points.slice()
    next[index] = p
      ? { ...p, name, country, lat, lon }
      : stop(name, country, lon, lat, index)
    update(next)
  }
  function shift(n) {
    const next = points.slice()
    next.splice(index, 1)
    if (n) next.splice(index + n, 0, p)
    update(next)
  }
  return (
    <Modal title={p ? 'Sửa địa điểm' : 'Thêm địa điểm'} onClose={close} wide>
      <div className="stack">
        {p && (
          <>
            <div className="flex">
              <input
                className="input"
                aria-label="Tên hiển thị"
                maxLength={100}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
              <button
                className="secondary"
                disabled={!name.trim()}
                onClick={() => pick({ ...p, name: name.trim() })}
              >
                Đổi tên
              </button>
            </div>
            <div className="flex">
              <Icon
                label="Chuyển lên"
                disabled={index === 0}
                onClick={() => shift(-1)}
              >
                <ArrowUp />
              </Icon>
              <Icon
                label="Chuyển xuống"
                disabled={index === points.length - 1}
                onClick={() => shift(1)}
              >
                <ArrowDown />
              </Icon>
              <button className="danger" onClick={() => shift(0)}>
                <Trash2 />
                Xóa điểm
              </button>
            </div>
          </>
        )}
        <div className="toggle">
          <button
            className={mode === 'search' ? 'on' : ''}
            onClick={() => setMode('search')}
          >
            <Search />
            Tìm kiếm
          </button>
          <button
            className={mode === 'map' ? 'on' : ''}
            disabled={!atlas}
            onClick={() => setMode('map')}
          >
            <MapPinned />
            Ghim trên bản đồ
          </button>
        </div>
        {mode === 'map' ? (
          <Picker atlas={atlas} initial={p || points.at(-1)} pick={pick} />
        ) : (
          <>
            <form
              className="place-query"
              onSubmit={(e) => {
                e.preventDefault()
                if (q.trim().length >= 2 && !online.result?.loading)
                  online.search({ q: q.trim() })
              }}
            >
              <label className="input">
                <Search />
                <input
                  aria-label="Tên địa điểm cần tìm"
                  placeholder="Tên thành phố, sân bay, địa danh…"
                  autoFocus
                  maxLength={100}
                  value={q}
                  onChange={(e) => {
                    online.clear()
                    query(e.target.value)
                  }}
                />
              </label>
              <button
                className="primary"
                disabled={q.trim().length < 2 || online.result?.loading}
              >
                <Globe2 />
                Tìm trên Internet
              </button>
            </form>
            {!online.result && (
              <small className="place-tip">
                {msg ||
                  'Gợi ý có sẵn khi gõ. Nhấn Enter để tìm thêm địa danh, địa chỉ hoặc điểm tham quan qua OpenStreetMap.'}
              </small>
            )}
            <div className="places" key={online.result ? 'online' : 'local'}>
              <OnlineResults result={online.result} pick={pick} />
              {items.length > 0 && (
                <div className="source">
                  <strong>Dữ liệu có sẵn</strong>
                </div>
              )}
              {items.map((v, i) => (
                <button key={i} className="row" onClick={() => pick(v)}>
                  {v.code ? <Plane /> : <MapPin />}
                  <span>
                    {v.name} {v.code && ' · ' + v.code}
                    <small>{region(v.country)}</small>
                  </span>
                  <Flag code={v.country} />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
