import React, { useEffect, useRef, useState } from 'react'
import {
  X,
  Eye,
  EyeOff,
  LockKeyhole,
  MapPin,
  ArrowRight,
  UserRound,
  ShieldCheck,
  Globe2,
  KeyRound,
  UserPlus,
  LogOut,
  Users,
  ChevronRight,
} from 'lucide-react'
import flags from './flags.json'

export async function api(url, method = 'GET', data) {
  const r = await fetch('/api/' + url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Voyage': '1' },
    body: JSON.stringify(data),
  })
  const body = await r.json().catch(() => ({}))
  if (r.status === 401 && url !== 'login')
    window.dispatchEvent(new Event('signedout'))
  if (!r.ok) throw Error(body.error || 'Không thể kết nối máy chủ.')
  return body
}
export function Flag({ code }) {
  const i = flags.indexOf(code)
  return i < 0 ? (
    <Globe2 size={17} />
  ) : (
    <span
      className="flag"
      style={{
        backgroundPosition:
          -(i % 16) * 20 + 'px ' + -Math.floor(i / 16) * 15 + 'px',
      }}
    />
  )
}
export function Icon({ label, children, ...props }) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </button>
  )
}
export function Modal({ title, onClose, children, wide }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className={wide ? 'wide' : ''}
    >
      <div>
        <div className="modalHead">
          <h2>{title}</h2>
          <Icon label="Đóng" onClick={onClose}>
            <X />
          </Icon>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Field({ name, label, placeholder, login = false }) {
  const [shown, show] = useState(false),
    pw = name !== 'username'
  return (
    <label className="field">
      {label}
      <span>
        {pw ? <LockKeyhole /> : <UserRound />}
        <input
          name={name}
          placeholder={placeholder}
          type={pw && !shown ? 'password' : 'text'}
          autoComplete={
            !pw ? 'username' : login ? 'current-password' : 'new-password'
          }
          minLength={login ? 1 : pw ? 10 : 3}
          maxLength={pw ? 128 : 40}
          pattern={!pw && !login ? '[A-Za-z0-9_.\\-]{3,40}' : undefined}
          required
        />
        {pw && (
          <Icon
            label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            onClick={() => show(!shown)}
          >
            {shown ? <EyeOff /> : <Eye />}
          </Icon>
        )}
      </span>
    </label>
  )
}
export function Login({ setUser, first }) {
  const [error, fail] = useState(''),
    [loading, wait] = useState(false)
  async function submit(e) {
    e.preventDefault()
    wait(true)
    fail('')
    const values = new FormData(e.currentTarget)
    try {
      if (first) {
        const next = values.get('next')
        if (next !== values.get('confirm'))
          throw Error('Mật khẩu xác nhận không trùng khớp.')
        await api('password', 'POST', { next })
        setUser(await api('me'))
        return
      }
      setUser(
        await api('login', 'POST', {
          username: values.get('username'),
          password: values.get('password'),
          remember: values.has('remember'),
        }),
      )
    } catch (err) {
      fail(err.message)
    } finally {
      wait(false)
    }
  }
  return (
    <main className="login">
      <div className="poster">
        <svg
          className="flight"
          viewBox="0 0 700 300"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M-25 210C85 116 182 224 285 171C376 124 297 68 277 129C254 201 411 213 528 92"
            stroke="white"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeDasharray="8 10"
          />
          <g transform="translate(549 74) rotate(54)">
            <path
              fill="white"
              d="M0-35Q5-34 5-12L35 8V14L5 4L3 23L13 31V35L0 31L-13 35V31L-3 23L-5 4L-35 14V8L-5-12Q-5-34 0-35Z"
            />
          </g>
        </svg>
        <div className="location">
          <MapPin /> Vịnh Hạ Long, Việt Nam
        </div>
      </div>
      <section className="loginRight">
        <form onSubmit={submit} className="auth">
          {first ? (
            <>
              <h1>Đổi mật khẩu mặc định</h1>
              <p>
                Đặt mật khẩu riêng cho tài khoản quản trị trước khi mở trình
                chỉnh sửa.
              </p>
              <Field
                name="next"
                label="Mật khẩu mới"
                placeholder="Tối thiểu 10 ký tự"
              />
              <Field
                name="confirm"
                label="Xác nhận mật khẩu"
                placeholder="Nhập lại mật khẩu mới"
              />
              <div className="remember">
                <ShieldCheck />
                Mật khẩu mặc định sẽ hết hiệu lực.
              </div>
            </>
          ) : (
            <>
              <h1>Chào mừng trở lại</h1>
              <p>Đăng nhập để tiếp tục tạo video hành trình của bạn.</p>
              <Field
                name="username"
                login
                label="Tên đăng nhập"
                placeholder="Nhập tên đăng nhập"
              />
              <Field
                name="password"
                login
                label="Mật khẩu"
                placeholder="Nhập mật khẩu"
              />
              <label className="remember">
                <input type="checkbox" name="remember" />
                Ghi nhớ đăng nhập
              </label>
            </>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button className="primary" disabled={loading}>
            {first
              ? loading
                ? 'Đang lưu…'
                : 'Lưu mật khẩu'
              : loading
                ? 'Đang đăng nhập…'
                : 'Đăng nhập'}
            <ArrowRight />
          </button>
          {first ? (
            <button
              type="button"
              className="notice"
              onClick={async () => {
                await api('logout', 'POST')
                setUser(null)
              }}
            >
              Đăng xuất
            </button>
          ) : (
            <div className="notice">
              <ShieldCheck />
              Tài khoản do quản trị viên cấp
            </div>
          )}
        </form>
      </section>
    </main>
  )
}
export function Account({ user, close }) {
  const [page, go] = useState('menu'),
    [list, users] = useState([]),
    [status, tell] = useState(''),
    [busy, wait] = useState(false)
  const titles = {
    menu: user.username,
    users: 'Quản lý tài khoản',
    add: 'Tạo tài khoản',
    change: 'Đổi mật khẩu',
    reset: 'Cấp lại mật khẩu',
  }
  const [selected, select] = useState(null)
  const navigate = (page) => {
    tell('')
    go(page)
  }
  useEffect(() => {
    if (page === 'users')
      api('users')
        .then(users)
        .catch((e) => tell(e.message))
  }, [page])
  async function send(action) {
    wait(true)
    tell('')
    try {
      await action()
    } catch (e) {
      tell(e.message)
    } finally {
      wait(false)
    }
  }
  function submit(e) {
    e.preventDefault()
    const v = Object.fromEntries(new FormData(e.currentTarget))
    send(async () => {
      if (page === 'change') await api('password', 'POST', v)
      if (page === 'reset') await api('users/' + selected.id, 'PATCH', v)
      if (page === 'add') await api('users', 'POST', v)
      go(page === 'change' ? 'menu' : 'users')
      tell('Đã cập nhật thành công.')
    })
  }
  return (
    <Modal title={titles[page]} onClose={close}>
      {page === 'menu' ? (
        <>
          {user.admin === 1 && (
            <button className="row" onClick={() => navigate('users')}>
              <Users />
              Quản lý tài khoản
              <ChevronRight />
            </button>
          )}
          <button className="row" onClick={() => navigate('change')}>
            <KeyRound />
            Đổi mật khẩu
            <ChevronRight />
          </button>
          <button
            className="row danger"
            onClick={() =>
              send(async () => {
                await api('logout', 'POST')
                location.reload()
              })
            }
          >
            <LogOut />
            Đăng xuất
          </button>
        </>
      ) : page === 'users' ? (
        <>
          <button className="primary" onClick={() => navigate('add')}>
            <UserPlus />
            Tạo tài khoản
          </button>
          {list.map((u) => (
            <div className="row" key={u.id}>
              <strong>{u.username}</strong>
              {u.admin ? (
                'Admin'
              ) : (
                <>
                  <Icon
                    label={'Đổi mật khẩu ' + u.username}
                    onClick={() => {
                      select(u)
                      navigate('reset')
                    }}
                  >
                    <KeyRound />
                  </Icon>
                  <button
                    disabled={busy}
                    onClick={() =>
                      send(async () => {
                        await api('users/' + u.id, 'PATCH', {
                          disabled: !u.disabled,
                        })
                        users(await api('users'))
                      })
                    }
                  >
                    {u.disabled ? 'Mở khóa' : 'Khóa'}
                  </button>
                </>
              )}
            </div>
          ))}
        </>
      ) : (
        <form onSubmit={submit} className="stack">
          {page === 'add' && (
            <Field
              name="username"
              label="Tên đăng nhập"
              placeholder="3–40 ký tự a–z, 0–9, _, ., -"
            />
          )}
          {page === 'reset' && <b>{selected.username}</b>}
          {page === 'change' && (
            <Field
              name="old"
              login
              label="Mật khẩu hiện tại"
              placeholder="Mật khẩu hiện tại"
            />
          )}
          <Field
            name={page === 'change' ? 'next' : 'password'}
            label="Mật khẩu mới"
            placeholder="Tối thiểu 10 ký tự"
          />
          <button className="primary" disabled={busy}>
            {titles[page]}
          </button>
        </form>
      )}
      {status && <p role="status">{status}</p>}
    </Modal>
  )
}
