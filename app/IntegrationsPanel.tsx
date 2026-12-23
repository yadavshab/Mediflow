'use client'
import {useEffect,useState} from 'react'

type StatusResponse = {
  integrations?: {
    whatsapp?: {configured: boolean; webhookVerifyConfigured: boolean; businessPhone: string; endpoint: string}
    twilioOtp?: {configured: boolean; endpoint: string}
    directory?: {googlePlacesConfigured: boolean; openStreetMapFallback: boolean; endpoint: string}
    fhirR4?: {ready: boolean; interopKeyConfigured: boolean; endpoint: string}
    hl7v2?: {ready: boolean; interopKeyConfigured: boolean; endpoint: string}
  }
  telemetry?: {
    totalHospitals: number
    onlineHospitals: number
    freshHospitals: number
    totalIcuAvailable: number
    totalGeneralAvailable: number
    totalOxygenAvailable: number
  }
}

export default function IntegrationsPanel({
  token,
  t,
  refresh,
}: {
  token: string
  t: (e: string, h: string) => string
  refresh: () => void | Promise<void>
}) {
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [hl7Input, setHl7Input] = useState(
    'MSH|^~\\&|HIS|hospital-0|MEDIFLOW|CENTRAL|20261223234500||ORU^R01|MSG-1001|P|2.5\r\nOBX|1|NM|ICU_BEDS||15|beds||||F\r\nOBX|2|NM|OXYGEN_BEDS||30|beds||||F',
  )
  const [output, setOutput] = useState('')
  const [busy, setBusy] = useState(false)

  async function loadStatus() {
    try {
      const r = await fetch('/api/integrations')
      if (r.ok) setStatus((await r.json()) as StatusResponse)
    } catch {
      /* ignore transient fetch errors */
    }
  }

  useEffect(() => {
    let cancelled = false
    fetch('/api/integrations')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!cancelled && data) setStatus(data as StatusResponse)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function previewFhir() {
    setBusy(true)
    setOutput('')
    try {
      const r = await fetch('/api/fhir')
      const json = await r.json()
      setOutput(JSON.stringify(json, null, 2).slice(0, 2400))
    } catch {
      setOutput(t('Failed to fetch FHIR R4 bundle.', 'FHIR R4 डेटा लोड करने में विफल।'))
    } finally {
      setBusy(false)
    }
  }

  async function sendHl7Test() {
    setBusy(true)
    setOutput('')
    try {
      const r = await fetch('/api/hl7', {
        method: 'POST',
        headers: {
          'Content-Type': 'x-application/hl7-v2',
          Authorization: `Bearer ${token}`,
        },
        body: hl7Input,
      })
      const text = await r.text()
      setOutput(text)
      if (r.ok) {
        await refresh()
        await loadStatus()
      }
    } catch {
      setOutput(t('Failed to send HL7 v2 message.', 'HL7 v2 संदेश भेजने में विफल।'))
    } finally {
      setBusy(false)
    }
  }

  const int = status?.integrations
  const tel = status?.telemetry

  return (
    <article className="panel" aria-label={t('Hospital APIs & Interoperability', 'अस्पताल API और इंटरऑपरेबिलिटी')}>
      <h2>{t('Live Hospital APIs · FHIR R4 · HL7 v2 · WhatsApp', 'लाइव अस्पताल API · FHIR R4 · HL7 v2 · WhatsApp')}</h2>
      {tel && (
        <p className="muted">
          {t('Live telemetry:', 'लाइव टेलीमेट्री:')} {tel.onlineHospitals}/{tel.totalHospitals}{' '}
          {t('online', 'ऑनलाइन')} · ICU {tel.totalIcuAvailable} · {t('General', 'सामान्य')}{' '}
          {tel.totalGeneralAvailable} · O2 {tel.totalOxygenAvailable}
        </p>
      )}
      <div className="tiles">
        <article>
          FHIR R4 (<code>/api/fhir</code>)
          <strong>{int?.fhirR4?.ready ? t('Active', 'सक्रिय') : '...'}</strong>
        </article>
        <article>
          HL7 v2 (<code>/api/hl7</code>)
          <strong>{int?.hl7v2?.ready ? t('Active', 'सक्रिय') : '...'}</strong>
        </article>
        <article>
          WhatsApp (<code>/api/whatsapp</code>)
          <strong>{int?.whatsapp?.configured ? t('Connected', 'कनेक्टेड') : t('Env keys needed', 'कुंजी आवश्यक')}</strong>
        </article>
        <article>
          Directory (<code>/api/nearby</code>)
          <strong>{int?.directory?.googlePlacesConfigured ? 'Google + OSM' : 'OSM + Delhi'}</strong>
        </article>
      </div>

      <div className="actions">
        <button type="button" disabled={busy} onClick={() => void previewFhir()}>
          {t('Preview live FHIR R4 bundle', 'लाइव FHIR R4 बंडल देखें')}
        </button>
        <button type="button" disabled={busy} onClick={() => void sendHl7Test()}>
          {t('Send HL7 v2 live sync', 'HL7 v2 लाइव सिंक भेजें')}
        </button>
        <button type="button" disabled={busy} onClick={() => void loadStatus()}>
          {t('Refresh status', 'स्थिति रीफ़्रेश करें')}
        </button>
      </div>

      <label>
        {t('HL7 v2.x ER7 test payload (MSH-4 = hospital-0..7 or hospital name)', 'HL7 v2.x ER7 टेस्ट पेलोड')}
        <textarea
          rows={4}
          value={hl7Input}
          onChange={e => setHl7Input(e.target.value)}
          spellCheck={false}
        />
      </label>

      {output && (
        <pre style={{maxHeight: 260, overflow: 'auto', fontSize: 12}}>{output}</pre>
      )}
    </article>
  )
}
