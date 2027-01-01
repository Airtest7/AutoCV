'use client'
import { createContext, useContext, useMemo, useTransition, type ReactNode } from 'react'
import { setLanguage } from '../app/actions'
import { translator, type Lang } from '../lib/i18n'

const Context = createContext<Lang>('fr')
export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <Context value={lang}>{children}</Context>
export function useT() { const lang = useContext(Context); return useMemo(() => translator(lang), [lang]) }

export function LangSwitch() {
  const t = useT(), [pending, start] = useTransition(), other: Lang = t.lang === 'fr' ? 'en' : 'fr'
  return <button type="button" className="lien" lang={other} disabled={pending} onClick={() => start(() => setLanguage(other))}>{other === 'en' ? 'English' : 'Français'}</button>
}
