import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './style.css'
import { api, Login } from './ui'
const Editor = React.lazy(() => import('./Editor'))
function App() {
  const [user, setUser] = useState()
  useEffect(() => {
    const out = () => setUser(null)
    window.addEventListener('signedout', out)
    api('me').then(setUser).catch(out)
    return () => window.removeEventListener('signedout', out)
  }, [])
  if (user === undefined) return null
  if (!user || user.mustChange)
    return <Login key={user?.username} first={!!user} setUser={setUser} />
  return (
    <React.Suspense fallback={<div className="loading">Đang tải…</div>}>
      <Editor user={user} />
    </React.Suspense>
  )
}
createRoot(document.getElementById('root')).render(<App />)
