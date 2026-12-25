'use client'
import {PhoneVerify} from './PhoneVerify'
import {useState} from 'react'
import {HeartPulse,Stethoscope,CheckCircle,ArrowRight,ArrowLeft,Ambulance} from 'lucide-react'
import {categories,severity,severityHi,matchesSpecialty,hasReportedSpecialty} from './categories'
import {available,type Data} from './data'
import {CameraTool,WatchTool,VoiceTool,speakText,type T} from './CareTools'
import {useLiveLocation} from './NearbyDirectory'
import {activeBedTypes,activeSpecialityIds,bedLabel,isIntlPhone,specialities,type BedKey} from './inventory'
import {km} from './nearby'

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
  const geo = useLiveLocation(true, true)

  const steps = [
    t('Medical category', 'चिकित्सा श्रेणी'),
    t('Details & resources', 'विवरण और सुविधाएँ'),
    t('Patient details', 'मरीज़ का विवरण'),
    t('Select hospital', 'अस्पताल चुनें'),
    t('Confirm request', 'अनुरोध कन्फर्म करें'),
  ]
  const ch = categories[cat]
  const registered = d.h.map(h => available(d, h.i)).filter(h => h.name && h.verification && h.on && h.fresh)
  const hospitals = registered
    .filter(
      h =>
        matchesSpecialty(h.spec, cat) &&
        (bed !== 'icu' || h.beds > 0) &&
        (bed !== 'general' || h.general > 0) &&
        (bed === 'icu' || bed === 'general' || bed === 'none' || (h.extraBeds[bed] || 0) > 0) &&
        (!oxygen || h.oxygen > 0) &&
        (!vent || h.vent > 0) &&
        (!bank || h.bloodBank),
    )
    .sort((a, b) => {
      const p = geo.pos
      if (!p) return 0
      const dist = (h: typeof a) => (h.lat === null || h.lng === null ? Infinity : km(p, {lat: h.lat, lng: h.lng}))
      return dist(a) - dist(b)
    })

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

  function applyVoice(text: string) {
    const q = text.toLowerCase()
    const rules: [RegExp, number][] = [
      [/cardiac|heart|chest|angina|attack|दिल|हृदय|सीने|छाती/, 0],
      [/neuro|stroke|seizure|brain|paralysis|unconscious|स्ट्रोक|दौरे|दिमाग|लकवा|बेहोश/, 1],
      [/trauma|accident|bleed|fracture|injury|head|चोट|दुर्घटना|एक्सीडेंट|खून|हड्डी टूटी/, 2],
      [/breath|asthma|lung|respir|suffocat|सांस|दमा|अस्थमा|फेफड़े/, 3],
      [/child|pediat|infant|baby|newborn|बच्च|शिशु|नवजात/, 4],
      [/preg|labor|matern|delivery|गर्भ|प्रसूति|डिलीवरी/, 5],
      [/burn|fire|scald|acid|जलन|आग|जला/, 6],
      [/poison|overdose|toxin|जहर|विष|दवा ज्यादा/, 7],
      [/stomach|abdom|vomit|gastro|गैस्ट्रो|पेट|उल्टी/, 8],
      [/ortho|bone|spine|joint|हड्डी|रीढ़|जोड़/, 9],
      [/allerg|swelling|rash|anaphyl|एलर्जी|सूजन/, 10],
      [/dengue|malaria|fever|sepsis|infection|डेंगू|मलेरिया|बुखार|संक्रमण/, 11],
      [/kidney|renal|urine|dialysis|गुर्दे|किडनी|पेशाब/, 14],
      [/snake|bite|dog|rabies|सांप|कुत्ता|काटा/, 15],
    ]
    const hit = rules.find(([rx]) => rx.test(q))
    let matchedCat = cat
    if (hit) {
      matchedCat = hit[1]
      C(hit[1])
      U(0)
      H(-1)
    }
    let matchedSev = sev
    if (/critical|urgent|emergency|serious|अति गंभीर|तुरंत|इमरजेंसी/.test(q)) {
      matchedSev = 3
      V(3)
    } else if (/severe|high|गंभीर|ज्यादा/.test(q)) {
      matchedSev = 2
      V(2)
    } else if (/moderate|medium|मध्यम/.test(q)) {
      matchedSev = 1
      V(1)
    }
    if (/\bicu\b|आईसीयू|आई सी यू/.test(q)) B('icu')
    else if (/general|सामान्य/.test(q)) B('general')
    if (/oxygen|o2|ऑक्सीजन/.test(q)) O(true)
    if (/vent|ventilator|वेंटिलेटर/.test(q)) W(true)
    if (/blood|ब्लड|रक्त/.test(q)) K(true)
    if (/ambulance|एम्बुलेंस/.test(q)) A(true)
    if (hit) {
      const label = `${categories[matchedCat]?.[hi ? 1 : 0]} · ${(hi ? severityHi : severity)[matchedSev]}`
      speakText(label)
    }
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
            <p>{t('Choose the reported concern. This is not a diagnosis.', 'अनुरोध की समस्या चुनें। यह निदान नहीं है।')}</p>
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
                  ? `${t('Selected', 'चयनित')}: ${categories[cat]?.[hi ? 1 : 0]} · ${(hi ? severityHi : severity)[sev]}`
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
              {t('Tap a hospital to select immediately', 'तुरंत चुनने के लिए अस्पताल पर टैप करें')} ({hospitals.length})
            </h3>
            <div className="registeredlist">
              {hospitals.map(h => (
                <button
                  type="button"
                  key={h.i}
                  className={'hospitalchoice ' + (hospital === h.i ? 'selected' : '')}
                  onClick={() => {
                    H(h.i)
                    S(4)
                  }}
                >
                  <b>{h.name}</b>
                  <small>{h.address}</small>
                  {geo.pos && h.lat !== null && h.lng !== null && (
                    <small>
                      {km(geo.pos, {lat: h.lat, lng: h.lng}).toFixed(1)} km · {t('distance', 'दूरी')}
                    </small>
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
              ))}
              {!hospitals.length && (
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
              </div>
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
