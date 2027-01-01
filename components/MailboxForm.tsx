'use client'
import { useState, useTransition } from 'react'
import { linkMailbox, setRealMail, unlinkMailbox } from '../app/actions'
import { providerOf, type Provider } from '../lib/providers'

const HELP: Partial<Record<Provider, { name: string; url: string; how: string }>> = {
  gmail: { name: 'Gmail', url: 'https://myaccount.google.com/apppasswords', how: 'Il faut que la validation en deux étapes soit activée sur ton compte Google.' },
  icloud: { name: 'iCloud', url: 'https://account.apple.com', how: 'Ouvre « Connexion et sécurité », puis « Mots de passe pour application ».' },
  yahoo: { name: 'Yahoo', url: 'https://login.yahoo.com/account/security', how: "Cherche « Mot de passe d'application » dans la sécurité du compte." },
}

export function MailboxForm({ box, suggested }: { box: { address: string; live: boolean } | null; suggested: string }) {
  const [address, setAddress] = useState(suggested), [pending, start] = useTransition(), [error, setError] = useState(''), [sure, setSure] = useState(false)
  const provider = providerOf(address), help = provider && HELP[provider]
  const run = (f: () => Promise<string | null | void>) => start(async () => { try { setError((await f()) ?? '') } catch { setError("Ça n'a pas marché. Réessaie.") } })
  if (box) return (
    <div className="pile" style={{ gap: 24 }}>
      <section className="carte pad pile">
        <div><h2>{box.address}</h2><p className="petit gris">Ta boîte est reliée. Un e-mail d'essai vient de t'être envoyé au moment de la liaison : regarde s'il est bien arrivé.</p></div>
        <div><button className="lien rouge" disabled={pending} onClick={() => run(unlinkMailbox)}>Délier cette boîte</button></div>
      </section>
      <section className="carte pad pile">
        <div><h2>{box.live ? 'Les envois réels sont activés' : 'Les envois réels sont coupés'}</h2>
          <p className="petit gris">{box.live ? "Les candidatures par e-mail que tu envoies arrivent vraiment chez les opérateurs. Ce qui a déjà servi d'essai peut être envoyé pour de vrai." : "Pour l'instant, tes e-mails n'arrivent que dans une boîte de test. Une fois activés, ils partiront vraiment chez les opérateurs que tu coches, et rien ne pourra les rappeler."} Les candidatures sur les sites carrière restent en test.</p></div>
        {box.live ? <div><button className="btn" disabled={pending} onClick={() => run(() => setRealMail(false))}>Couper les envois réels</button></div>
          : <><label className="ligne" style={{ flexWrap: 'nowrap' }}><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} /><span>J'ai reçu l'e-mail d'essai, et je veux que mes prochains e-mails partent vraiment.</span></label>
            <div><button className="btn main" disabled={!sure || pending} onClick={() => run(() => setRealMail(true))}>Activer les envois réels</button></div></>}
      </section>
      {error && <p className="ko" role="alert">{error}</p>}
    </div>
  )
  return (
    <form className="carte pad pile" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => linkMailbox(f)) }}>
      <div><h2>Relie ta boîte e-mail</h2><p className="petit gris">Tes candidatures partiront de ton adresse, et les réponses y arriveront. Le site ne lit pas tes e-mails.</p></div>
      <label className="champ">Ton adresse<input name="address" type="email" required autoComplete="email" value={address} onChange={e => setAddress(e.target.value)} /></label>
      {provider === 'outlook' ? <p className="note alerte">Les boîtes Outlook, Hotmail et Live ne sont pas encore prises en charge : Microsoft exige une connexion particulière. Utilise une autre adresse pour l'instant.</p> : <>
        {provider === 'autre' && <><div className="duo"><label className="champ">Serveur d'envoi (SMTP)<input name="host" required placeholder="smtp.exemple.fr" autoCapitalize="none" spellCheck={false} /></label><label className="champ">Port<select name="port" defaultValue="465"><option>465</option><option>587</option></select></label></div>
          <label className="champ">Identifiant, s'il est différent de ton adresse<input name="login" autoCapitalize="none" spellCheck={false} /></label></>}
        {help && <div className="note"><b>Il faut un mot de passe d'application</b><p>C'est un mot de passe fait pour un seul service, que tu peux supprimer quand tu veux. Ton mot de passe habituel ne marchera pas. {help.how}</p><p><a href={help.url} target="_blank" rel="noreferrer">Le créer chez {help.name}</a></p></div>}
        <label className="champ">{help ? "Mot de passe d'application" : 'Mot de passe de la boîte'}<input name="password" type="password" required autoComplete="off" /></label>
        <p className="petit gris">Il est chiffré avant d'être enregistré. En reliant ta boîte, tu t'envoies un e-mail d'essai à toi-même. Rien ne part ailleurs.</p>
        {error && <p className="ko" role="alert">{error}</p>}
        <div><button className="btn main" disabled={pending || !provider}>{pending ? 'Essai en cours…' : 'Relier et envoyer un essai'}</button></div></>}
    </form>
  )
}
