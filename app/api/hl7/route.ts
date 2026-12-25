import {initial,normalize,type Data} from '../../data'
import {applyHl7v2Message,authorizeInterop,buildHl7Ack} from '../../server/interop'
import {identity,noStore,rate,row,seal,unseal,write} from '../../server/security'

const hl7Response = (ack: string, status = 200) =>
  new Response(ack, {
    status,
    headers: {
      'Content-Type': 'x-application/hl7-v2; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    },
  })

async function readHl7Body(req: Request): Promise<string> {
  if (Number(req.headers.get('content-length') || 0) > 65536) throw Error('Too large')
  const reader = req.body?.getReader()
  if (!reader) throw Error('Missing body')
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const {done, value} = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > 65536) {
      await reader.cancel()
      throw Error('Too large')
    }
    chunks.push(value)
  }
  const joined = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    joined.set(c, offset)
    offset += c.length
  }
  return new TextDecoder().decode(joined)
}

export async function POST(req: Request) {
  try {
    const user = await identity()
    if (!user) return hl7Response(buildHl7Ack('0', 'AR', 'Unauthorized'), 401)
    if (!await rate(`${user}:hl7:POST`, 120)) {
      return noStore({error: 'Rate limit reached.'}, 429, {'Retry-After': '60'})
    }
    const auth = await authorizeInterop(user, req)
    if (!auth.ok) {
      return hl7Response(buildHl7Ack('0', 'AR', 'Unauthorized: Bearer token or X-MediFlow-Interop-Key required'), 401)
    }

    let raw = ''
    try {
      raw = await readHl7Body(req)
    } catch {
      return hl7Response(buildHl7Ack('0', 'AR', 'Invalid or oversized HL7 v2 payload'), 400)
    }

    const id = `mf3-data:${user}`
    for (let attempt = 0; attempt < 5; attempt++) {
      const r = await row(id, await seal(initial(), id))
      const d = normalize(await unseal<Data>(r.value, id))
      const res = applyHl7v2Message(d, raw, auth.role)
      if (!res.ok) {
        const status = res.ackCode === 'AR' ? 403 : 400
        return hl7Response(buildHl7Ack(res.controlId, res.ackCode, res.message), status)
      }
      if (await write(id, r.version, await seal(d, id))) {
        return hl7Response(buildHl7Ack(res.controlId, 'AA', res.message), 200)
      }
    }
    return hl7Response(buildHl7Ack('0', 'AE', 'Concurrent update conflict; retry'), 409)
  } catch {
    return hl7Response(buildHl7Ack('0', 'AE', 'HL7 receiver temporarily unavailable'), 503)
  }
}
