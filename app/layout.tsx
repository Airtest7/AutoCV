import '@fontsource-variable/inter'
import './globals.css'
import { LangProvider } from '../components/Lang'
import { getLang, getT } from '../lib/lang'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export async function generateMetadata(): Promise<Metadata> { const t = await getT(); return { title: 'Auto CV pilote', description: t('Dépose ton dossier une fois. Des agents postulent pour toi partout où tu es éligible.', 'Upload your documents once. Agents apply for you everywhere you qualify.') } }
export default async function Layout({ children }: { children: ReactNode }) {
  const lang = await getLang()
  return <html lang={lang}><body><LangProvider lang={lang}>{children}</LangProvider></body></html>
}
