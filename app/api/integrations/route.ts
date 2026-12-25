import {env as workerEnv} from 'cloudflare:workers'
import {available,initial,normalize,type Data} from '../../data'
import {interopKeyConfigured} from '../../server/interop'
import {otpConfigured} from '../../server/otp'
import {business} from '../../server/notifications'
import {identity,noStore,rate,row,seal,unseal} from '../../server/security'

const env = workerEnv as typeof workerEnv & {
  MEDIFLOW_WA_APP_SECRET?: string
  MEDIFLOW_WA_PHONE_ID?: string
  MEDIFLOW_WA_TOKEN?: string
  MEDIFLOW_WA_VERIFY_TOKEN?: string
  MEDIFLOW_GOOGLE_PLACES_KEY?: string
}

export async function GET() {
  try {
    const user = await identity()
    if (!user) return noStore({}, 401)
    if (!await rate(`${user}:integrations`, 60)) {
      return noStore({error: 'Rate limit reached.'}, 429, {'Retry-After': '60'})
    }
    const id = `mf3-data:${user}`
    const r = await row(id, await seal(initial(), id))
    const d = normalize(await unseal<Data>(r.value, id))
    const hospitals = d.h.filter(h => !!h.name).map(h => available(d, h.i))

    return noStore({
      integrations: {
        whatsapp: {
          configured: !!(env.MEDIFLOW_WA_TOKEN && env.MEDIFLOW_WA_PHONE_ID && env.MEDIFLOW_WA_APP_SECRET),
          webhookVerifyConfigured: !!env.MEDIFLOW_WA_VERIFY_TOKEN,
          businessPhone: business,
          endpoint: '/api/whatsapp',
        },
        twilioOtp: {
          configured: otpConfigured(),
          endpoint: '/api/otp',
        },
        directory: {
          googlePlacesConfigured: !!env.MEDIFLOW_GOOGLE_PLACES_KEY,
          openStreetMapFallback: true,
          endpoint: '/api/nearby',
        },
        fhirR4: {
          ready: true,
          interopKeyConfigured: interopKeyConfigured(),
          endpoint: '/api/fhir',
        },
        hl7v2: {
          ready: true,
          interopKeyConfigured: interopKeyConfigured(),
          endpoint: '/api/hl7',
        },
      },
      telemetry: {
        totalHospitals: hospitals.length,
        onlineHospitals: hospitals.filter(h => h.on).length,
        freshHospitals: hospitals.filter(h => h.fresh && h.on).length,
        totalIcuAvailable: hospitals.filter(h => h.on).reduce((sum, h) => sum + h.beds, 0),
        totalGeneralAvailable: hospitals.filter(h => h.on).reduce((sum, h) => sum + h.general, 0),
        totalOxygenAvailable: hospitals.filter(h => h.on).reduce((sum, h) => sum + h.oxygen, 0),
      },
    })
  } catch {
    return noStore({error: 'Integrations status unavailable.'}, 503)
  }
}
