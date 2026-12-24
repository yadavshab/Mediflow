import type {Metadata} from 'next'

export const metadata: Metadata = {
  title: 'MediFlow Hospital',
  description: 'Hospital Reception & Bed Management Portal for MediFlow.',
  manifest: '/hospital-manifest.webmanifest',
}

export default function HospitalLayout({children}: {children: React.ReactNode}) {
  return children
}
