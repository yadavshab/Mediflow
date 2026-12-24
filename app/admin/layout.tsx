import type {Metadata} from 'next'

export const metadata: Metadata = {
  title: 'MediFlow Admin',
  description: 'Admin Command Portal for MediFlow.',
  manifest: '/admin-manifest.webmanifest',
}

export default function AdminLayout({children}: {children: React.ReactNode}) {
  return children
}
