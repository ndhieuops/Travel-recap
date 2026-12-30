import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
  Plane,
  MapPin,
  Search,
  Plus,
  Minus,
  MapPinned,
  ArrowDown,
  ArrowUp,
  Trash2,
} from 'lucide-react'
import { api, Icon, Flag, Modal } from './ui'
import { region, invert, project, clamp, stop, wrap } from './trip'
import { mapPainter } from './map'

function Picker({ atlas, initial, pick }) {
  const ref = useRef(),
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
    paint(c, cam, 'day', 1.5)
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
  }, [cam, pin, paint])
  return (
    <div className="stack">
      <p>Kéo để di chuyển bản đồ, chạm để ghim vị trí.</p>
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
            if (drag.current && !drag.current.moved)
              set(invert(cam, ...xy(e), w, h))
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
        </>
      )}
    </div>
  )
}
export function Places({ atlas, trip, index, close, apply }) {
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
          say(r.length ? '' : 'Không tìm thấy địa điểm.')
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
            <label className="input">
              <Search />
              <input
                placeholder="Tên thành phố hoặc mã sân bay (HAN, LAX…)"
                autoFocus
                maxLength={100}
                value={q}
                onChange={(e) => query(e.target.value)}
              />
            </label>
            {msg && <p>{msg}</p>}
            <div className="places">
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
