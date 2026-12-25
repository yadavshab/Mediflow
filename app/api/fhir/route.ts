import {initial,normalize,type Data} from '../../data'
import {applyFhirUpdate,authorizeInterop,toFhirBundle} from '../../server/interop'
import {identity,noStore,rate,readJSON,row,seal,unseal,write} from '../../server/security'

const jsonFhir = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/fhir+json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    },
  })

export async function GET(req: Request) {
  try {
    const user = await identity()
    if (!user) return noStore({}, 401)
    if (!await rate(`${user}:fhir:GET`, 120)) {
      return noStore({error: 'Rate limit reached.'}, 429, {'Retry-After': '60'})
    }
    const id = `mf3-data:${user}`
    const r = await row(id, await seal(initial(), id))
    const d = normalize(await unseal<Data>(r.value, id))
    const url = new URL(req.url)
    const hParam = url.searchParams.get('hospital')
    const hospitalIdx = hParam !== null && /^\d+$/.test(hParam) ? Number(hParam) : undefined
    return jsonFhir(toFhirBundle(d, url.origin, hospitalIdx))
  } catch {
    return noStore({error: 'FHIR endpoint unavailable.'}, 503)
  }
}

export async function POST(req: Request) {
  try {
    const user = await identity()
    if (!user) return noStore({}, 401)
    if (!await rate(`${user}:fhir:POST`, 60)) {
      return noStore({error: 'Rate limit reached.'}, 429, {'Retry-After': '60'})
    }
    const auth = await authorizeInterop(user, req)
    if (!auth.ok) return noStore({error: 'Unauthorized. Provide Bearer staff token or X-MediFlow-Interop-Key.'}, 401)
    if (auth.role !== 'admin' && auth.role !== 'interop' && !auth.role.startsWith('hospital:')) {
      return noStore({error: 'Forbidden.'}, 403)
    }

    let body: unknown
    try {
      body = await readJSON(req)
    } catch {
      return noStore({error: 'Invalid JSON body.'}, 400)
    }

    const id = `mf3-data:${user}`
    for (let attempt = 0; attempt < 5; attempt++) {
      const r = await row(id, await seal(initial(), id))
      const d = normalize(await unseal<Data>(r.value, id))
      const result = applyFhirUpdate(d, body, auth.role)
      if (!result.updated.length) {
        return jsonFhir(
          {
            resourceType: 'OperationOutcome',
            issue: result.errors.map(diagnostics => ({severity: 'error', code: 'invalid', diagnostics})),
          },
          400,
        )
      }
      if (await write(id, r.version, await seal(d, id))) {
        return jsonFhir({
          resourceType: 'OperationOutcome',
          issue: [
            {
              severity: 'information',
              code: 'informational',
              diagnostics: `Updated ${result.updated.length} hospital(s): ${result.updated.map(i => `hospital-${i}`).join(', ')}`,
            },
            ...result.errors.map(diagnostics => ({severity: 'warning', code: 'processing', diagnostics})),
          ],
        })
      }
    }
    return noStore({error: 'Concurrent update conflict; retry.'}, 409)
  } catch {
    return noStore({error: 'FHIR update failed.'}, 503)
  }
}
