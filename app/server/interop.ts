import {env as workerEnv} from 'cloudflare:workers'
import {available,type Data} from '../data'
import {eq,roleFor} from './security'

const env = workerEnv as typeof workerEnv & {MEDIFLOW_INTEROP_KEY?: string}

export function interopKeyConfigured(): boolean {
  return typeof env.MEDIFLOW_INTEROP_KEY === 'string' && env.MEDIFLOW_INTEROP_KEY.length >= 24
}

/**
 * Authenticates either a staff/admin Bearer token or a dedicated hospital
 * machine-to-machine interop key (`X-MediFlow-Interop-Key`).
 */
export async function authorizeInterop(userId: string, req: Request): Promise<{ok: boolean; role: string}> {
  const keyHeader = req.headers.get('x-mediflow-interop-key') || ''
  if (interopKeyConfigured() && keyHeader && eq(keyHeader, env.MEDIFLOW_INTEROP_KEY!)) {
    return {ok: true, role: 'interop'}
  }
  const role = await roleFor(userId, req)
  if (role) return {ok: true, role}
  return {ok: false, role: ''}
}

const EXT_BASE = 'https://mediflow.health/fhir/StructureDefinition/'

function clampQty(n: unknown, max = 500): number | undefined {
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined
  const v = Math.trunc(n)
  if (v < 0 || v > max) return undefined
  return v
}

function hospitalToFhirLocation(d: Data, i: number, origin: string) {
  const h = available(d, i)
  return {
    fullUrl: `${origin}/api/fhir?hospital=${i}`,
    resource: {
      resourceType: 'Location',
      id: `hospital-${i}`,
      meta: {
        lastUpdated: new Date(h.updated || Date.now()).toISOString(),
        profile: ['http://hl7.org/fhir/StructureDefinition/Location'],
      },
      status: h.on ? 'active' : 'suspended',
      operationalStatus: {
        system: 'http://terminology.hl7.org/CodeSystem/v2-0116',
        code: h.on && (h.beds > 0 || h.general > 0) ? 'U' : 'C',
        display: h.on && (h.beds > 0 || h.general > 0) ? 'Unoccupied' : 'Closed',
      },
      name: h.name,
      mode: 'instance',
      type: [
        {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/v3-RoleCode',
              code: 'HOSP',
              display: 'Hospital',
            },
          ],
        },
      ],
      telecom: h.publicPhone ? [{system: 'phone', value: h.publicPhone, use: 'work'}] : [],
      address: h.address ? {text: h.address} : undefined,
      position:
        typeof h.lat === 'number' && typeof h.lng === 'number'
          ? {latitude: h.lat, longitude: h.lng}
          : undefined,
      extension: [
        {url: `${EXT_BASE}icu-beds-available`, valueInteger: h.beds},
        {url: `${EXT_BASE}general-beds-available`, valueInteger: h.general},
        {url: `${EXT_BASE}oxygen-beds-available`, valueInteger: h.oxygen},
        {url: `${EXT_BASE}ventilators-available`, valueInteger: h.vent},
        {url: `${EXT_BASE}hdu-beds-available`, valueInteger: h.extraBeds.hdu ?? 0},
        {url: `${EXT_BASE}nicu-beds-available`, valueInteger: h.extraBeds.nicu ?? 0},
        {url: `${EXT_BASE}blood-bank-available`, valueBoolean: h.bloodBank},
        {url: `${EXT_BASE}telemetry-fresh`, valueBoolean: h.fresh},
      ],
    },
  }
}

export function toFhirBundle(d: Data, origin: string, hospitalIndex?: number) {
  const indices =
    hospitalIndex !== undefined
      ? [hospitalIndex].filter(i => i >= 0 && i < d.h.length && !!d.h[i]?.name)
      : d.h.filter(h => !!h.name).map(h => h.i)

  const entry = indices.map(i => hospitalToFhirLocation(d, i, origin))
  return {
    resourceType: 'Bundle',
    id: `mediflow-hospitals-${Date.now()}`,
    type: 'searchset',
    timestamp: new Date().toISOString(),
    total: entry.length,
    link: [{relation: 'self', url: `${origin}/api/fhir`}],
    entry,
  }
}

type FhirLocationLike = {
  resourceType?: unknown
  id?: unknown
  name?: unknown
  status?: unknown
  extension?: Array<{url?: unknown; valueInteger?: unknown; valueBoolean?: unknown}>
}

function resolveHospitalIndex(d: Data, idHint: unknown, nameHint: unknown): number {
  if (typeof idHint === 'string') {
    const m = idHint.match(/^(?:hospital-)?(\d+)$/)
    if (m) {
      const idx = Number(m[1])
      if (idx >= 0 && idx < d.h.length && d.h[idx]?.name) return idx
    }
  }
  if (typeof nameHint === 'string' && nameHint.trim()) {
    const needle = nameHint.trim().toLowerCase()
    const found = d.h.find(h => h.name && h.name.toLowerCase() === needle)
    if (found) return found.i
  }
  return -1
}

export function applyFhirUpdate(
  d: Data,
  payload: unknown,
  role: string,
): {updated: number[]; errors: string[]} {
  const resources: FhirLocationLike[] = []
  if (payload && typeof payload === 'object') {
    const obj = payload as {resourceType?: unknown; entry?: Array<{resource?: FhirLocationLike}>}
    if (obj.resourceType === 'Bundle' && Array.isArray(obj.entry)) {
      for (const e of obj.entry.slice(0, 50)) {
        if (e?.resource) resources.push(e.resource)
      }
    } else if (obj.resourceType === 'Location') {
      resources.push(obj as FhirLocationLike)
    }
  }

  if (!resources.length) {
    return {updated: [], errors: ['Expected a FHIR R4 Location or Bundle of Location resources.']}
  }

  const updated: number[] = []
  const errors: string[] = []
  const now = Date.now()

  for (const res of resources) {
    if (res.resourceType !== 'Location') {
      errors.push('Skipped non-Location resource.')
      continue
    }
    const idx = resolveHospitalIndex(d, res.id, res.name)
    if (idx < 0) {
      errors.push(`Unknown hospital Location: ${String(res.id ?? res.name ?? 'unspecified')}`)
      continue
    }
    if (role.startsWith('hospital:') && role !== `hospital:${idx}`) {
      errors.push(`Forbidden for hospital-${idx}`)
      continue
    }

    const target = d.h[idx]
    if (res.status === 'active') target.on = true
    else if (res.status === 'suspended' || res.status === 'inactive') target.on = false

    if (Array.isArray(res.extension)) {
      for (const ext of res.extension) {
        if (typeof ext?.url !== 'string') continue
        const key = ext.url.startsWith(EXT_BASE) ? ext.url.slice(EXT_BASE.length) : ext.url
        const qty = clampQty(ext.valueInteger)
        if (key === 'icu-beds-available' && qty !== undefined) target.beds = qty
        else if (key === 'general-beds-available' && qty !== undefined) target.general = qty
        else if (key === 'oxygen-beds-available' && qty !== undefined) target.oxygen = qty
        else if (key === 'ventilators-available' && qty !== undefined) target.vent = qty
        else if (key === 'hdu-beds-available' && qty !== undefined) target.extraBeds.hdu = qty
        else if (key === 'nicu-beds-available' && qty !== undefined) target.extraBeds.nicu = qty
        else if (key === 'blood-bank-available' && typeof ext.valueBoolean === 'boolean') {
          target.bloodBank = ext.valueBoolean
        }
      }
    }

    target.updated = now
    d.log = [{at: now, i: idx, action: `FHIR R4 sync (${role})`}, ...d.log].slice(0, 150)
    updated.push(idx)
  }

  return {updated, errors}
}

export type Hl7Result = {
  ok: boolean
  ackCode: 'AA' | 'AE' | 'AR'
  controlId: string
  hospitalIndex?: number
  message: string
}

export function buildHl7Ack(controlId: string, ackCode: 'AA' | 'AE' | 'AR', text: string): string {
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const cleanText = text.replace(/[\r\n|]/g, ' ').slice(0, 180)
  return [
    `MSH|^~\\&|MEDIFLOW|CENTRAL|HOSPITAL_HIS|EXTERNAL|${ts}||ACK|ACK-${controlId}|P|2.5`,
    `MSA|${ackCode}|${controlId}|${cleanText}`,
  ].join('\r')
}

function adjustCount(current: number, delta: number, max = 500): number {
  return Math.max(0, Math.min(max, current + delta))
}

/**
 * Parses HL7 v2.x ER7 messages (ADT^A01/A03/A08/A11, ORU^R01, MFN^M02)
 * and updates real-time hospital bed/equipment capacity.
 */
export function applyHl7v2Message(d: Data, raw: string, role: string): Hl7Result {
  const lines = raw
    .split(/\r\n|\r|\n/)
    .map(l => l.trim())
    .filter(Boolean)

  const mshLine = lines.find(l => l.startsWith('MSH|'))
  if (!mshLine) {
    return {ok: false, ackCode: 'AR', controlId: '0', message: 'Missing MSH segment.'}
  }

  const msh = mshLine.split('|')
  const sendingFacility = msh[3] || ''
  const msgType = (msh[8] || '').split('^').slice(0, 2).join('^')
  const controlId = (msh[9] || String(Date.now())).slice(0, 40)

  const pv1Line = lines.find(l => l.startsWith('PV1|'))
  const pv1 = pv1Line ? pv1Line.split('|') : []
  const locationFacility = (pv1[3] || '').split('^')[0] || ''
  const bedClass = (pv1[3] || '').split('^')[1]?.toUpperCase() || ''

  const idx = resolveHospitalIndex(d, sendingFacility || locationFacility, sendingFacility || locationFacility)
  if (idx < 0) {
    return {
      ok: false,
      ackCode: 'AE',
      controlId,
      message: `Unknown hospital facility in MSH-4/PV1-3: ${sendingFacility || locationFacility || 'empty'}`,
    }
  }

  if (role.startsWith('hospital:') && role !== `hospital:${idx}`) {
    return {ok: false, ackCode: 'AR', controlId, message: `Forbidden for hospital-${idx}`}
  }

  const target = d.h[idx]
  const now = Date.now()
  let touched = false

  // Parse OBX / ZBD telemetry segments for explicit bed/resource counts
  for (const line of lines) {
    const parts = line.split('|')
    if (parts[0] === 'OBX') {
      const code = (parts[3] || '').split('^')[0].trim().toUpperCase()
      const valStr = (parts[5] || '').trim()
      const num = Number(valStr)
      const qty = Number.isFinite(num) ? clampQty(num) : undefined
      if (code === 'ICU_BEDS' && qty !== undefined) {target.beds = qty; touched = true}
      else if (code === 'GENERAL_BEDS' && qty !== undefined) {target.general = qty; touched = true}
      else if (code === 'OXYGEN_BEDS' && qty !== undefined) {target.oxygen = qty; touched = true}
      else if (code === 'VENTILATORS' && qty !== undefined) {target.vent = qty; touched = true}
      else if (code === 'HDU_BEDS' && qty !== undefined) {target.extraBeds.hdu = qty; touched = true}
      else if (code === 'NICU_BEDS' && qty !== undefined) {target.extraBeds.nicu = qty; touched = true}
      else if (code === 'BLOOD_BANK') {
        target.bloodBank = ['1', 'Y', 'YES', 'TRUE', 'ACTIVE'].includes(valStr.toUpperCase())
        touched = true
      } else if (code === 'FACILITY_STATUS') {
        target.on = ['1', 'Y', 'OPEN', 'ACTIVE', 'ONLINE'].includes(valStr.toUpperCase())
        touched = true
      }
    }
  }

  // Handle ADT admit/discharge/cancel events when no explicit OBX telemetry overrides
  if (!touched && (msgType === 'ADT^A01' || msgType === 'ADT^A03' || msgType === 'ADT^A11')) {
    const delta = msgType === 'ADT^A01' ? -1 : 1
    if (bedClass === 'ICU') target.beds = adjustCount(target.beds, delta)
    else if (bedClass === 'OXYGEN' || bedClass === 'O2') target.oxygen = adjustCount(target.oxygen, delta)
    else if (bedClass === 'HDU') target.extraBeds.hdu = adjustCount(target.extraBeds.hdu ?? 0, delta)
    else if (bedClass === 'NICU') target.extraBeds.nicu = adjustCount(target.extraBeds.nicu ?? 0, delta)
    else target.general = adjustCount(target.general, delta)
    touched = true
  }

  if (!touched) {
    return {
      ok: false,
      ackCode: 'AE',
      controlId,
      message: `Unsupported or empty capacity update for ${msgType || 'unknown message type'}.`,
    }
  }

  target.updated = now
  d.log = [{at: now, i: idx, action: `HL7 v2 ${msgType || 'MSG'} sync (${role})`}, ...d.log].slice(0, 150)
  return {
    ok: true,
    ackCode: 'AA',
    controlId,
    hospitalIndex: idx,
    message: `Updated hospital-${idx} (${target.name})`,
  }
}
