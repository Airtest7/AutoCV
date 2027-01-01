'use client'
import { useState, useTransition } from 'react'
import { linkMailbox, setRealMail, unlinkMailbox } from '../app/actions'
import { useT } from './Lang'
import { providerOf, type Provider } from '../lib/providers'

const HELP: Partial<Record<Provider, { name: string; url: string; how: string }>> = {
  gmail: { name: 'Gmail', url: 'https://myaccount.google.com/apppasswords', how: 'Il faut que la validation en deux étapes soit activée sur ton compte Google.' },
  icloud: { name: 'iCloud', url: 'https://account.apple.com', how: 'Ouvre « Connexion et sécurité », puis « Mots de passe pour application ».' },
  yahoo: { name: 'Yahoo', url: 'https://login.yahoo.com/account/security', how: "Cherche « Mot de passe d'application » dans la sécurité du compte." },
}

export function MailboxForm({ box, suggested }: { box: { address: string; live: boolean; web: string | null } | null; suggested: string }) {
  const t = useT(), [address, setAddress] = useState(suggested), [pending, start] = useTransition(), [error, setError] = useState(''), [sure, setSure] = useState(false)
  const provider = providerOf(address), help = provider && HELP[provider]
  const run = (f: () => Promise<string | null | void>) => start(async () => { try { setError(t((await f()) || '')) } catch { setError(t("Ça n'a pas marché. Réessaie.", 'It did not work. Try again.')) } })
  if (box) return (
    <div className="pile" style={{ gap: 24 }}>
      <section className="carte pad pile">
        <div><h2>{box.address}</h2><p className="petit gris">{box.live ? t('Ta boîte est reliée.', 'Your mailbox is linked.') : t('Ta boîte est reliée. Chaque e-mail préparé ici t’attend dans tes brouillons, avec son texte, son destinataire et ses pièces jointes. Tu relis, tu appuies sur Envoyer.', 'Your mailbox is linked. Every e-mail prepared here waits in your drafts with its text, recipient and attachments. You read it and press Send.')}</p></div>
        <div className="ligne">{box.web && <a className="btn" href={box.web} target="_blank" rel="noreferrer">{t('Ouvrir ma boîte', 'Open my mailbox')}</a>}<button className="lien rouge" disabled={pending} onClick={() => run(unlinkMailbox)}>{t('Délier cette boîte', 'Unlink this mailbox')}</button></div>
      </section>
      {box.live ? <section className="carte pad pile"><div><h2>{t('L’envoi direct est activé', 'Direct sending is on')}</h2><p className="petit gris">{t('Tes e-mails partent tout de suite chez les compagnies que tu coches, sans passer par tes brouillons. Rien ne peut les rappeler.', 'Your e-mails go straight to the operators you tick, without going through your drafts. They cannot be called back.')}</p></div>
          <div><button className="btn" disabled={pending} onClick={() => run(() => setRealMail(false))}>{t('Revenir aux brouillons', 'Go back to drafts')}</button></div></section>
        : <details className="carte pad"><summary>{t('Envoyer sans passer par les brouillons', 'Send without using drafts')}</summary><div className="pile" style={{ marginTop: 16 }}><p className="petit gris">{t('Le site envoie alors lui-même chaque e-mail depuis ton adresse. Pour vérifier que ça marche, il t’envoie d’abord un essai à toi, et à personne d’autre.', 'The site then sends each e-mail itself from your address. To check that it works, it first sends a trial to you and nobody else.')}</p>
          <label className="ligne" style={{ flexWrap: 'nowrap' }}><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} /><span>{t('Je veux que mes prochains e-mails partent sans que je les relise dans ma boîte.', 'I want my next e-mails to go out without reviewing them in my mailbox.')}</span></label>
          <div><button className="btn" disabled={!sure || pending} onClick={() => run(() => setRealMail(true))}>{pending ? t('Essai en cours…', 'Trying…') : t('Activer l’envoi direct', 'Turn direct sending on')}</button></div></div></details>}
      {error && <p className="ko" role="alert">{error}</p>}
      <p className="petit gris" style={{ paddingLeft: 4 }}>{t('Le site ne lit pas tes e-mails. Les candidatures sur les sites carrière restent en test.', 'The site does not read your e-mails. Applications on career sites are still in test mode.')}</p>
    </div>
  )
  return (
    <form className="carte pad pile" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => linkMailbox(f)) }}>
      <div><h2>{t('Relie ta boîte e-mail', 'Link your mailbox')}</h2><p className="petit gris">{t('Chaque candidature par e-mail arrive toute prête dans tes brouillons, pièces jointes comprises. Tu n’as plus qu’à appuyer sur Envoyer. Le site ne lit pas tes e-mails.', 'Each e-mail application lands ready in your drafts, attachments included. All you do is press Send. The site does not read your e-mails.')}</p></div>
      <label className="champ">{t('Ton adresse', 'Your address')}<input name="address" type="email" required autoComplete="email" value={address} onChange={e => setAddress(e.target.value)} /></label>
      {provider === 'outlook' ? <p className="note alerte">{t("Les boîtes Outlook, Hotmail et Live ne sont pas encore prises en charge : Microsoft exige une connexion particulière. Utilise une autre adresse pour l'instant.", 'Outlook, Hotmail and Live mailboxes are not supported yet: Microsoft requires a special sign-in. Use another address for now.')}</p> : <>
        {provider === 'autre' && <><div className="moities"><label className="champ">{t('Serveur de réception (IMAP)', 'Incoming server (IMAP)')}<input name="imap" required placeholder="imap.exemple.fr" autoCapitalize="none" spellCheck={false} /></label>
          <label className="champ">{t("Identifiant, s'il est différent de ton adresse", 'Username, if different from your address')}<input name="login" autoCapitalize="none" spellCheck={false} /></label></div></>}
        {help && <div className="note"><b>{t("Il faut un mot de passe d'application", 'You need an app password')}</b><p>{t("C'est un mot de passe fait pour un seul service, que tu peux supprimer quand tu veux. Ton mot de passe habituel ne marchera pas.", 'It is a password made for a single service, which you can delete at any time. Your usual password will not work.')} {t(help.how)}</p><p><a href={help.url} target="_blank" rel="noreferrer">{t('Le créer chez', 'Create it at')} {help.name}</a></p></div>}
        <label className="champ">{help ? t("Mot de passe d'application", 'App password') : t('Mot de passe de la boîte', 'Mailbox password')}<input name="password" type="password" required autoComplete="off" /></label>
        <p className="petit gris">{t("Il est chiffré avant d'être enregistré. Aucun e-mail ne part au moment de la liaison.", 'It is encrypted before being saved. No e-mail is sent when you link your mailbox.')}</p>
        {error && <p className="ko" role="alert">{error}</p>}
        <div><button className="btn main" disabled={pending || !provider}>{pending ? t('Connexion…', 'Connecting…') : t('Relier ma boîte', 'Link my mailbox')}</button></div></>}
    </form>
  )
}
