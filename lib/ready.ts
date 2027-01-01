import { pickDoc, type Doc } from './db'
import { evaluate } from './eligibility'
import { mailFor, type Mail } from './mail'
import type { DocKind, Offer, Profile } from './types'

/** Pièces encore à fournir. Par e-mail, seules comptent celles que le candidat a choisi de joindre. */
export const missingDocs = (o: Offer, p: Profile, docs: Doc[], mails: Record<string, Mail>): DocKind[] =>
  (o.email ? mailFor(mails, o, p).docs : o.documents).filter(k => k !== 'lettre' && !pickDoc(docs, k, o.id))
export const canApply = (o: Offer, p: Profile, docs: Doc[], mails: Record<string, Mail>) =>
  o.status !== 'fermee' && evaluate(o, p).state === 'eligible' && !missingDocs(o, p, docs, mails).length && (!o.email || (!!p.email && !!mailFor(mails, o, p).subject && !!mailFor(mails, o, p).body))
