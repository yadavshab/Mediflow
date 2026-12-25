import {noStore} from '../../server/security'

declare const __MEDIFLOW_BUILD__: string | undefined

export const LIVE_APK_VERSION = '1.0.4'

const APK_URLS = {
  patient: 'https://github.com/yadavshab/Mediflow/releases/download/apps-latest/MediFlow-Patient-debug.apk',
  hospital: 'https://github.com/yadavshab/Mediflow/releases/download/apps-latest/MediFlow-Hospital-debug.apk',
  admin: 'https://github.com/yadavshab/Mediflow/releases/download/apps-latest/MediFlow-Admin-debug.apk',
} as const

export function GET(req: Request) {
  const role = new URL(req.url).searchParams.get('role')
  const apkUrl =
    role === 'hospital' || role === 'admin' || role === 'patient' ? APK_URLS[role] : APK_URLS.patient
  const liveVersion = typeof __MEDIFLOW_BUILD__ !== 'undefined' ? __MEDIFLOW_BUILD__ : 'dev'
  return noStore({
    version: liveVersion,
    apkVersion: LIVE_APK_VERSION,
    apkUrl,
    checkedAt: Date.now(),
  })
}
