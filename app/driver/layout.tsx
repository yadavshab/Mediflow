import type {Metadata} from 'next'

export const metadata: Metadata = {
  title: 'MediFlow Driver',
  description: 'Ambulance Driver Dispatch & Live GPS App for MediFlow.',
  manifest: '/driver-manifest.webmanifest',
}

export default function DriverLayout({children}: {children: React.ReactNode}) {
  return children
}
