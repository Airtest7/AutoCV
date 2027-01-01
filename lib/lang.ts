import { cookies, headers } from 'next/headers'
import { translator, type Lang } from './i18n'

/** Langue choisie par le candidat ; à défaut, celle de son navigateur. */
export async function getLang(): Promise<Lang> {
  const chosen = (await cookies()).get('lang')?.value
  if (chosen === 'fr' || chosen === 'en') return chosen
  return /^\s*fr\b/i.test((await headers()).get('accept-language') ?? 'fr') ? 'fr' : 'en'
}
export const getT = async () => translator(await getLang())
