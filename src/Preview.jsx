import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useLayoutEffect,
} from 'react'
import { renderer, viewAt } from './render'
import { mapCache } from './browserAtlas'
import { covers } from './map'
import { timeline, formats, formatTime } from './trip'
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

function clock(n) {
  const label = formatTime(Math.floor(n * 10 + 0.0001) / 10)
  return label.includes('.') ? label : label + '.0'
}

export function Preview({ atlas, trip, apply, seek, modal }) {
  const canvas = useRef(),
    teaser = useRef(true),
    position = useRef(0)
  const elapsed = useRef(),
    played = useRef(),
    slider = useRef(),
    wake = useRef()
  const [ready, setReady] = useState(false),
    [full, expand] = useState(false),
    [playing, play] = useState(false),
    [loop, repeat] = useState(false),
    [failed, fail] = useState(false)
  const tl = useMemo(() => timeline(trip), [trip])
  const { duration, points } = tl
  const [w, h] = formats[trip.aspect],
    valid = points.length >= 2
  const draw = useMemo(() => atlas && renderer(atlas), [atlas])
  const cache = useMemo(
    () =>
      atlas &&
      mapCache(
        atlas,
        () => wake.current?.(),
        () => {
          play(false)
          fail(true)
        },
      ),
    [atlas],
  )
  useEffect(() => () => cache?.dispose(), [cache])

  function scrub(t, intro = false) {
    play(false)
    teaser.current = intro
    position.current = t
    wake.current?.()
  }
  useLayoutEffect(() => scrub(seek.t, !!seek.teaser), [seek])
  useEffect(() => {
    if (modal) play(false)
  }, [modal])
  function toggle() {
    if (!valid || !atlas || failed) return
    if (!playing && (position.current >= duration || teaser.current))
      position.current = 0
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

  useLayoutEffect(() => {
    if (!draw || failed) return
    const node = canvas.current,
      ctx = node.getContext('2d', { alpha: false })
    let id,
      start,
      width,
      height,
      unit,
      active,
      lastDrawn,
      nextScan = 0
    function schedule() {
      if (id == null) id = requestAnimationFrame(tick)
    }
    function resize() {
      // Match the screen's physical pixels, preserving the exact output ratio.
      const ratio = Math.min(devicePixelRatio || 1, 2)
      const step = w === h ? 1 : w > h ? 16 : 9
      width = Math.min(
        w,
        Math.max(1, Math.ceil((node.clientWidth * ratio) / step)) * step,
      )
      height = Math.round((width * h) / w)
      unit = Math.min(width, height) / 800
      active = null
      lastDrawn = undefined
      schedule()
    }
    const view = (t) => viewAt(trip, tl, width, height, t)
    const getTile = (cam, ahead) =>
      cache.tile(cam, trip.theme, width, height, unit, ahead)
    // Only request the first missing background. Rescan from the current
    // playback position after it arrives, so a seek never queues stale work.
    function prefetch(t, tile) {
      if (cache.busy || !valid || (playing && performance.now() < nextScan))
        return
      if (tile) cache.touch(tile)
      if (trip.globe && t < 1.2 && !cache.globe(points[0], trip.theme)) return
      const stop = Math.min(duration, t + 2)
      let prev = tile
      const used = new Set(tile ? [tile] : [])
      for (
        let next = Math.max(t + 1 / 30, trip.globe ? 0.8 : 0);
        next <= stop;
        next += 1 / 30
      ) {
        const { cam } = view(next)
        if (prev && covers(prev, cam, width, height)) continue
        if (used.size >= cache.limit) break
        prev = getTile(cam, view(Math.min(duration, next + 0.075)).cam)
        if (!prev) return
        used.add(prev)
      }
      nextScan = performance.now() + 100
    }
    function tick(now) {
      id = null
      const seconds =
        playing && start != null
          ? Math.max(0, (now - start) / 1000)
          : position.current
      const t =
        playing && loop ? seconds % duration : Math.min(seconds, duration)
      const scene = view(t)
      if (scene.fading > 0) {
        scene.globe = cache.globe(points[0], trip.theme)
      }
      if (scene.fading < 1) {
        if (!active || !covers(active, scene.cam, width, height))
          active = getTile(scene.cam)
        scene.tile = active
      }
      if (
        (scene.fading > 0 && !scene.globe) ||
        (scene.fading < 1 && !scene.tile)
      ) {
        // Wait at this position for a cold tile, even on very short legs.
        // The worker will wake the player when the missing image arrives.
        position.current = t
        start = undefined
        return
      }
      if (node.width !== width || node.height !== height) {
        node.width = width
        node.height = height
      }
      if (start == null) start = now - t * 1000
      if (lastDrawn !== t) {
        draw(ctx, trip, t, tl, scene)
        if (lastDrawn == null) setReady(true)
        lastDrawn = t
      }
      position.current = t
      const label = clock(t)
      if (elapsed.current.textContent !== label)
        elapsed.current.textContent = label
      played.current.style.width = (t / duration) * 100 + '%'
      slider.current.value = t
      if (playing && t === duration) play(false)
      else if (playing) schedule()
      prefetch(teaser.current || t === duration ? 0 : t, scene.tile)
    }
    wake.current = schedule
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    resize()
    return () => {
      cancelAnimationFrame(id)
      observer.disconnect()
      wake.current = null
    }
  }, [
    draw,
    failed,
    cache,
    trip,
    tl,
    w,
    h,
    playing,
    loop,
    duration,
    points,
    valid,
  ])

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
          style={{
            aspectRatio: w + '/' + h,
            width: 'min(100cqw, ' + (100 * w) / h + 'cqh)',
          }}
          onClick={toggle}
        />
        {(failed || !ready || !valid) && (
          <p>
            {failed
              ? 'Không tải được bản đồ. Hãy tải lại trang.'
              : ready
                ? 'Thêm ít nhất hai địa điểm để xem hành trình.'
                : 'Đang tải bản đồ…'}
          </p>
        )}
      </div>
      <div className="playback">
        <Icon label="Về đầu" disabled={!valid} onClick={() => scrub(0)}>
          <SkipBack />
        </Icon>
        <button
          className="play"
          aria-label={playing ? 'Tạm dừng' : 'Phát'}
          onClick={toggle}
          disabled={!valid || !atlas || failed}
        >
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <span ref={elapsed}>{clock(0)}</span>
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
          <div className="played" ref={played} />
          <input
            aria-label="Tua video"
            type="range"
            ref={slider}
            defaultValue={0}
            max={duration}
            step="any"
            disabled={!valid}
            onChange={(e) => scrub(Number(e.target.value))}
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
