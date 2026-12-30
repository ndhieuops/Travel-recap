import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useLayoutEffect,
} from 'react'
import { renderer } from './render'
import { timeline, formats, clamp, formatTime } from './trip'
import { Icon } from './ui'
import {
  Play,
  Pause,
  SkipBack,
  Repeat,
  Maximize,
  Minimize,
  MonitorPlay,
  Ratio,
} from 'lucide-react'

export function Preview({ atlas, trip, apply, seek, modal }) {
  const canvas = useRef(),
    teaser = useRef(true)
  const draw = useMemo(() => atlas && renderer(atlas), [atlas])
  const [full, expand] = useState(false),
    [playing, play] = useState(false),
    [loop, repeat] = useState(false)
  const [time, setTime] = useState(0)
  const { duration, points } = useMemo(() => timeline(trip), [trip])
  const [w, h] = formats[trip.aspect],
    valid = points.length >= 2
  const t = Math.min(time, duration)
  useEffect(() => {
    play(false)
    teaser.current = !!seek.teaser
    setTime(seek.t)
  }, [seek])
  useEffect(() => {
    if (modal) play(false)
  }, [modal])
  function toggle() {
    if (!valid || !atlas) return
    if (!playing && (t >= duration || teaser.current)) setTime(0)
    teaser.current = false
    play(!playing)
  }
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') expand(false)
      if (
        e.code === 'Space' &&
        !modal &&
        !['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName)
      ) {
        e.preventDefault()
        toggle()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  useEffect(() => {
    if (!playing) return
    const start = performance.now() - t * 1000
    let id
    function tick(now) {
      const n = Math.max(0, (now - start) / 1000)
      if (n >= duration && !loop) {
        setTime(duration)
        play(false)
        return
      }
      setTime(n % duration)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, loop, duration])
  useLayoutEffect(() => {
    if (draw) draw(canvas.current.getContext('2d'), trip, t)
  }, [trip, t, draw])
  const clock = (n) => {
    const label = formatTime(Math.floor(n * 10 + 0.0001) / 10)
    return label.includes('.') ? label : label + '.0'
  }
  return (
    <section className={'stage ' + (full ? 'full' : '')}>
      <div className="bar">
        <span className="flex">
          <MonitorPlay /> Xem trước
        </span>
        <label>
          <Ratio />
          <select
            aria-label="Tỷ lệ video"
            value={trip.aspect}
            onChange={(e) => apply({ aspect: e.target.value })}
          >
            <option value="1:1">1:1 · Vuông</option>
            <option value="16:9">16:9 · Ngang</option>
            <option value="9:16">9:16 · Dọc</option>
          </select>
        </label>
        <Icon
          label={full ? 'Thu nhỏ' : 'Toàn màn hình'}
          onClick={() => expand(!full)}
        >
          {full ? <Minimize /> : <Maximize />}
        </Icon>
      </div>
      <div className="screen">
        <canvas
          ref={canvas}
          width={w}
          height={h}
          style={{
            aspectRatio: w + '/' + h,
            width: 'min(100cqw, ' + (100 * w) / h + 'cqh)',
          }}
          onClick={toggle}
        />
        {(!atlas || !valid) && (
          <p>
            {atlas
              ? 'Thêm ít nhất hai địa điểm để xem hành trình.'
              : 'Đang tải bản đồ…'}
          </p>
        )}
      </div>
      <div className="playback">
        <Icon
          label="Về đầu"
          disabled={!valid}
          onClick={() => {
            play(false)
            setTime(0)
          }}
        >
          <SkipBack />
        </Icon>
        <button
          className="play"
          aria-label={playing ? 'Tạm dừng' : 'Phát'}
          onClick={toggle}
          disabled={!valid || !atlas}
        >
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <span>{clock(t)}</span>
        <div className="scrub">
          <div className="legs">
            {points.map((p, i) => (
              <i
                title={p.name}
                key={i}
                style={{
                  left: (p.start / duration) * 100 + '%',
                  width: ((i ? p.end - p.start : p.end) / duration) * 100 + '%',
                  background: i ? p.color : '#bfcee1',
                }}
              />
            ))}
          </div>
          <div
            className="played"
            style={{ width: clamp(t / duration) * 100 + '%' }}
          />
          <input
            aria-label="Tua video"
            type="range"
            value={t}
            max={duration}
            step="any"
            disabled={!valid}
            onChange={(e) => {
              play(false)
              teaser.current = false
              setTime(Number(e.target.value))
            }}
          />
        </div>
        <span>{clock(duration)}</span>
        <Icon label="Lặp lại" aria-pressed={loop} onClick={() => repeat(!loop)}>
          <Repeat />
        </Icon>
      </div>
    </section>
  )
}
