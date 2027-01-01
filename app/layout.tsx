import '@fontsource-variable/inter'
import './globals.css'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = { title: 'Auto CV pilote', description: 'Dépose ton dossier une fois. Des agents postulent pour toi partout où tu es éligible.' }
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="fr"><body>{children}</body></html>
}
