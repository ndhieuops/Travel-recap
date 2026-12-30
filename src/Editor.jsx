import React, { useEffect, useState, useRef, useMemo } from 'react'
import {
  Undo2,
  Redo2,
  Check,
  Save,
  Download,
  Plus,
  Pencil,
  FolderOpen,
  SlidersHorizontal,
  Map,
  Route,
  ChevronDown,
  GripVertical,
  Ellipsis,
  Plane,
  Send,
  Car,
  Ship,
  TrainFront,
  TrainHighSpeed,
  Bus,
  Motorbike,
  Bike,
  Truck,
  Sailboat,
  Footprints,
  Helicopter,
  Trash2,
  Copy,
  Film,
  Globe2,
  CloudCheck,
} from 'lucide-react'
import { readMap } from './browserAtlas'
import {
  example,
  defaults,
  timeline,
  FPS,
  formatTime,
  legFrames,
  vehicles,
  labels,
  themes,
  palette,
  km,
  region,
  formats,
} from './trip'
import { Account, api, Icon, Flag, Modal } from './ui'
import { vehicle } from './render'
import { Preview } from './Preview'
import { Places } from './Places'
import './editor.css'

const icons = {
  plane: Plane,
  paper: Send,
  car: Car,
  boat: Ship,
  train: TrainFront,
  bullet: TrainHighSpeed,
  bus: Bus,
  motor: Motorbike,
  bike: Bike,
  truck: Truck,
  sail: Sailboat,
  walk: Footprints,
  helicopter: Helicopter,
}
const blank = { ...defaults, title: 'Hành trình mới' }
function VehicleIcon({ mode }) {
  const ref = useRef()
  useEffect(() => {
    const c = ref.current.getContext('2d')
    c.setTransform(1.6, 0, 0, 1.6, 80, 60)
    vehicle(c, mode, -0.5)
  }, [mode])
  return <canvas width={160} height={120} ref={ref} />
}
const units = { seconds: FPS, minutes: 60 * FPS, hours: 3600 * FPS, frames: 1 }
function Leg({ p, from, speed, close, save }) {
  const [state, set] = useState(p)
  const [unit, select] = useState('seconds')
  const [amount, change] = useState(
    String(+(legFrames(p.duration, speed) / FPS).toFixed(6)),
  )
  const [all, setAll] = useState(false)
  const frames = Math.round(Number(amount) * units[unit])
  const valid =
    Number.isSafeInteger(frames) &&
    frames > 0 &&
    (unit !== 'frames' || Number.isInteger(Number(amount)))
  const duration =
    frames === legFrames(p.duration, speed)
      ? p.duration
      : (frames / FPS) * speed
  function changeUnit(next) {
    if (valid) change(String(+(frames / units[next]).toFixed(8)))
    select(next)
  }
  return (
    <Modal onClose={close} wide title="Tùy chỉnh chặng">
      <div className="stack">
        <p>
          {from.name} → {p.name}
        </p>
        <b>Phương tiện</b>
        <div className="modes transport">
          {Object.entries(vehicles).map(([id, name]) => {
            return (
              <button
                key={id}
                className={state.mode === id ? 'chosen' : ''}
                onClick={() => set({ ...state, mode: id })}
              >
                <VehicleIcon mode={id} />
                {name}
              </button>
            )
          })}
        </div>
        <div className="route-color">
          <b>Màu đường đi</b>
          <label title="Chọn màu tùy chỉnh">
            <input
              aria-label="Màu tùy chỉnh"
              type="color"
              value={state.color}
              onChange={(e) => set({ ...state, color: e.target.value })}
            />
            {state.color.toUpperCase()} <ChevronDown />
          </label>
        </div>
        <div className="swatches">
          {palette.map((color) => (
            <button
              aria-label={color}
              aria-pressed={state.color.toLowerCase() === color}
              title={color.toUpperCase()}
              key={color}
              style={{ background: color }}
              onClick={() => set({ ...state, color })}
            >
              {state.color.toLowerCase() === color && <Check />}
            </button>
          ))}
        </div>
        <div className="timing">
          <label htmlFor="leg-time">Thời gian chặng ở tốc độ {speed}×</label>
          <div className="input">
            <input
              id="leg-time"
              aria-label="Thời gian chặng"
              type="number"
              step={unit === 'frames' ? 1 : 'any'}
              min="0"
              value={amount}
              onChange={(e) => change(e.target.value)}
            />
            <select
              aria-label="Đơn vị thời gian"
              value={unit}
              onChange={(e) => changeUnit(e.target.value)}
            >
              <option value="seconds">Giây</option>
              <option value="minutes">Phút</option>
              <option value="hours">Giờ</option>
              <option value="frames">Khung hình</option>
            </select>
          </div>
          {valid ? (
            <small>
              {formatTime(frames / FPS)} · {frames.toLocaleString('vi-VN')}{' '}
              khung hình ở {FPS} fps
            </small>
          ) : (
            <small className="error">
              Nhập thời gian hợp lệ hoặc số khung hình nguyên từ 1 trở lên.
            </small>
          )}
          <label className="applyAll">
            <input
              type="checkbox"
              checked={all}
              onChange={(e) => setAll(e.target.checked)}
            />
            Áp dụng thời gian cho tất cả các chặng
          </label>
        </div>
        <button
          className="primary"
          disabled={!valid}
          onClick={() => save({ ...state, duration }, all)}
        >
          Áp dụng
        </button>
      </div>
    </Modal>
  )
}
function RoutePanel({ trip, apply, open, seek }) {
  const { points, total } = timeline(trip)
  const drag = useRef()
  return (
    <>
      <div className="panelTitle">
        <h2>Lộ trình</h2>
        <span>{points.length} địa điểm</span>
      </div>
      <div className="scroll">
        {!points.length && (
          <p className="empty">
            Bắt đầu bằng cách tìm thành phố, sân bay hoặc ghim vị trí trên bản
            đồ.
          </p>
        )}
        {points.map((p, i) => {
          const I = icons[p.mode]
          return (
            <div key={i}>
              {i > 0 && (
                <div className="leg" style={{ '--leg': p.color }}>
                  <button onClick={() => open('leg', i)}>
                    <I />
                    {vehicles[p.mode]} <ChevronDown />
                  </button>
                  <small>
                    {km(p.d)}
                    <br />
                    {formatTime(p.frames / FPS)}
                  </small>
                </div>
              )}
              <div
                className="point"
                draggable
                onDragStart={(e) => {
                  drag.current = i
                  e.dataTransfer.setData('text/plain', String(i))
                }}
                onDragEnd={() => (drag.current = null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const from = drag.current
                  if (from == null || from === i) return
                  const stops = trip.stops.slice()
                  stops.splice(i, 0, ...stops.splice(from, 1))
                  apply({ stops })
                }}
              >
                <GripVertical className="grip" />
                <button
                  className="seq"
                  aria-label={'Xem ' + p.name}
                  onClick={() => seek({ t: p.end })}
                >
                  {i + 1}
                </button>
                <button className="pointName" onClick={() => open('place', i)}>
                  <strong>{p.name}</strong>
                  <small>
                    <Flag code={p.country} />
                    {region(p.country)}
                  </small>
                </button>
                <Icon label={'Sửa ' + p.name} onClick={() => open('place', i)}>
                  <Ellipsis />
                </Icon>
              </div>
            </div>
          )
        })}
        <button
          className="add"
          disabled={points.length >= 50}
          onClick={() => open('place', points.length)}
        >
          <Plus />
          Thêm địa điểm
        </button>
      </div>
      <div className="summary">
        <span>
          <Route />
          {km(total)}
        </span>
        <span>
          <Globe2 />
          {new Set(points.map((p) => p.country).filter(Boolean)).size} quốc gia
        </span>
      </div>
    </>
  )
}
function Options({ tab, trip, apply }) {
  const style = tab === 'map'
  return (
    <div className="scroll prefs">
      <h2>{style ? 'Kiểu bản đồ' : 'Chuyển động'}</h2>
      {style ? (
        <>
          <div className="themes">
            {Object.entries(themes).map(([id, name]) => (
              <button
                key={id}
                className={id === trip.theme ? 'chosen' : ''}
                onClick={() => apply({ theme: id })}
              >
                <img alt="" src={'/map/' + id + '.jpg'} />
                {name}
              </button>
            ))}
          </div>
          <h3>Nhãn địa điểm</h3>
          <div className="modes">
            {Object.entries(labels).map(([id, name]) => (
              <button
                key={id}
                className={trip.label === id ? 'chosen' : ''}
                onClick={() => apply({ label: id })}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h3>Tốc độ video</h3>
          <div className="toggle">
            {[0.5, 1, 1.5, 2, 3].map((speed) => (
              <button
                key={speed}
                onClick={() => apply({ speed })}
                className={speed === trip.speed ? 'on' : ''}
              >
                {speed}×
              </button>
            ))}
          </div>
        </>
      )}
      {(style
        ? [['flags', 'Hiện quốc kỳ']]
        : [
            ['globe', 'Mở đầu bằng địa cầu'],
            ['follow', 'Camera bám theo chặng'],
            ['stats', 'Thống kê cuối video'],
          ]
      ).map(([key, text]) => (
        <button
          role="switch"
          key={key}
          aria-checked={trip[key]}
          className="row"
          onClick={() => apply({ [key]: !trip[key] })}
        >
          {text}
          <i />
        </button>
      ))}
      {!style && (
        <p>
          Chọn phương tiện giữa hai địa điểm trong Lộ trình để chỉnh màu và thời
          gian cho từng chặng.
        </p>
      )}
    </div>
  )
}
function Projects({ projects, load, remove, copy, close }) {
  return (
    <Modal title="Dự án của tôi" onClose={close} wide>
      <div className="stack">
        <div className="flex">
          <button className="primary" onClick={() => load({ doc: blank })}>
            <Plus />
            Tạo mới
          </button>
          <button className="secondary" onClick={copy}>
            <Copy />
            Lưu bản sao
          </button>
        </div>
        <button className="row" onClick={() => load({ doc: example })}>
          <Plane />
          Dùng mẫu Việt Nam
        </button>
      </div>
      {projects.map((item) => (
        <div key={item.id} className="row">
          <button className="project" onClick={() => load(item)}>
            <Film />
            <span>
              {item.doc.title}
              <small>
                {item.doc.stops.length} địa điểm ·{' '}
                {new Date(item.updated).toLocaleString('vi-VN')}
              </small>
            </span>
          </button>
          <Icon label={'Xóa ' + item.doc.title} onClick={() => remove(item)}>
            <Trash2 />
          </Icon>
        </div>
      ))}
    </Modal>
  )
}
export default function Editor({ user }) {
  const [atlas, setAtlas] = useState(null),
    [projects, list] = useState(null),
    [project, setProject] = useState({ doc: example })
  const [trip, set] = useState(example),
    [past, back] = useState([]),
    [future, forward] = useState([])
  const [tab, go] = useState('route'),
    [modal, show] = useState(null),
    [message, tell] = useState(''),
    [busy, wait] = useState(false)
  const [seek, seekTo] = useState({ t: 3.4, teaser: true }),
    [job, track] = useState(null)
  const dirty = project.doc !== trip
  const jobKey = 'export-' + user.username
  useEffect(() => {
    const id = sessionStorage.getItem(jobKey)
    api('exports')
      .then((active) => active || (id ? api('exports/' + id) : null))
      .then((info) => {
        if (!info || info.state === 'cancelled') return
        sessionStorage.setItem(jobKey, info.id)
        track((current) => current || info)
      })
      .catch(() => sessionStorage.removeItem(jobKey))
  }, [jobKey])
  const tl = useMemo(() => timeline(trip), [trip])
  const close = () => show(null),
    open = (name, i) => show({ name, i })
  const i = modal?.i
  function load(item) {
    if (dirty && !confirm('Bỏ thay đổi chưa lưu?')) return
    setProject(item)
    set(item.doc)
    back([])
    forward([])
    close()
    go('route')
    seekTo({ t: item.doc === example ? 3.4 : 0, teaser: item.doc === example })
  }
  useEffect(() => {
    let closed = false,
      map
    async function loadMap() {
      try {
        map = await readMap()
        if (closed) return map.dispose?.()
        await document.fonts.load('23px VoyageMap')
        if (!closed) setAtlas(map)
      } catch {
        tell('Không tải được bản đồ. Hãy tải lại trang.')
      }
    }
    loadMap()
    api('projects')
      .then((data) => {
        list(data)
        if (data.length) load(data[0])
      })
      .catch((e) => tell(e.message))
    return () => {
      closed = true
      map?.dispose?.()
    }
  }, [])
  useEffect(() => {
    if (!dirty) return
    const prevent = (e) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', prevent)
    return () => window.removeEventListener('beforeunload', prevent)
  }, [dirty])
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => tell(''), 4500)
    return () => clearTimeout(id)
  }, [message])
  useEffect(() => {
    if (!job || ['done', 'error'].includes(job.state)) return
    let active = true
    const id = setTimeout(async () => {
      try {
        const result = await api('exports/' + job.id)
        if (active) {
          if (result.state === 'cancelled') {
            sessionStorage.removeItem(jobKey)
            track(null)
          } else track({ ...job, ...result })
        }
      } catch (e) {
        if (active) track({ ...job, state: 'error', error: e.message })
      }
    }, 1000)
    return () => {
      clearTimeout(id)
      active = false
    }
  }, [job])
  function apply(delta) {
    const next = { ...trip, ...delta }
    back([...past.slice(-49), trip])
    forward([])
    set(next)
    if (delta.stops) {
      const tl = timeline(next)
      seekTo({ t: tl.end + 1.2 })
    }
    if ('globe' in delta) seekTo({ t: 0 })
    if ('stats' in delta) seekTo({ t: timeline(next).duration })
  }
  async function save(copy = false) {
    if (busy) return
    wait(true)
    const id = !copy && project.id,
      doc = copy
        ? { ...trip, title: trip.title.slice(0, 85) + ' (bản sao)' }
        : trip
    try {
      const info = id
        ? await api('projects/' + id, 'PUT', {
            doc,
            revision: project.revision,
          })
        : await api('projects', 'POST', doc)
      const current = { id, ...info, doc }
      list([current, ...projects.filter((p) => p.id !== current.id)])
      setProject(current)
      if (copy) set(doc)
      close()
      tell('Đã lưu dự án')
    } catch (e) {
      close()
      tell(e.message)
    } finally {
      wait(false)
    }
  }
  async function remove(item) {
    if (!confirm('Xóa dự án “' + item.doc.title + '”?')) return
    try {
      await api('projects/' + item.id, 'DELETE')
      list(projects.filter((p) => p.id !== item.id))
      if (item.id === project.id) setProject({ doc: null })
    } catch (e) {
      close()
      tell(e.message)
    }
  }
  async function cancelExport() {
    if (!confirm('Hủy xuất video này?')) return
    wait(true)
    try {
      await api('exports/' + job.id, 'DELETE')
      sessionStorage.removeItem(jobKey)
      track(null)
    } catch (e) {
      tell(e.message)
    } finally {
      wait(false)
    }
  }
  async function startExport() {
    wait(true)
    try {
      const result = await api('exports', 'POST', trip)
      sessionStorage.setItem(jobKey, result.id)
      track({ ...result, progress: 0, state: 'queued', title: trip.title })
    } catch (e) {
      track({ state: 'error', error: e.message })
    } finally {
      wait(false)
    }
  }
  if (!projects)
    return <div className="loading">{message || 'Đang tải hành trình…'}</div>
  return (
    <main className="studio">
      <header>
        <button
          className="folder"
          onClick={() => open('projects')}
          aria-label="Dự án"
        >
          <FolderOpen />
          <span>Dự án</span>
        </button>
        <button className="title" onClick={() => open('rename')}>
          <strong>{trip.title}</strong>
          <Pencil />
        </button>
        <div className="history">
          <Icon
            label="Hoàn tác"
            disabled={!past.length}
            onClick={() => {
              forward([...future, trip])
              set(past.at(-1))
              back(past.slice(0, -1))
            }}
          >
            <Undo2 />
          </Icon>
          <Icon
            label="Làm lại"
            disabled={!future.length}
            onClick={() => {
              back([...past, trip])
              set(future.at(-1))
              forward(future.slice(0, -1))
            }}
          >
            <Redo2 />
          </Icon>
        </div>
        <button
          className="save"
          disabled={busy || (!dirty && !!project.id)}
          onClick={() => save()}
          aria-label="Lưu dự án"
        >
          {!dirty && project.id ? (
            <>
              <CloudCheck />
              <span>Đã lưu</span>
            </>
          ) : (
            <>
              <Save />
              <span>Lưu</span>
            </>
          )}
        </button>
        <button
          className="primary export"
          disabled={!job && trip.stops.length < 2}
          onClick={() => open('export')}
        >
          <Download />
          {job ? (
            job.state === 'done' ? (
              'Tải MP4'
            ) : job.state === 'error' ? (
              'Thử lại'
            ) : (
              job.progress + '%'
            )
          ) : (
            <>
              Xuất<span> video</span>
            </>
          )}
        </button>
        <button
          className="avatar"
          aria-label="Tài khoản"
          onClick={() => open('account')}
        >
          {user.username[0].toUpperCase()}
        </button>
      </header>
      <aside>
        <nav>
          {[
            ['route', Route, 'Hành trình'],
            ['map', Map, 'Bản đồ'],
            ['motion', SlidersHorizontal, 'Hiệu ứng'],
          ].map(([id, I, text]) => (
            <button key={id} aria-pressed={tab === id} onClick={() => go(id)}>
              <I />
              {text}
            </button>
          ))}
        </nav>
        {tab === 'route' ? (
          <RoutePanel {...{ trip, apply, open, seek: seekTo }} />
        ) : (
          <Options {...{ tab, trip, apply }} />
        )}
      </aside>
      <Preview {...{ trip, atlas, modal, seek, apply }} />
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {modal?.name === 'account' && <Account user={user} close={close} />}
      {modal?.name === 'projects' && (
        <Projects
          {...{ projects, load, remove, close }}
          copy={() => save(true)}
        />
      )}
      {modal?.name === 'rename' && (
        <Modal title="Tên dự án" onClose={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const title = e.target.elements.title.value.trim()
              if (title) {
                apply({ title })
                close()
              }
            }}
          >
            <input
              autoFocus
              className="input"
              name="title"
              defaultValue={trip.title}
              required
              maxLength={96}
            />
            <button className="primary">Đổi tên</button>
          </form>
        </Modal>
      )}
      {modal?.name === 'place' && (
        <Places {...{ trip, apply, atlas, close, index: i }} />
      )}
      {modal?.name === 'leg' && (
        <Leg
          p={trip.stops[i]}
          from={trip.stops[i - 1]}
          close={close}
          speed={trip.speed}
          save={(p, all) => {
            const stops = trip.stops.map((stop, j) =>
              all && j ? { ...stop, duration: p.duration } : stop,
            )
            stops[i] = p
            apply({ stops })
            const leg = timeline({ ...trip, stops }).points[i]
            seekTo({ t: (leg.start + leg.end) / 2 })
            close()
          }}
        />
      )}
      {modal?.name === 'export' && (
        <Modal title="Xuất video" onClose={close}>
          <div className="stack">
            {!job ? (
              <>
                <h3>{trip.title}</h3>
                <p>
                  MP4 · H.264 · {formats[trip.aspect].join(' × ')} · 30 fps
                  <br />
                  {formatTime(tl.duration)} ·{' '}
                  {tl.frames.toLocaleString('vi-VN')} khung hình
                  <br />
                  {km(tl.total)} · Không watermark
                </p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={startExport}
                >
                  <Film />
                  Bắt đầu xuất
                </button>
              </>
            ) : (
              <>
                <strong>{job.title}</strong>
                {job.state === 'error' ? (
                  <p className="error">
                    {job.error || 'Không xuất được video. Vui lòng thử lại.'}
                  </p>
                ) : job.state === 'done' ? (
                  <>
                    <p>Video đã sẵn sàng. Tệp được giữ trong 1 giờ.</p>
                    <a
                      className="primary"
                      href={'/api/exports/' + job.id + '?download=1'}
                      download
                    >
                      <Download />
                      Tải xuống MP4
                    </a>
                  </>
                ) : (
                  <>
                    <p>
                      {job.state === 'queued'
                        ? 'Đang xếp hàng…'
                        : 'Đang dựng video · ' + job.progress + '%'}
                    </p>
                    <progress value={job.progress} max="100" />
                    {job.frames && (
                      <small>
                        {job.frame.toLocaleString('vi-VN')} /{' '}
                        {job.frames.toLocaleString('vi-VN')} khung hình
                      </small>
                    )}
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={cancelExport}
                    >
                      Hủy xuất video
                    </button>
                    <small>
                      Bạn có thể đóng hộp thoại này và tiếp tục chỉnh sửa.
                    </small>
                  </>
                )}
                {['done', 'error'].includes(job.state) && (
                  <button
                    className="secondary"
                    disabled={trip.stops.length < 2}
                    onClick={() => {
                      sessionStorage.removeItem(jobKey)
                      track(null)
                    }}
                  >
                    Xuất video khác
                  </button>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </main>
  )
}
