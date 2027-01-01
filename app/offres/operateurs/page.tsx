import { Operators, type MailKit, type Operator } from '../../../components/Operators'
import { OffersHead, Shell } from '../../../components/Shell'
import { requireUser } from '../../../lib/auth'
import { catalog } from '../../../lib/catalog'
import { companyKey, keyOfName } from '../../../lib/contacts'
import { keyOf } from '../../../lib/ats'
import { directory, getMailbox, getMails, getProfile, lastCollect, listApplications, listContacts, listDocs, listSources, listTracks } from '../../../lib/db'
import { countryName } from '../../../lib/geo'
import { getLang } from '../../../lib/lang'
import { extras, mailLines, modelMails } from '../../../lib/mail'

export default async function Page() {
  const user = await requireUser(), lang = await getLang(), contacts = listContacts(user.id), mine = new Set(contacts.flatMap(o => [keyOfName(o.airline), o.email!.toLowerCase()])), sent = new Set(listTracks(user.id).map(o => keyOfName(o.airline)))
  // Le sigle d'une annonce trouvée en ligne peut n'être que des initiales : seul celui des fiches relevées à la main sert à rapprocher.
  const count = new Map<string, number>(), dead = new Set(listSources().filter(s => /page inaccessible|ENOTFOUND/.test(s.error ?? '')).map(s => s.key))
  for (const o of catalog()) if (o.status !== 'fermee') for (const k of new Set([...(o.live ? [] : [`${o.code}${o.country}`]), `${keyOfName(o.airline)}|`, companyKey({ name: o.airline, country: o.country })])) count.set(k, (count.get(k) ?? 0) + 1)
  const list: Operator[] = directory().flatMap(c => {
    const name = keyOfName(c.name), offers = count.get(companyKey(c)) ?? (c.code.length === 3 && c.country ? count.get(c.code + c.country) : undefined) ?? (c.country ? undefined : count.get(`${name}|`))
    // Un site qui ne répond plus et rien d'autre : la compagnie a sans doute fermé.
    const site = c.site && !dead.has(keyOf({ ats: 'page', id: c.site })) ? c.site : undefined; if (c.site && !site && !c.url && !c.email && !offers) return []
    return [{ key: companyKey(c), name: c.name, code: c.code, country: c.country, ...(c.url && { url: c.url }), ...(site && { site }), ...(c.email && { email: c.email, ask: c.ask ?? 0 }), ...(offers && { offers }), ...(mine.has(name) || (c.email && mine.has(c.email.toLowerCase())) ? { listed: true } : {}), ...(sent.has(name) && { sent: true }) }]
  })
  // Ceux qu'on peut contacter tout de suite passent devant : adresse de recrutement, adresse générale, page de recrutement.
  const rank = (o: Operator) => (o.email ? (o.ask === 0 ? 0 : o.ask === 2 ? 1 : 2) : o.url ? 3 : o.site ? 4 : 5)
  list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, lang))
  const free = list.filter(o => !o.offers), names = Object.fromEntries([...new Set(list.map(o => o.country).filter(Boolean))].map(c => [c, countryName(c, lang)]))
  const asked = new Set(listApplications(user.id).map(a => a.offerId)), profile = getProfile(user.id), docs = listDocs(user.id).filter(d => !d.offerId), box = getMailbox(user.id)
  const kit: MailKit = { mails: modelMails(getMails(user.id), profile), lines: { fr: mailLines(profile, 'fr'), en: mailLines(profile, 'en') }, have: [...new Set(docs.map(d => d.kind))], extras: extras(docs), drafts: box && !box.live && profile.email ? box.address : null }
  return <Shell userId={user.id} at="operateurs"><OffersHead at="operateurs" count={free.length} mails={free.filter(o => o.email).length} /><Operators operators={list} names={names} checked={lastCollect()} waiting={contacts.filter(o => !asked.has(o.id)).length} kit={kit} /></Shell>
}
