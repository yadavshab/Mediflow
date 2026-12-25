'use client'
import {useState,useEffect,useRef} from 'react'
import {HeartPulse,Phone,Languages,Moon,Sun,Ticket,ShieldCheck} from 'lucide-react'
import Scene from './Scene'
import Wizard from './Wizard'
import {PassView} from './PassView'
import {WhatsAppSupport} from './SupportTools'
import {UpdateChecker} from './UpdateChecker'
import Footer from './Footer'
import {initial,type Data} from './data'
import {DEFAULT_RESPONSE_SLA_MS} from './triage'

const nowMs = () => Date.now()

export default function Home() {
  const [d, D] = useState<Data>(() => initial())
  const [hi, H] = useState(false)
  const [dark, T] = useState(false)
  const [page, G] = useState(0)
  const [notice, N] = useState('')
  const [busy, W] = useState(false)
  const [loaded, F] = useState(false)
  const [lastSync, LS] = useState(0)
  const lock = useRef(false)
  const epoch = useRef(0)
  const sync = useRef<BroadcastChannel | null>(null)
  const known = useRef<Record<string, string> | null>(null)
  const escalating = useRef<Set<string>>(new Set())
  const t = (e: string, h: string) => (hi ? h : e)

  function checkPatient(x: Data) {
    if (known.current) {
      const change = x.passes.find(
        p => known.current?.[p.code] && known.current[p.code] !== p.status && ['accept', 'complete'].includes(p.status),
      )
      const escalated = x.passes.find(p => p.escalatedFrom && !known.current?.[p.code])
      if (change) {
        N(
          t(
            'Your request was ' + (change.status === 'accept' ? 'accepted' : 'completed') + '. Your pass is ready.',
            'आपके अनुरोध की स्थिति अपडेट हुई। पास तैयार है।',
          ),
        )
      } else if (escalated) {
        N(
          t(
            'Auto-forwarded to next AI best match: ' + (x.h[escalated.i]?.name || 'Hospital'),
            'अगले सर्वश्रेष्ठ AI अस्पताल को स्वतः भेजा गया: ' + (x.h[escalated.i]?.name || 'अस्पताल'),
          ),
        )
      }
    }
    known.current = Object.fromEntries(x.passes.map(p => [p.code, p.status]))
  }

  async function load() {
    if (lock.current) return
    const rev = ++epoch.current
    try {
      const r = await fetch('/api/portal', {
        cache: 'no-store',
        headers: {'x-mediflow-app': 'patient'},
      })
      if (r.status === 401) {
        if (rev === epoch.current && !lock.current) {
          D(initial())
          F(false)
        }
        return
      }
      if (!r.ok) throw Error()
      const x = (await r.json()) as Data
      if (!lock.current && rev === epoch.current) {
        checkPatient(x)
        D(x)
        F(true)
        LS(nowMs())
      }
    } catch {
      /* ignore transient offline */
    }
  }

  function go(i: number) {
    G(i > 1 ? 0 : i)
    window.scrollTo(0, 0)
  }

  async function mut(body: Record<string, unknown>) {
    if (lock.current) return false
    lock.current = true
    epoch.current++
    W(true)
    N('')
    try {
      const r = await fetch('/api/portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-mediflow': '1',
          'x-mediflow-app': 'patient',
        },
        body: JSON.stringify(body),
      })
      const x = (await r.json()) as Data & {error?: string; issuedKey?: string; whatsappUrl?: string}
      if (!r.ok) {
        N(x.error || t('Could not save.', 'सहेजा नहीं गया।'))
        return false
      }
      const issued = x.issuedKey
      const waUrl = x.whatsappUrl
      delete x.issuedKey
      delete x.whatsappUrl
      D(x)
      F(true)
      LS(nowMs())
      if (body.op === 'book') go(1)
      if (waUrl) window.open(waUrl, '_blank', 'noopener,noreferrer')
      N(t('Changes saved securely', 'बदलाव सुरक्षित सहेजे गए'))
      return issued || true
    } catch {
      N(t('Could not save.', 'सहेजा नहीं गया।'))
      return false
    } finally {
      lock.current = false
      W(false)
      sync.current?.postMessage('refresh')
      void load()
    }
  }

  async function reveal(code: string) {
    try {
      const r = await fetch('/api/portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-mediflow': '1',
          'x-mediflow-app': 'patient',
        },
        body: JSON.stringify({op: 'reveal', code}),
      })
      const x = (await r.json()) as {name?: string; phone?: string; photoData?: string}
      if (r.ok) return {name: x.name, phone: x.phone, photoData: x.photoData}
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    queueMicrotask(() => {
      H(localStorage.lang === 'hi')
      T(localStorage.theme === 'dark')
      void load()
    })
    const k = setInterval(() => void load(), 2000)
    const focus = () => {
      if (!document.hidden) void load()
    }
    document.addEventListener('visibilitychange', focus)
    window.addEventListener('online', focus)
    if ('BroadcastChannel' in window) {
      sync.current = new BroadcastChannel('mediflow-refresh')
      sync.current.onmessage = () => void load()
    }
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    return () => {
      clearInterval(k)
      document.removeEventListener('visibilitychange', focus)
      window.removeEventListener('online', focus)
      sync.current?.close()
      sync.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    document.documentElement.lang = hi ? 'hi' : 'en'
    document.documentElement.classList.toggle('dark', dark)
  }, [hi, dark])

  useEffect(() => {
    if (!notice) return
    const k = setTimeout(() => N(''), 6500)
    return () => clearTimeout(k)
  }, [notice])

  useEffect(() => {
    const checkAutoEscalate = () => {
      if (lock.current) return
      const now = nowMs()
      const due = d.passes.find(
        p =>
          p.status === 'pending' &&
          p.autoSwitch !== false &&
          p.until > now &&
          now >= (p.respondBy ?? ((p.created ?? now) + (p.slaMs ?? DEFAULT_RESPONSE_SLA_MS))) &&
          !escalating.current.has(p.code),
      )
      if (due) {
        escalating.current.add(due.code)
        void mut({op: 'escalate', code: due.code, auto: true})
      }
    }
    checkAutoEscalate()
    const k = setInterval(checkAutoEscalate, 1000)
    return () => clearInterval(k)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.passes])

  const titles = [t('Smart admission', 'स्मार्ट प्रवेश'), t('My requests', 'मेरे अनुरोध')]

  return (
    <>
      <header>
        <nav>
          <button className="brand" onClick={() => go(0)}>
            <span>
              <HeartPulse />
            </span>
            <b>MediFlow</b>
          </button>
          <div className="navlinks">
            {titles.map((s, i) => (
              <button key={s} className={page === i ? 'chosen' : ''} onClick={() => go(i)}>
                {s}
              </button>
            ))}
          </div>
          <div className="tools">
            <button
              onClick={() => {
                localStorage.lang = hi ? 'en' : 'hi'
                H(!hi)
              }}
            >
              <Languages size={18} />
              {hi ? 'English' : 'हिन्दी'}
            </button>
            <button
              aria-label="Toggle dark mode"
              onClick={() => {
                localStorage.theme = dark ? 'light' : 'dark'
                T(!dark)
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </nav>
      </header>
      <main>
        <UpdateChecker role="patient" t={t} />
        <div className="emergencystrip">
          <span>
            <b>{t('Emergency?', 'आपात स्थिति?')}</b>{' '}
            {t(
              'Contact emergency services directly; this portal is not a dispatch service.',
              'सीधे आपात सेवा से संपर्क करें; यह डिस्पैच सेवा नहीं है।',
            )}
          </span>
          <div className="actions">
            <a href="tel:112">
              <Phone size={16} />
              112
            </a>
            <a href="sms:112">{t('Open SMS draft', 'SMS ड्राफ्ट')}</a>
          </div>
        </div>
        <div className="syncstrip">
          <span className={'livechip ' + (loaded ? 'active' : '')}>
            {loaded ? t('Workspace synced', 'वर्कस्पेस सिंक') : t('Workspace ready', 'वर्कस्पेस तैयार')}
          </span>
          <small>
            {lastSync ? t('Last refresh', 'अंतिम रीफ़्रेश') + ' ' + new Date(lastSync).toLocaleTimeString() : ''} ·{' '}
            {t('Refresh on changes + every 5 seconds', 'बदलाव और हर 5 सेकंड रीफ़्रेश')}
          </small>
          <button onClick={() => void load()}>{t('Refresh now', 'अब रीफ़्रेश')}</button>
        </div>
        {d.alert && (
          <div className="codered">
            CODE RED · {t('Admin alert — contact staff for instructions', 'एडमिन अलर्ट — स्टाफ से संपर्क करें')}
          </div>
        )}
        {page === 0 ? (
          <>
            <section className="hero">
              <div>
                <div className="demo">
                  <ShieldCheck size={18} />
                  {t('PRIVATE WORKSPACE', 'निजी वर्कस्पेस')}
                </div>
                <h1>{t('Care starts before you arrive.', 'देखभाल आपके पहुँचने से पहले शुरू।')}</h1>
                <p>
                  {t(
                    'Coordinate admission requests, match available facilities, and follow every step.',
                    'प्रवेश अनुरोध, उपलब्ध सुविधाएँ और हर चरण एक ही जगह।',
                  )}
                </p>
                <small>
                  {t(
                    'Pre-launch setup: use non-real patient information until clinical and privacy review is completed.',
                    'पूर्व-लॉन्च सेटअप: समीक्षा पूरी होने तक वास्तविक मरीज़ की जानकारी न दें।',
                  )}
                </small>
              </div>
              <Scene />
            </section>
            <Wizard {...{d, t, hi, mut, busy}} />
          </>
        ) : (
          <section className="staff">
            <h1>
              <Ticket />
              {titles[1]}
            </h1>
            <p>
              {t(
                'Your private requests · names masked · 10-minute pending holds; accepted requests stay active until completion or cancellation.',
                'आपके निजी अनुरोध · नाम छिपे हैं · 10 मिनट सुविधा होल्ड।',
              )}
            </p>
            <details className="ops">
              <summary>
                {t('Care history & ABHA', 'चिकित्सा इतिहास और ABHA')} ·{' '}
                {d.passes.filter(p => p.status === 'complete').length}
              </summary>
              {d.passes
                .filter(p => p.status === 'complete')
                .map(p => (
                  <p key={p.code}>
                    <a href={'#pass-' + p.code}>
                      {p.code} · {d.h[p.i].name}
                    </a>{' '}
                    · {new Date(p.completedAt || p.created || 0).toLocaleDateString()}
                  </p>
                ))}
              <p>
                {t(
                  'ABDM record linking is offline. Manage your ABHA through the official portal.',
                  'ABDM रिकॉर्ड लिंक उपलब्ध नहीं है। आधिकारिक पोर्टल पर ABHA देखें।',
                )}
              </p>
              <a href="https://abha.abdm.gov.in/" rel="noreferrer" target="_blank">
                ABHA ↗
              </a>
            </details>
            {d.passes.map(p => (
              <PassView key={p.code} {...{p, d, t, hi, mut, reveal}} onRetry={() => go(0)} />
            ))}
            {!d.passes.length && (
              <article>
                <h2>{t('No requests yet', 'अभी कोई अनुरोध नहीं')}</h2>
                <button className="primary" onClick={() => go(0)}>
                  {t('Start smart admission', 'स्मार्ट प्रवेश शुरू')}
                </button>
              </article>
            )}
          </section>
        )}
      </main>
      <WhatsAppSupport role="patient" d={d} t={t} lastError={notice} />
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <Footer t={t} onNavigate={go} />
    </>
  )
}
