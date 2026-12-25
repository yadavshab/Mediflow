'use client'
import {useEffect,useState} from 'react'
import {RefreshCw} from 'lucide-react'
import type {T} from './CareTools'

declare const __MEDIFLOW_BUILD__: string | undefined

const CLIENT_BUILD_VERSION = typeof __MEDIFLOW_BUILD__ !== 'undefined' ? __MEDIFLOW_BUILD__ : 'dev'

export function UpdateChecker({
  role,
  t,
}: {
  role: 'patient' | 'hospital' | 'admin' | 'driver'
  t: T
}) {
  const [updateReady, setUpdateReady] = useState(false)
  const [latestVersion, setLatestVersion] = useState('')
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    let active = true

    async function check() {
      try {
        const r = await fetch(`/api/version?role=${encodeURIComponent(role)}`, {cache: 'no-store'})
        if (!r.ok) return
        const data = (await r.json()) as {version?: string}
        if (active && data.version && data.version !== CLIENT_BUILD_VERSION) {
          setLatestVersion(data.version)
          setUpdateReady(true)
        }
      } catch {
        /* ignore offline errors */
      }
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then(reg => {
          if (!reg) return
          void reg.update()
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing
            if (!nw) return
            nw.addEventListener('statechange', () => {
              if (active && nw.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateReady(true)
              }
            })
          })
        })
        .catch(() => {})
    }

    const initialTimer = setTimeout(() => void check(), 1200)
    const interval = setInterval(() => void check(), 30000)
    const onFocus = () => {
      if (!document.hidden) void check()
    }
    document.addEventListener('visibilitychange', onFocus)

    return () => {
      active = false
      clearTimeout(initialTimer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [role])

  async function applyUpdate() {
    setUpdating(true)
    try {
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map(k => caches.delete(k)))
      }
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration()
        if (reg) await reg.update()
      }
    } catch {
      /* proceed with reload */
    }
    window.location.reload()
  }

  if (!updateReady) return null

  return (
    <div className="updatebanner" role="alert">
      <span>
        <b>{t('New app update available', 'ऐप का नया अपडेट उपलब्ध है')}</b>
        {latestVersion ? ` (v${latestVersion})` : ''} —{' '}
        {t('Tap Update to get the latest fixes.', 'नए बदलाव पाने के लिए अपडेट पर टैप करें।')}
      </span>
      <button type="button" className="primary" disabled={updating} onClick={() => void applyUpdate()}>
        <RefreshCw size={16} />
        {updating ? t('Updating…', 'अपडेट हो रहा है…') : t('Update now', 'अभी अपडेट करें')}
      </button>
    </div>
  )
}
