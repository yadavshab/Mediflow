import type {Metadata} from 'next'

export const metadata: Metadata = {
  title: 'MediFlow Ops · Hospital, Admin & Ambulance',
  description: 'Dedicated operations app for Hospital Reception, Admin Command, and Ambulance Drivers.',
  manifest: '/ops-manifest.webmanifest',
}

export default function OpsLayout({children}: {children: React.ReactNode}) {
  return children
}
