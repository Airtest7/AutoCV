import Link from 'next/link'
import { redirect } from 'next/navigation'
import '../accueil.css'
import { AuthForm } from '../../components/AuthForm'
import { LangSwitch } from '../../components/Lang'
import { Logo } from '../../components/Logo'
import { readAnswers, writeAnswers } from '../../lib/answers'
import { currentUser } from '../../lib/auth'
import { getT } from '../../lib/lang'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await currentUser()) redirect('/dossier')
  const t = await getT(), q = await searchParams, a = readAnswers(k => (typeof q[k] === 'string' ? q[k] as string : null))
  return (
    <div className="porte"><header className="haut"><Link className="marque" href="/"><Logo size={34} /></Link><LangSwitch /></header>
      <main><AuthForm known={q.mode === 'in'} {...(a && { depart: writeAnswers(a), said: [`${a.licence} ${t(a.authority)}`, `${t.n(a.hours)} h`, ...(a.ir ? ['IR/ME'] : []), ...(a.mcc ? ['MCC'] : []), ...(a.theory && a.licence !== 'ATPL' ? [t('ATPL théorique')] : [])] })} /></main></div>
  )
}
