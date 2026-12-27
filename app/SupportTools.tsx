'use client'
import {useEffect,useState} from 'react'
import {History,MessageCircle,Database,X,AlertTriangle,Send,CheckCircle2} from 'lucide-react'
import type {T} from './CareTools'
import type {Data} from './data'

export type IssueRecord = {
  id: string
  at: number
  role: 'patient' | 'hospital' | 'admin' | 'driver'
  category: string
  message: string
  viaWhatsApp: boolean
}

const STORAGE_KEY = 'mediflow-issue-history-v1'

function loadIssues(): IssueRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? (parsed as IssueRecord[]).slice(0, 40) : []
  } catch {
    return []
  }
}

function saveIssue(entry: IssueRecord): IssueRecord[] {
  const next = [entry, ...loadIssues()].slice(0, 40)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore storage quota */
  }
  return next
}

export function WhatsAppSupport({
  role,
  d,
  t,
  lastError,
}: {
  role: 'patient' | 'hospital' | 'admin' | 'driver'
  d: Data
  t: T
  lastError?: string
}) {
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState('Sync / App Issue')
  const [msg, setMsg] = useState('')
  const [issues, setIssues] = useState<IssueRecord[]>([])

  useEffect(() => {
    const timer = setTimeout(() => setIssues(loadIssues()), 0)
    return () => clearTimeout(timer)
  }, [])

  function logAndSend(openWhatsApp: boolean) {
    const text = (msg.trim() || lastError || t('General support request', 'सामान्य सहायता अनुरोध')).slice(0, 400)
    const entry: IssueRecord = {
      id: 'ISS-' + Date.now().toString(36).toUpperCase(),
      at: Date.now(),
      role,
      category,
      message: text,
      viaWhatsApp: openWhatsApp,
    }
    setIssues(saveIssue(entry))
    setMsg('')
    if (openWhatsApp) {
      const waBody = [
        `MediFlow Support (${role.toUpperCase()})`,
        `Issue ID: ${entry.id}`,
        `Category: ${category}`,
        `Details: ${text}`,
        `Time: ${new Date(entry.at).toLocaleString('en-IN')}`,
      ].join('\n')
      window.open('https://wa.me/918395972715?text=' + encodeURIComponent(waBody), '_blank', 'noopener,noreferrer')
    }
  }

  const savedPasses = d.passes.length
  const onlineHospitals = d.h.filter(h => h.name && h.on).length
  const roleIssues = issues.filter(x => role === 'admin' || x.role === role)

  return (
    <>
      <section className="supportbar" aria-label={t('Saved Info & Issue History', 'सहेजी गई जानकारी और समस्या इतिहास')}>
        <details className="ops">
          <summary>
            <Database size={16} /> {t('Saved info & issue history', 'सहेजी गई जानकारी और इतिहास')} ·{' '}
            {savedPasses} {t('requests', 'अनुरोध')} · {roleIssues.length} {t('issues', 'समस्याएँ')}
          </summary>
          <div className="savedgrid">
            <div>
              <strong>{t('Saved Workspace Summary', 'सहेजा गया सारांश')}</strong>
              <p>
                {t('Active hospitals', 'सक्रिय अस्पताल')}: {onlineHospitals} / {d.h.filter(h => h.name).length}
              </p>
              <p>
                {t('Saved requests', 'सहेजे गए अनुरोध')}: {savedPasses} ({d.passes.filter(p => p.status === 'complete').length}{' '}
                {t('completed', 'पूर्ण')})
              </p>
              <p>{t('Encryption: 256-bit AES-GCM · TLS 1.3', 'एन्क्रिप्शन: 256-बिट AES-GCM · TLS 1.3')}</p>
            </div>
            <div>
              <strong>
                <History size={15} /> {t('Recent Issue History', 'हाल की समस्या इतिहास')}
              </strong>
              {!roleIssues.length ? (
                <p>{t('No issues logged yet.', 'अभी कोई समस्या दर्ज नहीं है।')}</p>
              ) : (
                <div className="issuelist">
                  {roleIssues.slice(0, 6).map(item => (
                    <div key={item.id} className="line">
                      <span>
                        <b>{item.id}</b> · {item.category}: {item.message}
                      </span>
                      <small>{new Date(item.at).toLocaleString()}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {role === 'admin' && d.log.length > 0 && (
            <div className="issuelist" style={{marginTop: 10}}>
              <strong>{t('Recent System & Hospital Sync Log', 'सिस्टम और अस्पताल सिंक लॉग')}</strong>
              {d.log.slice(0, 8).map((l, idx) => (
                <div key={idx} className="line">
                  <span>
                    {l.action} · {d.h[l.i]?.name || 'MediFlow'}
                  </span>
                  <small>{new Date(l.at).toLocaleString()}</small>
                </div>
              ))}
            </div>
          )}
        </details>
      </section>

      <div className="helpfloat">
        <button type="button" className="wa" onClick={() => setOpen(true)}>
          <MessageCircle size={19} />
          {t('WhatsApp / Issue', 'WhatsApp / समस्या')}
        </button>
      </div>

      {open && (
        <div className="overlay" onClick={() => setOpen(false)}>
          <section
            className="modalcard wa-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('WhatsApp & Issue Support', 'WhatsApp और समस्या सहायता')}
            onClick={e => e.stopPropagation()}
          >
            <div className="line">
              <h2>
                <MessageCircle size={20} /> {t('WhatsApp & Issue Support', 'WhatsApp और समस्या सहायता')}
              </h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p>
              {t(
                'Facing an issue or urgent delay? Log it to your history and send directly on WhatsApp.',
                'कोई समस्या या देरी हो रही है? इतिहास में सहेजें और सीधे WhatsApp पर भेजें।',
              )}
            </p>
            {lastError && (
              <div className="warning">
                <AlertTriangle size={15} /> {t('Latest alert:', 'अंतिम चेतावनी:')} {lastError}
              </div>
            )}
            <label>
              {t('Issue category', 'समस्या श्रेणी')}
              <select value={category} onChange={e => setCategory(e.target.value)}>
                <option value="Sync / App Issue">{t('Sync / App Issue', 'सिंक / ऐप समस्या')}</option>
                <option value="Bed / Hospital Delay">{t('Bed / Hospital Delay', 'बेड / अस्पताल देरी')}</option>
                <option value="Pass / Photo / GPS">{t('Pass / Photo / GPS', 'पास / फोटो / GPS')}</option>
                <option value="Access / Verification">{t('Access / Verification', 'एक्सेस / सत्यापन')}</option>
                <option value="Emergency Escalation">{t('Emergency Escalation', 'आपातकालीन सहायता')}</option>
              </select>
            </label>
            <label>
              {t('Describe the issue', 'समस्या लिखें')}
              <textarea
                rows={3}
                maxLength={400}
                value={msg}
                onChange={e => setMsg(e.target.value)}
                placeholder={t('Write pass code, hospital name, or issue details…', 'पास कोड, अस्पताल का नाम या समस्या लिखें…')}
              />
            </label>
            <div className="actions">
              <button type="button" className="wa-send" onClick={() => logAndSend(true)}>
                <Send size={16} /> {t('Open WhatsApp & Save', 'WhatsApp खोलें और सहेजें')}
              </button>
              <button type="button" onClick={() => logAndSend(false)}>
                <CheckCircle2 size={16} /> {t('Save to History Only', 'केवल इतिहास में सहेजें')}
              </button>
            </div>
            {roleIssues.length > 0 && (
              <div className="issuelist" style={{marginTop: 12}}>
                <strong>{t('Saved Issue History', 'सहेजा गया समस्या इतिहास')}</strong>
                {roleIssues.slice(0, 4).map(item => (
                  <div key={item.id} className="line">
                    <span>
                      <b>{item.id}</b> · {item.message}
                    </span>
                    <small>{new Date(item.at).toLocaleTimeString()}</small>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
