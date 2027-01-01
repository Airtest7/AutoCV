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

export function MailboxForm({ box, suggested }: { box: { address: string; live: boolean } | null; suggested: string }) {
  const t = useT(), [address, setAddress] = useState(suggested), [pending, start] = useTransition(), [error, setError] = useState(''), [sure, setSure] = useState(false)
  const provider = providerOf(address), help = provider && HELP[provider]
  const run = (f: () => Promise<string | null | void>) => start(async () => { try { setError(t((await f()) || '')) } catch { setError(t("Ça n'a pas marché. Réessaie.", 'It did not work. Try again.')) } })
  if (box) return (
    <div className="pile" style={{ gap: 24 }}>
      <section className="carte pad pile">
        <div><h2>{box.address}</h2><p className="petit gris">{t("Ta boîte est reliée. Un e-mail d'essai t'a été envoyé au moment de la liaison : regarde s'il est bien arrivé.", 'Your mailbox is linked. A trial e-mail was sent to you when you linked it: check that it arrived.')}</p></div>
        <div><button className="lien rouge" disabled={pending} onClick={() => run(unlinkMailbox)}>{t('Délier cette boîte', 'Unlink this mailbox')}</button></div>
      </section>
      <section className="carte pad pile">
        <div><h2>{box.live ? t('Les envois réels sont activés', 'Real sending is on') : t('Les envois réels sont coupés', 'Real sending is off')}</h2>
          <p className="petit gris">{box.live ? t("Les candidatures par e-mail que tu envoies arrivent vraiment chez les opérateurs. Ce qui a déjà servi d'essai peut être envoyé pour de vrai.", 'The e-mail applications you send really reach the operators. Anything sent as a trial can now be sent for real.') : t("Pour l'instant, tes e-mails n'arrivent que dans une boîte de test. Une fois activés, ils partiront vraiment chez les opérateurs que tu coches, et rien ne pourra les rappeler.", 'For now your e-mails only reach a test mailbox. Once on, they really go to the operators you tick and cannot be called back.')} {t('Les candidatures sur les sites carrière restent en test.', 'Applications on career sites are still in test mode.')}</p></div>
        {box.live ? <div><button className="btn" disabled={pending} onClick={() => run(() => setRealMail(false))}>{t('Couper les envois réels', 'Turn real sending off')}</button></div>
          : <><label className="ligne" style={{ flexWrap: 'nowrap' }}><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} /><span>{t("J'ai reçu l'e-mail d'essai, et je veux que mes prochains e-mails partent vraiment.", 'I received the trial e-mail and I want my next e-mails to be really sent.')}</span></label>
            <div><button className="btn main" disabled={!sure || pending} onClick={() => run(() => setRealMail(true))}>{t('Activer les envois réels', 'Turn real sending on')}</button></div></>}
      </section>
      {error && <p className="ko" role="alert">{error}</p>}
    </div>
  )
  return (
    <form className="carte pad pile" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => linkMailbox(f)) }}>
      <div><h2>{t('Relie ta boîte e-mail', 'Link your mailbox')}</h2><p className="petit gris">{t('Tes candidatures partiront de ton adresse, et les réponses y arriveront. Le site ne lit pas tes e-mails.', 'Your applications go out from your address and replies come back to it. The site does not read your e-mails.')}</p></div>
      <label className="champ">{t('Ton adresse', 'Your address')}<input name="address" type="email" required autoComplete="email" value={address} onChange={e => setAddress(e.target.value)} /></label>
      {provider === 'outlook' ? <p className="note alerte">{t("Les boîtes Outlook, Hotmail et Live ne sont pas encore prises en charge : Microsoft exige une connexion particulière. Utilise une autre adresse pour l'instant.", 'Outlook, Hotmail and Live mailboxes are not supported yet: Microsoft requires a special sign-in. Use another address for now.')}</p> : <>
        {provider === 'autre' && <><div className="duo"><label className="champ">{t("Serveur d'envoi (SMTP)", 'Outgoing server (SMTP)')}<input name="host" required placeholder="smtp.exemple.fr" autoCapitalize="none" spellCheck={false} /></label><label className="champ">Port<select name="port" defaultValue="465"><option>465</option><option>587</option></select></label></div>
          <label className="champ">{t("Identifiant, s'il est différent de ton adresse", 'Username, if different from your address')}<input name="login" autoCapitalize="none" spellCheck={false} /></label></>}
        {help && <div className="note"><b>{t("Il faut un mot de passe d'application", 'You need an app password')}</b><p>{t("C'est un mot de passe fait pour un seul service, que tu peux supprimer quand tu veux. Ton mot de passe habituel ne marchera pas.", 'It is a password made for a single service, which you can delete at any time. Your usual password will not work.')} {t(help.how)}</p><p><a href={help.url} target="_blank" rel="noreferrer">{t('Le créer chez', 'Create it at')} {help.name}</a></p></div>}
        <label className="champ">{help ? t("Mot de passe d'application", 'App password') : t('Mot de passe de la boîte', 'Mailbox password')}<input name="password" type="password" required autoComplete="off" /></label>
        <p className="petit gris">{t("Il est chiffré avant d'être enregistré. En reliant ta boîte, tu t'envoies un e-mail d'essai à toi-même. Rien ne part ailleurs.", 'It is encrypted before being saved. Linking your mailbox sends a trial e-mail to yourself and nowhere else.')}</p>
        {error && <p className="ko" role="alert">{error}</p>}
        <div><button className="btn main" disabled={pending || !provider}>{pending ? t('Essai en cours…', 'Trying…') : t('Relier et envoyer un essai', 'Link and send a trial')}</button></div></>}
    </form>
  )
}
