import type { Metadata } from 'next'
import Link from 'next/link'
import './accueil.css'
import { Logo } from '../components/Logo'
import { Takeoff } from '../components/Takeoff'
import { TailorDemo } from '../components/TailorDemo'
import { Check, Tile } from '../components/ui'
import { START } from '../lib/answers'
import { currentUser } from '../lib/auth'
import { NAME } from '../lib/brand'
import { demo, matches, nearest, stats } from '../lib/landing'
import { getT } from '../lib/lang'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT(), title = t(`${NAME} : un dossier pour postuler à toutes les compagnies`, `${NAME}: one file to apply to every airline`), description = t('Pilotes : dépose tes pièces une fois, trouve les offres où tu es éligible, adapte ton CV à chaque compagnie et suis toutes tes candidatures.', 'Pilots: upload your documents once, find the jobs you qualify for, tailor your resume to each airline and track every application.')
  return { title, description, openGraph: { title, description, type: 'website', siteName: NAME } }
}

export default async function Home() {
  const t = await getT(), inside = !!(await currentUser()), first = matches(START, t), start = inside ? '/offres' : '/connexion', jobs = first.rows.filter(r => r.sure).slice(0, 3), near = nearest(START, t)
  const scans: [string, string, string][] = [['scan_0412.jpg', t('Certificat médical'), t('Classe 1, jusqu’au 14/09/2027', 'Class 1, until 14 Sep 2027')], ['IMG_2231.jpg', t('Licence'), 'CPL(A) EASA, IR/ME'], ['CV final v3.pdf', 'CV', t('230 h, dont 110 h commandant de bord', '230 h, including 110 h PIC')], ['logbook.pdf', t('Carnet de vol'), t('32 h multimoteur, 41 h IFR', '32 h multi-engine, 41 h IFR')]]
  const list: [string, boolean][] = [[t('Choisir les offres', 'Choose the jobs'), true], [t('Créer le compte carrière', 'Create the career account'), false], [t('Remplir le formulaire', 'Fill in the form'), false], [t('Valider le CV et la lettre', 'Approve the resume and letter'), true], [t('Déposer les pièces', 'Upload the documents'), false], [t('Passer le captcha', 'Solve the captcha'), true], [t('Envoyer les e-mails', 'Send the e-mails'), true], [t('Noter chaque étape dans le suivi', 'Log every step in the tracking'), false]]
  const asks: [string, string][] = [
    [t('C’est pour quels pilotes ?', 'Which pilots is it for?'), t('Pour les pilotes d’avion, du premier poste au changement de compagnie. Les licences EASA, FAA, UK CAA et une vingtaine d’autres autorités sont prises en compte, avec les heures, l’IR, le MCC, le médical et les qualifications de type.', 'For aeroplane pilots, from a first job to a change of airline. EASA, FAA, UK CAA and about twenty other authorities are supported, along with hours, instrument rating, MCC, medical and type ratings.')],
    [t('Les agents postulent-ils déjà sur les sites des compagnies ?', 'Do the agents already apply on airline websites?'), t('Pas encore pour de vrai. Ils savent créer un compte, remplir un formulaire et déposer les pièces, mais ils s’entraînent pour l’instant sur un site d’essai. Les candidatures par e-mail, elles, arrivent dans ta propre boîte, prêtes à envoyer.', 'Not for real yet. They can create an account, fill in a form and upload documents, but for now they train on a test site. Applications by e-mail do land in your own mailbox, ready to send.')],
    [t('Est-ce que le site peut inventer quelque chose dans mon CV ?', 'Could the site make something up in my resume?'), t('Les ajouts viennent de ton dossier : une licence, des heures, une langue que tu as vraiment. Chaque changement s’affiche avant l’envoi, et tu peux le retirer ou le réécrire. Ton CV générique, lui, ne change jamais.', 'What it adds comes from your file: a licence, hours or a language you really have. Every change is shown before sending, and you can remove or rewrite it. Your general resume never changes.')],
    [t('Le site lit-il mes e-mails ?', 'Does the site read my e-mails?'), t('Non. Si tu relies ta boîte, il y dépose tes brouillons et c’est tout. Tu relis et tu appuies sur Envoyer.', 'No. If you link your mailbox, it places your drafts there and nothing else. You read them and press Send.')],
    [t('Que deviennent mes pièces ?', 'What happens to my documents?'), t('Les fichiers et les mots de passe sont chiffrés. Une pièce ne part qu’avec les candidatures que tu as préparées, et tu peux la supprimer à tout moment.', 'Files and passwords are encrypted. A document only leaves with the applications you prepared, and you can delete it at any time.')],
    [t('Et si je ne suis pas encore éligible ?', 'What if I do not qualify yet?'), t('Le site te dit ce qu’il te manque, offre par offre : 40 h, un MCC, un niveau d’anglais. Tu vois ce qui se débloque en premier.', 'The site tells you what is missing, job by job: 40 hours, an MCC, an English level. You see what opens up first.')],
  ]
  const step = (title: string, text: string, panel: React.ReactNode) => <li><div className="etape-texte"><h3>{title}</h3><p>{text}</p></div>{panel}</li>
  return (
    <div className="vitrine">
      <Takeoff first={first} stats={stats()} inside={inside} />
      <section className="trajet" id="parcours"><h2>{t('Du premier scan au premier entretien', 'From first scan to first interview')}</h2>
        <ol>
          {step(t('Dépose tout en vrac', 'Drop everything in'), t('Scans, photos, PDF mélangés : chaque pièce est lue, reconnue et rangée. Tes licences, ton médical et tes heures remplissent ton profil.', 'Scans, photos, mixed PDFs: each document is read, recognised and filed. Your licences, medical and hours fill in your profile.'),
            <div className="panneau tri"><ul>{scans.map(([file, kind, said]) => <li key={file}><code>{file}</code><svg viewBox="0 0 24 10" aria-hidden="true"><path d="M1 5h20M17 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg><span><b>{kind}</b><small>{said}</small></span><i className="rond plein"><Check /></i></li>)}</ul></div>)}
          {step(t('Coche les offres à ta portée', 'Tick the jobs within reach'), t('Chaque annonce est comparée à ton profil. Tu vois celles où tu remplis tout, et ce qu’il te manque pour les autres.', 'Every ad is compared with your profile. You see the ones where you meet everything, and what is missing for the rest.'),
            <div className="panneau choix-offres"><ul>{jobs.map(j => <li key={j.id}><i className="coche"><Check /></i><Tile code={j.code} /><span><b>{j.title}</b><small>{j.airline}, {j.place}</small></span></li>)}{near && <li className="presque"><i className="coche" /><Tile code={near.code} /><span><b>{near.title}</b><small>{near.airline}, <em>{near.gap}</em></small></span></li>}</ul></div>)}
          {step(t('Le même CV partout, ou un par compagnie', 'One resume everywhere, or one per airline'), t('Tu choisis une fois les offres cochées. Le site montre ce que l’annonce demande et que ton CV oublie, puis l’ajoute si tu es d’accord.', 'You choose once the jobs are ticked. The site shows what the ad asks for and your resume forgets, then adds it if you agree.'), <div className="panneau"><TailorDemo items={demo(t)} /></div>)}
          {step(t('Envoie, puis suis tout au même endroit', 'Send, then track it all in one place'), t('Les e-mails arrivent dans tes brouillons, pièces jointes comprises. Chaque candidature garde son étape, ses dates et tes notes.', 'E-mails land in your drafts, attachments included. Each application keeps its stage, its dates and your notes.'),
            <div className="panneau depart-mail"><div className="brouillon"><p><span>{t('À', 'To')}</span>{t('recrutement@air.example', 'pilots@air.example')}</p><p><span>{t('Objet', 'Subject')}</span><b>{t('Candidature pilote, Léa Martin', 'Pilot application, Léa Martin')}</b></p><p className="corps-mail">{t('Madame, Monsieur, je vous adresse ma candidature au poste de copilote. Vous trouverez mon CV et ma lettre ci-joints.', 'Dear Sir or Madam, please accept my application for the First Officer position. My resume and letter are attached.')}</p><p className="jointes"><span>{'CV Léa Martin.pdf'}</span><span>{t('Lettre Air Exemple.pdf', 'Letter Air Exemple.pdf')}</span><span>{t('Licence.pdf', 'Licence.pdf')}</span></p></div>
              <ul className="jalons">{[[t('12 janv.', '12 Jan'), t('Brouillon prêt', 'Draft ready')], [t('12 janv.', '12 Jan'), t('Envoyée par toi', 'Sent by you')], [t('3 févr.', '3 Feb'), t('Entretien', 'Interview')]].map(([d, s]) => <li key={s}><time>{d}</time><b>{s}</b></li>)}</ul></div>)}
        </ol>
        <p className="petit gris exemple">{t('Léa Martin et Air Exemple sont inventés. Les annonces et les critères des étapes 2 et 3 sont réels.', 'Léa Martin and Air Exemple are made up. The ads and requirements in steps 2 and 3 are real.')}</p>
      </section>
      <section className="equipage"><div><div><h2>{t('Tu es PF, les agents sont PM', 'You are PF, the agents are PM')}</h2><p>{t('Comme en équipage : toi aux commandes, eux sur les procédures. Rien ne part sans que tu l’aies décidé.', 'Just like in a crew: you fly, they run the procedures. Nothing goes out unless you decide it.')}</p><p className="petit">{t('Les agents s’entraînent encore sur un site carrière d’essai. Les e-mails arrivent déjà dans ta boîte.', 'The agents still train on a test career site. E-mails already land in your mailbox.')}</p></div>
        <div className="liste-controle"><p>{t('Une candidature, de A à Z', 'One application, start to finish')}</p><ul>{list.map(([what, me]) => <li key={what}><span>{what}</span><i aria-hidden="true" /><b className={me ? 'toi' : undefined}>{me ? t('TOI', 'YOU') : t('AGENT', 'AGENT')}</b></li>)}</ul></div></div></section>
      <section className="questions" id="questions"><h2>{t('Ce que les pilotes demandent', 'Questions pilots ask')}</h2><div>{asks.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
      <section className="appel"><div><h2>{t('Commence par ton CV. Le reste suit.', 'Start with your resume. The rest follows.')}</h2><Link className="btn ambre grand" href={start}>{inside ? t('Voir mes offres', 'See my jobs') : t('Créer mon dossier', 'Create my file')}</Link></div>
        <footer><Logo size={28} /><p>{t(`${NAME} n’est affilié à aucune des compagnies citées. Les offres viennent de leurs pages publiques.`, `${NAME} is not affiliated with any airline mentioned. Jobs come from their public pages.`)} {t('Annuaire établi avec OpenTravelData (CC BY 4.0) et des registres publics.', 'Directory built with OpenTravelData (CC BY 4.0) and public registers.')}</p></footer></section>
    </div>
  )
}
