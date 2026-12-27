'use client'
import Link from 'next/link'
import {useEffect,useRef,useState} from 'react'
import {Building2,Languages,LockKeyhole,ShieldAlert,Truck} from 'lucide-react'
import Field from '../Field'
import Staff from '../Staff'
import {WhatsAppSupport} from '../SupportTools'
import {UpdateChecker} from '../UpdateChecker'
import {KeyDisplay,StaffLogin,staffReq,type Session} from '../StaffAuth'
import {initial,type Data} from '../data'
import {bindAudioUnlock,notifySystem,playEmergencySiren,requestAlertPermission,stopEmergencySiren} from '../alerts'

export type RoleTab = 'hospital' | 'admin' | 'driver'

export default function RoleApp({
  fixedRole,
}: {
  fixedRole?: RoleTab
}) {
  const [d, setD] = useState<Data>(() => initial())
  const [sd, setSd] = useState<Data | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [tab, setTab] = useState<RoleTab>(fixedRole ?? 'hospital')
  const [hi, setHi] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeError, setNoticeError] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [lastSync, setLastSync] = useState(0)
  const [replacementKey, setReplacementKey] = useState('')
  const [sirenAlert, setSirenAlert] = useState('')

  const lock = useRef(false)
  const sref = useRef<Session | null>(null)
  const epoch = useRef(0)
  const knownStaffPasses = useRef<Set<string> | null>(null)
  const t = (e: string, h: string) => (hi ? h : e)

  const activeTab = fixedRole ?? tab

  function clearStaff() {
    sref.current = null
    knownStaffPasses.current = null
    setSession(null)
    setSd(null)
  }

  function rotated(key: string) {
    setReplacementKey(key)
    clearStaff()
  }

  async function load() {
    if (lock.current) return
    const s = sref.current
    const rev = ++epoch.current
    try {
      const r = await fetch('/api/portal', {
        cache: 'no-store',
        headers: {'x-mediflow-app': activeTab},
      })
      if (r.ok) {
        const x = (await r.json()) as Data
        if (!lock.current && rev === epoch.current) {
          setD(x)
          setLoaded(true)
          setLastSync(Date.now())
        }
      }
      if (s) {
        const sr = await fetch('/api/portal', {
          cache: 'no-store',
          headers: {Authorization: `Bearer ${s.token}`, 'x-mediflow-app': activeTab},
        })
        if (sr.status === 401 || sr.status === 403) {
          if (sref.current?.token === s.token) clearStaff()
          return
        }
        if (sr.ok && sref.current?.token === s.token && !lock.current && rev === epoch.current) {
          const sx = (await sr.json()) as Data
          if (rev === epoch.current) {
            if (knownStaffPasses.current) {
              const incoming = sx.passes.filter(
                p => p.status === 'pending' && !knownStaffPasses.current?.has(p.code),
              )
              if (incoming.length > 0) {
                playEmergencySiren('hospital')
                notifySystem('MediFlow EMERGENCY SIREN', `${incoming.length} new incoming request (${incoming[0].code})`)
                setNoticeError(false)
                setSirenAlert(
                  t(
                    `EMERGENCY SIREN · ${incoming.length} incoming request (${incoming[0].code})`,
                    `आपातकालीन सायरन · ${incoming.length} नया अनुरोध प्राप्त (${incoming[0].code})`,
                  ),
                )
                setNotice(
                  t(
                    `${incoming.length} new incoming request (${incoming[0].code})`,
                    `${incoming.length} नया अनुरोध प्राप्त हुआ (${incoming[0].code})`,
                  ),
                )
              }
            }
            knownStaffPasses.current = new Set(sx.passes.map(p => p.code))
            setSd(sx)
          }
        }
      }
    } catch {
      /* ignore transient offline */
    }
  }

  async function logout() {
    const s = sref.current
    clearStaff()
    if (s) {
      try {
        await staffReq({op: 'logout'}, s.token)
      } catch {
        /* ignore */
      }
    }
  }

  function switchTab(next: RoleTab) {
    if (fixedRole) return
    if (sref.current && ((next === 'admin') !== (sref.current.role === 'admin') || next === 'driver')) {
      void logout()
    }
    setTab(next)
    window.scrollTo(0, 0)
  }

  function logged(s: Session) {
    if (fixedRole === 'admin' && s.role !== 'admin') {
      void staffReq({op: 'logout'}, s.token).catch(() => {})
      setNoticeError(true)
      setNotice(t('Only Admin access keys are allowed in MediFlow Admin.', 'MediFlow Admin में केवल एडमिन की अनुमति है।'))
      return
    }
    if (fixedRole === 'hospital' && !s.role.startsWith('hospital:')) {
      void staffReq({op: 'logout'}, s.token).catch(() => {})
      setNoticeError(true)
      setNotice(t('Only Hospital access keys are allowed in MediFlow Hospital.', 'MediFlow Hospital में केवल अस्पताल की अनुमति है।'))
      return
    }
    sref.current = s
    setSession(s)
    setSd(null)
    requestAlertPermission()
    void load()
  }

  async function mut(body: Record<string, unknown>) {
    if (lock.current) return false
    const s = sref.current
    lock.current = true
    epoch.current++
    setNotice('')
    setNoticeError(false)
    try {
      const r = await fetch('/api/portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-mediflow': '1',
          'x-mediflow-app': activeTab,
          ...(s ? {Authorization: `Bearer ${s.token}`} : {}),
        },
        body: JSON.stringify(body),
      })
      const x = (await r.json()) as Data & {error?: string; issuedKey?: string}
      if (!r.ok) {
        if (s && (r.status === 401 || r.status === 403)) clearStaff()
        setNoticeError(true)
        setNotice(x.error || t('Could not save.', 'सहेजा नहीं गया।'))
        return false
      }
      const issued = x.issuedKey
      delete x.issuedKey
      if (s && sref.current?.token === s.token) setSd(x)
      setNoticeError(false)
      setNotice(t('Saved securely', 'सुरक्षित सहेजा गया'))
      return issued || true
    } catch {
      setNoticeError(true)
      setNotice(t('Could not save.', 'सहेजा नहीं गया।'))
      return false
    } finally {
      lock.current = false
      void load()
    }
  }

  async function reveal(code: string) {
    const s = sref.current
    try {
      const r = await fetch('/api/portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-mediflow': '1',
          'x-mediflow-app': activeTab,
          ...(s ? {Authorization: `Bearer ${s.token}`} : {}),
        },
        body: JSON.stringify({op: 'reveal', code}),
      })
      const x = (await r.json()) as {name?: string; phone?: string; photoData?: string}
      if (r.ok && (!s || sref.current?.token === s.token)) return {name: x.name, phone: x.phone, photoData: x.photoData}
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    let active = true
    const unbindAudio = bindAudioUnlock()
    const init = () => {
      if (!active) return
      setHi(localStorage.lang === 'hi')
      void load()
    }
    const timer = setTimeout(init, 0)
    const k = setInterval(() => void load(), 2000)
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    return () => {
      active = false
      unbindAudio()
      clearTimeout(timer)
      clearInterval(k)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    document.documentElement.lang = hi ? 'hi' : 'en'
  }, [hi])

  useEffect(() => {
    if (!notice) return
    const k = setTimeout(() => setNotice(''), 5500)
    return () => clearTimeout(k)
  }, [notice])

  const brandTitle =
    fixedRole === 'admin'
      ? 'MediFlow Admin'
      : fixedRole === 'hospital'
        ? 'MediFlow Hospital'
        : fixedRole === 'driver'
          ? 'MediFlow Driver'
          : 'MediFlow Ops'

  return (
    <>
      <header>
        <nav>
          <span className="brand">
            <span>
              {fixedRole === 'admin' ? (
                <ShieldAlert />
              ) : fixedRole === 'hospital' ? (
                <Building2 />
              ) : fixedRole === 'driver' ? (
                <Truck />
              ) : (
                <LockKeyhole />
              )}
            </span>
            <b>{brandTitle}</b>
          </span>

          {!fixedRole && (
            <div className="navlinks">
              <button className={activeTab === 'hospital' ? 'chosen' : ''} onClick={() => switchTab('hospital')}>
                <Building2 size={15} /> {t('Hospital', 'अस्पताल')}
              </button>
              <button className={activeTab === 'admin' ? 'chosen' : ''} onClick={() => switchTab('admin')}>
                <ShieldAlert size={15} /> {t('Admin', 'एडमिन')}
              </button>
              <button className={activeTab === 'driver' ? 'chosen' : ''} onClick={() => switchTab('driver')}>
                <Truck size={15} /> {t('Ambulance Driver', 'एम्बुलेंस ड्राइवर')}
              </button>
            </div>
          )}

          <div className="tools">
            <button
              onClick={() => {
                localStorage.lang = hi ? 'en' : 'hi'
                setHi(!hi)
              }}
            >
              <Languages size={18} />
              {hi ? 'English' : 'हिन्दी'}
            </button>
          </div>
        </nav>
      </header>

      <main>
        <UpdateChecker role={activeTab} t={t} />
        <div className="syncstrip">
          <span className={'livechip ' + (loaded ? 'active' : '')}>
            {loaded ? t('Synced', 'सिंक') : t('Connecting…', 'जुड़ रहा है…')}
          </span>
          <small>
            {lastSync ? `${t('Updated', 'अपडेट')} ${new Date(lastSync).toLocaleTimeString()}` : ''}
            {!fixedRole && (
              <>
                {' '}
                · <Link href="/">{t('Patient portal', 'मरीज़ पोर्टल')}</Link>
              </>
            )}
          </small>
          <button onClick={() => void load()}>{t('Refresh', 'रीफ़्रेश')}</button>
        </div>

        {(sd?.alert || d.alert) && (
          <div className="codered">
            CODE RED · {t('Admin emergency alert active', 'एडमिन आपातकालीन अलर्ट सक्रिय')}
          </div>
        )}
        {sirenAlert && (
          <div className="codered line" role="alert">
            <span>{sirenAlert}</span>
            <button
              type="button"
              onClick={() => {
                stopEmergencySiren()
                setSirenAlert('')
              }}
            >
              {t('Stop Siren', 'सायरन बंद करें')}
            </button>
          </div>
        )}

        {activeTab === 'driver' ? (
          <section className="staff">
            <Field t={t} />
          </section>
        ) : session && sd ? (
          <Staff
            key={session.role}
            {...{d: sd, session, mut, t, hi, logout, reveal, onRotated: rotated, refresh: load}}
          />
        ) : session ? (
          <section className="staff">
            <h2>{t('Loading secure portal…', 'सुरक्षित पोर्टल लोड हो रहा है…')}</h2>
            <button onClick={() => void logout()}>{t('Lock portal', 'पोर्टल लॉक')}</button>
          </section>
        ) : replacementKey ? (
          <article className="authcard">
            <h2>{t('Credential changed', 'एक्सेस की बदल गई')}</h2>
            <KeyDisplay value={replacementKey} t={t} onDone={() => setReplacementKey('')} />
          </article>
        ) : (
          <StaffLogin
            key={activeTab}
            admin={activeTab === 'admin'}
            t={t}
            names={d.h}
            onLogin={logged}
            onAdmin={fixedRole ? undefined : () => switchTab('admin')}
          />
        )}
      </main>
      <WhatsAppSupport role={activeTab} d={sd || d} t={t} lastError={notice} />
      {notice && (
        <div className={'toast' + (noticeError ? ' error' : '')} role={noticeError ? 'alert' : 'status'}>
          {notice}
        </div>
      )}
    </>
  )
}
