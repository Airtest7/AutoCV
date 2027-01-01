import { cvFor, isOn, LETTER, newPick, withPhrase, type Pick } from './batch-parts'
import { airlineNames } from './catalog'
import { cvText, type Cv } from './cv'
import { cvLanguage } from './cv-read'
import { dropPicks, getCvs, getLetters, getMailbox, getMails, getPicks, getProfile, getProposals, isSecondCv, listApplications, listDocs, listTracks, offerFor, pickCv, pickLetter, saveCv, saveLetter } from './db'
import type { Edit, Point } from './edits'
import { generalCv } from './general-cv'
import { countryName } from './geo'
import type { T } from './i18n'
import { letterFor, letterLang } from './letter'
import { mailFor } from './mail'
import type { Lang, Mail } from './mail-parts'
import { live } from './make'
import { canApply } from './ready'
import { pointsWith, suggest } from './suggest'
import type { DocKind, Offer } from './types'

/** Une offre cochée : ce que l'annonce demande, ce qui peut changer dans le CV et la lettre, et ce que le candidat a décidé. */
export type Item = Pick & {
  id: string; code: string; airline: string; title: string; place: string; url: string; lang: Lang; email: string | null
  /** CV de départ de ces modifications. */ base: Cv | null; edits: Edit[]; by: 'site' | 'ia'; points: Point[]; note: string | null
  /** Version écrite par le candidat pour elle, et les points qu'elle dit. */ own: Cv | null; ownPoints: Point[]; /** Fichier déposé pour elle. */ file: { id: string; name: string } | null
  letter: string; letterOwn: boolean; letterFile: { id: string; name: string; own: boolean } | null; aiLetter: { text: string; why: string; warn?: string[] } | null
  ai: 'busy' | 'ready' | 'error' | null; error: string | null; mail: Mail | null; /** E-mail déjà retouché pour elle. */ ownMail: boolean; asked: DocKind[]
}
/** CV générique du candidat pour chaque langue de recrutement. « said » : langue dans laquelle il est écrit. */
export type Base = { id: string; name: string; made: boolean; second: boolean; cv: Cv | null; said: Lang | null }

/** Candidature déjà partie. Un essai fait avant de relier la boîte ne compte pas. */
export function applied(userId: string) {
  const box = getMailbox(userId), apps = listApplications(userId), done = new Set(apps.filter(a => !(box && !a.real && a.status !== 'queued' && a.status !== 'running' && offerFor(userId, a.offerId)?.email)).map(a => a.offerId))
  for (const k of listTracks(userId)) if (k.offerId && !apps.some(a => a.id === k.id)) done.add(k.offerId)
  return done
}

export async function readBatch(userId: string, t: T, only?: string[]): Promise<{ items: Item[]; bases: Record<Lang, Base | null> }> {
  const picks = getPicks(userId), profile = getProfile(userId), docs = listDocs(userId), cvs = getCvs(userId), letters = getLetters(userId), mails = getMails(userId), proposals = getProposals(userId), done = applied(userId)
  const base = async (l: Lang): Promise<Base | null> => { const d = pickCv(docs.filter(x => !x.offerId), '', l), cv = d ? await generalCv(userId, l) : null; return d ? { id: d.id, name: d.filename, made: !!d.made, second: isSecondCv(d), cv: cv && live(cv, profile), said: cv && (cv.lang ?? cvLanguage(cvText(cv))) } : null }
  const bases = { fr: await base('fr'), en: await base('en') }, intro = `${bases.fr?.cv?.summary ?? ''} ${bases.en?.cv?.summary ?? ''}`, names = airlineNames().filter(n => intro.includes(n.split(' ')[0]))
  const items = (only ?? Object.keys(picks)).flatMap((id): Item[] => {
    const o = offerFor(userId, id); if (!o || done.has(id) || !canApply(o, profile, docs, mails)) return []
    return [view(o)]
  })
  function view(o: Offer): Item {
    const pick = picks[o.id] ?? newPick, lang = letterLang(o), from = bases[lang]?.cv ?? null, own = (cvs[o.id] ?? null) as Cv | null, file = docs.findLast(d => d.kind === 'cv' && d.offerId === o.id), letterFile = pickLetter(docs, letters, o.id, lang), asked = proposals[o.id]
    // Une proposition de l'IA faite sur un CV que le candidat a changé depuis ne vaut plus rien.
    const ready = asked?.status === 'ready' && asked.proposal?.by === 'ia' ? asked.proposal : null, stale = !!ready && !!from && cvText(live(ready.base, profile)) !== cvText(from), ia = stale ? null : ready
    const site = from ? suggest(o, profile, from, names, t) : null, edits = ia?.edits ?? site?.edits ?? []
    return {
      ...pick, ...(!own && pick.cv === 'main' && { cv: '' as const }), id: o.id, code: o.code, airline: o.airline, title: t.lang === 'en' ? o.titleEn : o.title, place: t(o.place) || (o.country ? countryName(o.country, t.lang) : ''), url: o.url, lang, email: o.email ?? null,
      base: ia?.base ?? from, edits, by: ia ? 'ia' : 'site', points: ia && from ? pointsWith(o, profile, from, ia.edits, t) : site?.points ?? [], note: ia?.note ?? null, own, ownPoints: own ? suggest(o, profile, live(own, profile), [], t).points ?? [] : [], file: file ? { id: file.id, name: file.filename } : null,
      letter: letterFor(letters, o, profile), letterOwn: o.id in letters, letterFile: letterFile ? { id: letterFile.id, name: letterFile.filename, own: !!letterFile.offerId } : null, aiLetter: ia?.letter ?? null,
      ai: asked?.status === 'queued' || asked?.status === 'running' ? 'busy' : asked?.status === 'error' || stale ? 'error' : ia ? 'ready' : null, error: stale ? t('Ton CV a changé depuis. Relance l’IA pour cette compagnie.', 'Your resume has changed since. Run the AI again for this airline.') : asked?.error ?? null,
      mail: o.email ? mailFor(mails, o, profile) : null, ownMail: o.id in mails, asked: o.own ? [] : o.documents,
    }
  }
  return { items, bases }
}
/** Écrit la version choisie pour de bon, avec le profil du jour, juste avant l'envoi. */
export function settlePick(userId: string, x: Item) {
  if (!x.file && x.cv && x.cv !== 'main') saveCv(userId, x.id, cvFor(x.base, x, x.edits))
  if (!x.letterFile) {
    const text = withPhrase(x.cv === 'adapte' && x.aiLetter && isOn(x, { id: LETTER, warn: x.aiLetter.warn }) ? x.texts[LETTER] ?? x.aiLetter.text : x.letter, x.phrase)
    if (text !== x.letter) saveLetter(userId, x.id, text)
  }
  dropPicks(userId, [x.id])
}
