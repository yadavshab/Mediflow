'use client'
import {Suspense,useEffect,useState} from 'react'
import {useSearchParams} from 'next/navigation'
import Link from 'next/link'
import {CheckCircle2,ArrowRightLeft,ShieldCheck,AlertTriangle} from 'lucide-react'

type ErCard = {
  code: string
  i: number
  hospitalName: string
  status: string
  until: number
  aiScore?: number
  parallelGroup?: string
  sbar: {S: string; B: string; A: string; R: string}
}

function ErContent() {
  const q = useSearchParams()
  const code = q.get('code') || ''
  const i = Number(q.get('i') || '-1')
  const exp = Number(q.get('exp') || '0')
  const sig = q.get('sig') || ''
  const [card, setCard] = useState<ErCard | null>(null)
  const [err, setErr] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)

  const [now, setNow] = useState(() => Date.now())
  const missingParams = !code || !sig

  useEffect(() => {
    const k = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(k)
  }, [])

  useEffect(() => {
    if (missingParams) return
    fetch(`/api/er?code=${encodeURIComponent(code)}&i=${i}&exp=${exp}&sig=${encodeURIComponent(sig)}`, {cache: 'no-store'})
      .then(async r => {
        const d = (await r.json()) as ErCard & {error?: string}
        if (!r.ok) throw Error(d.error || 'Link expired or invalid.')
        setCard(d)
      })
      .catch(e => setErr(e instanceof Error ? e.message : 'Unable to load link.'))
  }, [code, i, exp, sig, missingParams])

  async function act(action: 'accept' | 'refer') {
    setBusy(true)
    setErr('')
    try {
      const r = await fetch('/api/er', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'x-mediflow': '1'},
        body: JSON.stringify({op: 'decide', code, i, exp, sig, action}),
      })
      const d = (await r.json()) as {ok?: boolean; status?: string; error?: string}
      if (!r.ok) throw Error(d.error || 'Action failed.')
      setDone(action === 'accept' ? 'Case Accepted — Coordination Pass unlocked for patient.' : 'Forwarded — Next best AI hospital notified.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Action failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="authwrap">
      <article className="authcard">
        <div className="line">
          <span className="aibadge">
            <ShieldCheck size={14} /> 1-Tap ER Decision
          </span>
          {card?.aiScore && <span className="aibadge">{card.aiScore}% AI Match</span>}
        </div>
        <h1 style={{fontSize: '1.75rem', marginTop: 12}}>{card?.hospitalName || 'MediFlow ER Handover'}</h1>
        <p>
          Pass: <b>{code}</b> {card?.parallelGroup ? '· 60s Parallel Race (First Accept Wins)' : ''}
        </p>

        {(missingParams ? 'Missing ER magic link parameters.' : err) && (
          <div className="warning" role="alert">
            <AlertTriangle size={16} /> {missingParams ? 'Missing ER magic link parameters.' : err}
          </div>
        )}
        {done && (
          <div className="keydisplay" role="status">
            <b>{done}</b>
          </div>
        )}

        {card && !done && (
          <>
            <div className="toolpanel">
              <h3>SBAR Clinical Handover</h3>
              <p><b>S:</b> {card.sbar.S}</p>
              <p><b>B:</b> {card.sbar.B}</p>
              <p><b>A:</b> {card.sbar.A}</p>
              <p><b>R:</b> {card.sbar.R}</p>
            </div>
            {card.status === 'pending' && card.until > now ? (
              <div className="actions">
                <button type="button" className="primary" disabled={busy} onClick={() => void act('accept')}>
                  <CheckCircle2 size={18} /> Accept Case &amp; Reserve Bed
                </button>
                <button type="button" disabled={busy} onClick={() => void act('refer')}>
                  <ArrowRightLeft size={18} /> No Bed · Forward Next
                </button>
              </div>
            ) : (
              <div className="warning" role="alert">
                This request is no longer pending (Status: {card.status}).
              </div>
            )}
          </>
        )}
        <small style={{marginTop: 16}}>
          <Link href="/hospital">Open Full Hospital Reception Portal →</Link>
        </small>
      </article>
    </main>
  )
}

export default function ErPage() {
  return (
    <Suspense fallback={<main className="authwrap"><article className="authcard"><p>Loading ER handover…</p></article></main>}>
      <ErContent />
    </Suspense>
  )
}
