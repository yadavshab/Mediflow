import {noStore} from '../../server/security'

export const LIVE_BUILD_VERSION = '2026.12.25.3'
export const LIVE_APK_VERSION = '1.0.3'

const APK_URLS = {
  patient: 'https://github.com/yadavshab/Mediflow/releases/download/apps-latest/MediFlow-Patient-debug.apk',
  hospital: 'https://github.com/yadavshab/Mediflow/releases/download/apps-latest/MediFlow-Hospital-debug.apk',
  admin: 'https://github.com/yadavshab/Mediflow/releases/download/apps-latest/MediFlow-Admin-debug.apk',
} as const

export function GET(req: Request) {
  const role = new URL(req.url).searchParams.get('role')
  const apkUrl =
    role === 'hospital' || role === 'admin' || role === 'patient' ? APK_URLS[role] : APK_URLS.patient
  return noStore({
    version: LIVE_BUILD_VERSION,
    apkVersion: LIVE_APK_VERSION,
    apkUrl,
    checkedAt: Date.now(),
  })
}
