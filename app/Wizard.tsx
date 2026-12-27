'use client'
import {PhoneVerify} from './PhoneVerify'
import {useState} from 'react'
import {HeartPulse,Stethoscope,CheckCircle,ArrowRight,ArrowLeft,Ambulance} from 'lucide-react'
import {categories,severity,severityHi,hasReportedSpecialty} from './categories'
import {type Data} from './data'
import {CameraTool,WatchTool,VoiceTool,speakText,type T} from './CareTools'
import {useLiveLocation} from './NearbyDirectory'
import {activeBedTypes,activeSpecialityIds,bedLabel,isIntlPhone,specialities,type BedKey} from './inventory'
import {DEFAULT_RESPONSE_SLA_MS,inferDiseaseTriage,rankHospitalsForCase} from './triage'

export default function Wizard({
  d,
  t,
  hi,
  mut,
  busy,
}: {
  d: Data
  t: T
  hi: boolean
  mut: (b: Record<string, unknown>) => Promise<unknown>
  busy: boolean
}) {
  const [step, S] = useState(0)
  const [cat, C] = useState(-1)
  const [sub, U] = useState(-1)
  const [sev, V] = useState(0)
  const [bed, B] = useState('general')
  const [oxygen, O] = useState(false)
  const [vent, W] = useState(false)
  const [bank, K] = useState(false)
  const [ambulance, A] = useState(false)
  const [name, P] = useState('')
  const [blood, G] = useState('—')
  const [allergy, L] = useState('unknown')
  const [hospital, H] = useState(-1)
  const [consent, X] = useState(true)
  const [phone, Phone] = useState('')
  const [photoCaptured, Photo] = useState(false)
  const [photoData, PhotoData] = useState('')
  const [photoSkip, Skip] = useState(false)
  const [verified, Verified] = useState('')
  const [waConsent, WA] = useState(false)
  const [autoSwitch, AutoSwitch] = useState(true)
  const [slaMs, SlaMs] = useState(DEFAULT_RESPONSE_SLA_MS)
  const [parallel, Parallel] = useState(true)
  const [preferAffordable, PreferAffordable] = useState(false)
  const [sbarNote, SbarNote] = useState('')
  const [aiReasoning, AiReasoning] = useState('')
  const geo = useLiveLocation(true, true)

  const steps = [
    t('Medical category', 'चिकित्सा श्रेणी'),
    t('Details & resources', 'विवरण और सुविधाएँ'),
    t('Patient details', 'मरीज़ का विवरण'),
    t('Select hospital', 'अस्पताल चुनें'),
    t('Confirm request', 'अनुरोध कन्फर्म करें'),
  ]
  const ch = categories[cat]
  const rankedHospitals = rankHospitalsForCase(d, {
    cat,
    sub: sub >= 0 ? sub : undefined,
    sev,
    bed,
    oxygen,
    vent,
    bank,
    ambulance,
    preferAffordable,
    pos: geo.pos,
  })
  const hospitals = rankedHospitals.map(r => r.hospital)
  const topAiHospital = cat >= 0 ? rankedHospitals[0] : undefined
  const selectedRanked = rankedHospitals.find(r => r.hospital.i === hospital)
  const fallbackRanked = rankedHospitals.find(r => r.hospital.i !== hospital)

  const nameValid = name.trim().length >= 2 && name.length <= 80 && /^[\p{L}\p{M} .'-]+$/u.test(name.trim())
  const normalizedPhone = phone.replace(/[ ()-]/g, '')
  const phoneValid =
    (!phone || /^\+?[0-9]{7,15}$/.test(normalizedPhone)) && (!waConsent || isIntlPhone(normalizedPhone))
  const valid = [
    cat >= 0,
    sub >= 0,
    nameValid && phoneValid && (photoCaptured || photoSkip),
    hospitals.some(h => h.i === hospital),
    consent && hospitals.some(h => h.i === hospital) && nameValid,
  ][step]

  const resources = [
    bed === 'icu' ? 'ICU' : bed === 'general' ? t('General bed', 'सामान्य बेड') : bedLabel(bed, hi) || null,
    oxygen ? t('Oxygen', 'ऑक्सीजन') : null,
    vent ? t('Ventilator', 'वेंटिलेटर') : null,
    bank ? t('Blood bank', 'ब्लड बैंक') : null,
    ambulance ? t('Ambulance', 'एम्बुलेंस') : null,
  ].filter(Boolean)

  function matchIssue(text: string, speak: boolean) {
    SbarNote(text.slice(0, 240))
    const guess = inferDiseaseTriage(text)
    if (!guess) return
    C(guess.cat)
    U(guess.sub ?? 0)
    H(-1)
    AiReasoning(hi ? guess.reasoningHi : guess.reasoningEn)
    const matchedSev = guess.sev ?? sev
    if (guess.sev !== undefined) {
      V(guess.sev)
      if (guess.sev === 3) Parallel(true)
    }
    if (guess.bed) B(guess.bed)
    if (guess.oxygen) O(true)
    if (guess.vent) W(true)
    if (guess.bank) K(true)
    if (guess.ambulance) A(true)
    if (speak) {
      const label = `${categories[guess.cat]?.[hi ? 1 : 0]} · ${(hi ? severityHi : severity)[matchedSev]}`
      speakText(label)
    }
  }

  function applyVoice(text: string) {
    matchIssue(text, true)
  }

  async function submit() {
    if (!valid || busy) return
    await mut({
      op: 'book',
      i: hospital,
      name: name.trim(),
      phone: normalizedPhone || undefined,
      whatsappConsent: waConsent,
      bedType: activeBedTypes.some(x => x[0] === bed) ? (bed as BedKey) : undefined,
      photoCaptured,
      photoData: photoData || undefined,
      blood,
      allergy,
      category: cat,
      sub,
      severity: sev,
      icu: bed === 'icu',
      general: bed === 'general',
      oxygen,
      vent,
      bank,
      ambulance,
      autoSwitch,
      slaMs,
      parallel,
      preferAffordable,
      sbarNote: sbarNote || undefined,
      aiScore: selectedRanked?.score,
      consent: true,
    })
  }

  async function quickSos() {
    if (busy || !nameValid || !phoneValid) return
    const targetCat = cat >= 0 ? cat : 0
    const targetSub = sub >= 0 ? sub : 0
    const best =
      rankHospitalsForCase(d, {
        cat: targetCat,
        sub: targetSub,
        sev: 3,
        bed: 'icu',
        oxygen: true,
        preferAffordable,
        pos: geo.pos,
      })[0] || rankHospitalsForCase(d, {cat: targetCat, sev: 3, bed: 'general', preferAffordable, pos: geo.pos})[0]
    if (!best) return
    await mut({
      op: 'book',
      i: best.hospital.i,
      name: name.trim(),
      phone: normalizedPhone || undefined,
      photoCaptured: false,
      blood,
      allergy,
      category: targetCat,
      sub: targetSub,
      severity: 3,
      icu: best.hospital.beds > 0,
      general: best.hospital.beds <= 0,
      oxygen: best.hospital.oxygen > 0,
      vent: false,
      bank: false,
      ambulance: true,
      autoSwitch: true,
      slaMs: 60000,
      parallel: true,
      preferAffordable,
      sbarNote: sbarNote || undefined,
      aiScore: best.score,
      consent: true,
    })
  }

  return (
    <section className="wizard">
      <div className="wizardsteps">
        {steps.map((s, i) => (
          <button
            type="button"
            key={i}
            disabled={i > step}
            className={i === step ? 'current' : i < step ? 'done' : ''}
            onClick={() => S(i)}
          >
            <span>{i < step ? '✓' : i + 1}</span>
            {s}
          </button>
        ))}
      </div>
      <article className="wizardbody">
        <div className="wizardhead">
          <div className="demo">
            {t('STEP', 'चरण')} {step + 1} / 5
          </div>
          <h2>{steps[step]}</h2>
        </div>

        {step === 0 && (
          <>
            <div className="sosbox">
              <div className="line">
                <b>{t('AI Instant Dispatch · Auto-Suggest & Ping 4–5 Hospitals', 'AI तुरंत SOS · अपने-आप 4–5 अस्पतालों को अनुरोध भेजें')}</b>
                <span className="tag warn">{t('Siren Alert + 60s Race', 'सायरन अलर्ट + 60s रेस')}</span>
              </div>
              <small>
                {t(
                  'Describe your issue or pick an emergency below — AI automatically ranks the top 4–5 matching hospitals and dispatches to all of them at once.',
                  'समस्या लिखें या चुनें — AI तुरंत शीर्ष 4–5 उपयुक्त अस्पताल चुनकर सभी को एक साथ अनुरोध व सायरन अलर्ट भेजेगा।',
                )}
              </small>
              <input
                className="patientinput"
                value={sbarNote}
                maxLength={240}
                onChange={e => matchIssue(e.target.value, false)}
                placeholder={t(
                  'Type patient issue (e.g. Chest pain ICU, Road accident bleeding, Snake bite, Kidney dialysis…)',
                  'मरीज़ की समस्या लिखें (जैसे: सीने में दर्द ICU, एक्सीडेंट, सांस की तकलीफ, सांप काटना…)',
                )}
              />
              <div className="choices">
                {[
                  [0, 1, t('Heart / Chest', 'हृदय / सीने में दर्द')],
                  [2, 0, t('Accident / Bleeding', 'दुर्घटना / रक्तस्राव')],
                  [1, 0, t('Stroke / Unconscious', 'स्ट्रोक / बेहोशी')],
                  [3, 1, t('Breathing Distress', 'सांस की तकलीफ')],
                  [4, 2, t('Child Emergency', 'बाल आपात स्थिति')],
                ].map(([cIdx, sIdx, label]) => (
                  <button
                    type="button"
                    key={String(cIdx)}
                    className={cat === Number(cIdx) ? 'selected' : ''}
                    onClick={() => {
                      C(Number(cIdx))
                      U(Number(sIdx))
                      V(3)
                      B('icu')
                      O(true)
                      H(-1)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="formgrid" style={{margin: '6px 0'}}>
                <input
                  className="patientinput"
                  value={name}
                  onChange={e => P(e.target.value)}
                  maxLength={80}
                  placeholder={t('Patient name (required for SOS)', 'मरीज़ का नाम (SOS के लिए ज़रूरी)')}
                />
                <input
                  type="tel"
                  inputMode="tel"
                  className="patientinput"
                  value={phone}
                  maxLength={22}
                  onChange={e => Phone(e.target.value)}
                  placeholder={t('Phone optional (+91…)', 'फ़ोन वैकल्पिक (+91…)')}
                />
                <button
                  type="button"
                  className="call"
                  disabled={busy || !nameValid || !phoneValid}
                  onClick={() => void quickSos()}
                >
                  {t(`Send SOS to Top ${Math.min(5, Math.max(1, rankedHospitals.length))} AI Hospitals`, `शीर्ष ${Math.min(5, Math.max(1, rankedHospitals.length))} AI अस्पतालों को भेजें`)} <ArrowRight size={17} />
                </button>
              </div>
              <label className="consent" style={{margin: '4px 0 0'}}>
                <input
                  type="checkbox"
                  checked={preferAffordable}
                  onChange={e => PreferAffordable(e.target.checked)}
                />
                {t('Prioritize Govt / PM-JAY / low-cost hospitals', 'सरकारी / PM-JAY / किफ़ायती अस्पतालों को प्राथमिकता दें')}
              </label>
              {cat >= 0 && rankedHospitals.length > 0 && (
                <div className="altlist" style={{marginTop: 6}}>
                  <small>
                    <b>
                      {t('AI Auto-Suggested Hospitals Ready for Broadcast', 'AI द्वारा चुने गए शीर्ष अस्पताल')}{' '}
                      ({Math.min(5, rankedHospitals.length)}):
                    </b>
                  </small>
                  {rankedHospitals.slice(0, 5).map((r, idx) => (
                    <div className="altitem" key={r.hospital.i}>
                      <div>
                        <b>
                          #{idx + 1} {r.hospital.name}
                        </b>{' '}
                        <span className="aibadge">{r.score}%</span>
                        <br />
                        <small>{(hi ? r.reasonsHi : r.reasonsEn).join(' · ') || r.hospital.address}</small>
                      </div>
                      <small>
                        ICU {r.hospital.beds} · O₂ {r.hospital.oxygen}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {aiReasoning && (
              <div className="aimatch" role="status">
                <span className="aibadge">{t('AI Clinical Reasoning', 'AI नैदानिक कारण')}</span>
                <small>{aiReasoning}</small>
              </div>
            )}
            <p>{t('Or step through full details below. This is not a diagnosis.', 'या नीचे पूरा विवरण चुनें। यह निदान नहीं है।')}</p>
            <div className="categorygrid">
              {categories.map((c, i) => (
                <button
                  className={cat === i ? 'selected' : ''}
                  key={i}
                  onClick={() => {
                    C(i)
                    U(-1)
                    H(-1)
                  }}
                >
                  <span className="categoryicon">
                    {i === 0 ? <HeartPulse /> : i === 2 ? <Ambulance /> : <Stethoscope />}
                  </span>
                  <b>{c[hi ? 1 : 0]}</b>
                  {cat === i && <CheckCircle size={19} />}
                </button>
              ))}
            </div>
            <VoiceTool
              t={t}
              onTranscript={applyVoice}
              matchedLabel={
                cat >= 0
                  ? `${t('Selected', 'चयनित')}: ${categories[cat]?.[hi ? 1 : 0]} · ${(hi ? severityHi : severity)[sev]}${topAiHospital ? ` · ${t('AI #1 Match', 'AI #1 सुझाव')}: ${topAiHospital.hospital.name} (${topAiHospital.score}%)` : ''}`
                  : undefined
              }
            />
          </>
        )}

        {step === 1 && (
          <>
            <h3>{ch?.[hi ? 1 : 0]}</h3>
            <div className="choices">
              {ch?.[hi ? 3 : 2].map((s, i) => (
                <button
                  key={s}
                  className={sub === i ? 'selected' : ''}
                  onClick={() => {
                    U(i)
                    H(-1)
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            <h3>{t('Reported severity (not assessed)', 'बताई गई गंभीरता (मूल्यांकन नहीं)')}</h3>
            <div className="choices">
              {(hi ? severityHi : severity).map((s, i) => (
                <button key={s} className={sev === i ? 'selected' : ''} onClick={() => V(i)}>
                  {s}
                </button>
              ))}
            </div>
            <h3>{t('Bed requirements', 'बेड की जरूरत')}</h3>
            <div className="choices">
              {[
                ['general', t('General bed', 'सामान्य बेड')],
                ['icu', 'ICU'],
                ['none', t('No bed requested', 'बेड नहीं चाहिए')],
                ...activeBedTypes.map(x => [x[0], x[hi ? 2 : 1]]),
              ].map(([v, label]) => (
                <button
                  key={v}
                  className={bed === v ? 'selected' : ''}
                  onClick={() => {
                    B(v)
                    H(-1)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <h3>{t('Additional requirements', 'अतिरिक्त सुविधाएँ')}</h3>
            <div className="choices">
              {(
                [
                  [oxygen, O, t('Oxygen cylinder', 'ऑक्सीजन सिलेंडर')],
                  [vent, W, t('Ventilator', 'वेंटिलेटर')],
                  [bank, K, t('Blood bank', 'ब्लड बैंक')],
                  [ambulance, A, t('Ambulance', 'एम्बुलेंस')],
                ] as [boolean, (v: boolean) => void, string][]
              ).map(([v, set, label]) => (
                <button
                  key={label}
                  className={v ? 'selected' : ''}
                  onClick={() => {
                    set(!v)
                    H(-1)
                  }}
                >
                  {v ? '✓ ' : ''}
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="toolgrid">
              <div>
                <CameraTool
                  t={t}
                  onCapture={(x, dataUrl) => {
                    Photo(x)
                    PhotoData(dataUrl || '')
                    if (x) Skip(false)
                  }}
                />
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={photoSkip}
                    onChange={e => {
                      Skip(e.target.checked)
                      if (e.target.checked) {
                        Photo(false)
                        PhotoData('')
                      }
                    }}
                  />
                  {t(
                    'Continue without photo if unavailable or urgent',
                    'कैमरा उपलब्ध नहीं या आपात स्थिति में फोटो के बिना आगे बढ़ें',
                  )}
                </label>
                <small>
                  {photoCaptured
                    ? t(
                        'Photo attached and encrypted for your pass and hospital reception.',
                        'फोटो एन्क्रिप्ट होकर पास और अस्पताल रिसेप्शन से जुड़ गई है।',
                      )
                    : t('Capture or choose to skip before continuing.', 'आगे बढ़ने से पहले फोटो लें या छोड़ें।')}
                </small>
              </div>
              <WatchTool t={t} />
            </div>
            <p>
              {t(
                'Patient name is sensitive personal information. It is encrypted in storage and masked in request lists.',
                'मरीज़ का नाम संवेदनशील जानकारी है। यह स्टोरेज में एन्क्रिप्टेड और सूची में छिपी रहती है।',
              )}
            </p>
            <div className="formgrid">
              <label>
                {t('Patient full name', 'मरीज़ का पूरा नाम')} <span className="piitag">PII</span>
                <input
                  className="patientinput"
                  value={name}
                  onChange={e => P(e.target.value)}
                  maxLength={80}
                  placeholder={t('Enter full name', 'पूरा नाम लिखें')}
                  autoComplete="off"
                  required
                />
              </label>
              <label>
                {t('Patient phone number', 'मरीज़ का फोन नंबर')} <span className="piitag">PII</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  className="patientinput"
                  placeholder="+91 00000 00000"
                  value={phone}
                  maxLength={22}
                  onChange={e => {
                    Verified('')
                    WA(false)
                    Phone(e.target.value)
                  }}
                />
              </label>
              <PhoneVerify phone={normalizedPhone} hi={hi} onVerified={Verified} />
              <label>
                {t('Blood group', 'रक्त समूह')}
                <select value={blood} onChange={e => G(e.target.value)}>
                  {['—', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('Allergy', 'एलर्जी')}
                <select value={allergy} onChange={e => L(e.target.value)}>
                  <option value="unknown">{t('Unknown', 'अज्ञात')}</option>
                  <option value="none">{t('None', 'नहीं')}</option>
                  <option value="reported">{t('Reported allergy', 'एलर्जी बताई गई')}</option>
                </select>
              </label>
            </div>
            <label className="consent">
              <input
                type="checkbox"
                disabled={!isIntlPhone(normalizedPhone)}
                checked={waConsent}
                onChange={e => WA(e.target.checked)}
              />
              {t(
                'Send completion details to my WhatsApp number (+91…).',
                'मेरे WhatsApp नंबर पर पूर्णता विवरण भेजें (+91 से नंबर लिखें)।',
              )}
            </label>
          </>
        )}

        {step === 3 && (
          <>
            <h3>
              {t('AI-recommended hospitals for this condition — tap any hospital to select immediately', 'इस बीमारी के लिए AI-सुझावित अस्पताल — तुरंत चुनने के लिए टैप करें')} ({rankedHospitals.length})
            </h3>
            {topAiHospital && (
              <div className="aimatch">
                <div className="line">
                  <span className="aibadge">
                    ★ {t('AI #1 Best Match', 'AI #1 सर्वश्रेष्ठ')} · {topAiHospital.score}%
                  </span>
                  <small>{ch?.[hi ? 1 : 0]}</small>
                </div>
                <b>{topAiHospital.hospital.name}</b>
                <small>
                  {(hi ? topAiHospital.reasonsHi : topAiHospital.reasonsEn).join(' · ') || topAiHospital.hospital.address}
                </small>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    H(topAiHospital.hospital.i)
                    S(4)
                  }}
                >
                  {t('Select AI Best Match', 'AI सर्वश्रेष्ठ अस्पताल चुनें')} <ArrowRight size={17} />
                </button>
              </div>
            )}
            <div className="registeredlist">
              {rankedHospitals.map((r, rankIdx) => {
                const h = r.hospital
                return (
                  <button
                    type="button"
                    key={h.i}
                    className={'hospitalchoice ' + (hospital === h.i ? 'selected' : '')}
                    onClick={() => {
                      H(h.i)
                      S(4)
                    }}
                  >
                    <span className="aibadge">
                      #{rankIdx + 1} · {r.score}% {t('AI Match', 'AI मिलान')}
                    </span>
                    <b>{h.name}</b>
                    <small>{h.address}</small>
                    {r.distanceKm !== null && (
                      <small>
                        {r.distanceKm.toFixed(1)} km · {t('distance', 'दूरी')}
                      </small>
                    )}
                    {(hi ? r.reasonsHi : r.reasonsEn).length > 0 && (
                      <small>{(hi ? r.reasonsHi : r.reasonsEn).join(' · ')}</small>
                    )}
                    <strong>
                      {t('ICU rate', 'आईसीयू दर')}:{' '}
                      {h.rate ? '₹' + h.rate.toLocaleString('en-IN') + '/day' : t('Not reported', 'नहीं बताई')} ·{' '}
                      {t('General', 'सामान्य')}:{' '}
                      {h.generalRate
                        ? '₹' + h.generalRate.toLocaleString('en-IN') + '/day'
                        : t('Not reported', 'नहीं बताई')}
                    </strong>
                    <small>
                      {hasReportedSpecialty(h.spec, cat)
                        ? t('Matching specialty available', 'उपयुक्त विशेषज्ञता उपलब्ध')
                        : t('General emergency intake', 'सामान्य आपात सेवा')}
                    </small>
                    <small>
                      {h.spec
                        .filter(j => activeSpecialityIds.includes(j))
                        .map(j => (hi ? specialities[j]?.[1] : specialities[j]?.[0]))
                        .filter(Boolean)
                        .slice(0, 4)
                        .join(', ')}
                    </small>
                    {bedLabel(bed, hi) && (
                      <strong>
                        {bedLabel(bed, hi)}: {h.extraBeds[bed] || 0}
                      </strong>
                    )}
                    <span>
                      ICU {h.beds} · {t('General', 'सामान्य')} {h.general} · O₂ {h.oxygen} ·{' '}
                      {t('Blood bank', 'ब्लड बैंक')} {h.bloodBank ? '✓' : '—'}
                    </span>
                  </button>
                )
              })}
              {!rankedHospitals.length && (
                <div className="toolpanel">
                  <h3>{t('No hospital matches selected filters', 'चुने गए फ़िल्टर से कोई अस्पताल नहीं मिला')}</h3>
                  <p>
                    {t(
                      'Tap Back and adjust bed or equipment requirements to see available hospitals.',
                      'उपलब्ध अस्पताल देखने के लिए पीछे जाकर बेड या सुविधा बदलें।',
                    )}
                  </p>
                </div>
              )}
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div className="reviewgrid">
              <div>
                <small>{steps[0]}</small>
                <h3>{ch?.[hi ? 1 : 0]}</h3>
                <p>{ch?.[hi ? 3 : 2][sub]}</p>
              </div>
              <div>
                <small>{t('Severity / resources', 'गंभीरता / सुविधाएँ')}</small>
                <h3>{(hi ? severityHi : severity)[sev]}</h3>
                <p>{resources.join(' · ') || t('None', 'कोई नहीं')}</p>
              </div>
              <div>
                <small>{steps[2]}</small>
                <h3>
                  {name.trim().slice(0, 1)}•••• <span className="piitag">PII</span>
                </h3>
                <p>
                  {blood} · {allergy}
                </p>
                {phone && (
                  <p>
                    ••••{normalizedPhone.slice(-4)} <span className="piitag">PII</span>
                  </p>
                )}
                <p>{photoCaptured ? t('Photo attached', 'फोटो जुड़ी है') : t('Photo skipped', 'फोटो छोड़ी गई')}</p>
              </div>
              <div>
                <small>{steps[3]}</small>
                <h3>{d.h[hospital]?.name}</h3>
                <p>{d.h[hospital]?.address}</p>
                {selectedRanked && (
                  <small className="aibadge">
                    {selectedRanked.score}% {t('AI Match', 'AI मिलान')}
                  </small>
                )}
              </div>
            </div>
            <div className="toolpanel">
              <h3>{t('AI auto-fallback & critical race', 'AI ऑटो-विकल्प और आपात रेस')}</h3>
              <label className="consent">
                <input type="checkbox" checked={parallel} onChange={e => Parallel(e.target.checked)} />
                {t(
                  'AI Multi-Hospital Broadcast (ping Top 4–5 AI hospitals simultaneously; first accept locks pass)',
                  'AI बहु-अस्पताल ब्रॉडकास्ट (शीर्ष 4–5 AI अस्पतालों को एक साथ भेजें; पहला स्वीकार करने वाला लॉक होगा)',
                )}
              </label>
              <label className="consent">
                <input type="checkbox" checked={autoSwitch} onChange={e => AutoSwitch(e.target.checked)} />
                {t(
                  'Automatically search & forward my request to the next best hospital if not accepted within:',
                  'निर्धारित समय में स्वीकृति न मिलने पर अगले सर्वश्रेष्ठ अस्पताल को स्वतः अनुरोध भेजें:',
                )}
              </label>
              <div className="choices">
                {[
                  [60000, t('1 min (Race)', '1 मिनट')],
                  [120000, t('2 min', '2 मिनट')],
                  [150000, t('2.5 min (Recommended)', '2.5 मिनट (सुझावित)')],
                  [180000, t('3 min', '3 मिनट')],
                ].map(([ms, label]) => (
                  <button
                    type="button"
                    key={ms}
                    className={slaMs === ms ? 'selected' : ''}
                    onClick={() => SlaMs(Number(ms))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {fallbackRanked && (
                <small>
                  {t('Next best hospital in AI queue', 'AI सूची में अगला सर्वश्रेष्ठ अस्पताल')}:{' '}
                  <b>{fallbackRanked.hospital.name}</b> ({fallbackRanked.score}%)
                </small>
              )}
            </div>
            <label className="consent">
              <input type="checkbox" checked={consent} onChange={e => X(e.target.checked)} />
              {t(
                'Confirm sending encrypted request to this hospital.',
                'इस अस्पताल को एन्क्रिप्टेड अनुरोध भेजने की पुष्टि करें।',
              )}
            </label>
          </>
        )}

        <div className="wizardfoot">
          <button type="button" disabled={step === 0} onClick={() => S(step - 1)}>
            <ArrowLeft size={18} />
            {t('Back', 'पीछे')}
          </button>
          {step !== 3 && (
            <button
              type="button"
              className="primary"
              disabled={!valid || busy}
              onClick={() => {
                if (step === 4) void submit()
                else S(step + 1)
              }}
            >
              {step === 4 ? t('Confirm & Send Request', 'कन्फर्म करें और अनुरोध भेजें') : t('Continue', 'आगे बढ़ें')}
              <ArrowRight size={18} />
            </button>
          )}
        </div>
      </article>
    </section>
  )
}
