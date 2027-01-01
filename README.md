# Wingsent

Un pilote dépose son dossier une fois. Le site trouve les offres où il est éligible, puis des agents créent les comptes, remplissent les formulaires et envoient les pièces.

## Lancer

Il faut Node 22.13 ou plus récent et Google Chrome.

```
npm install
npm run dev
```

Ouvre http://localhost:3000. La commande lance trois programmes : le site, l'agent, et un site carrière de test (port 4100) avec sa boîte e-mail de test (port 4125).

**Mode test.** Les agents ne remplissent que les formulaires du site de test (cible dans `agent/process.ts`). Sans boîte reliée, les e-mails arrivent dans la boîte de test.

**Brouillons.** Quand le candidat relie sa boîte (« E-mails », mot de passe d'application), chaque e-mail préparé est rangé dans ses brouillons, pièces jointes comprises. Il relit et appuie lui-même sur Envoyer. Le site ne lit rien dans la boîte. L'envoi direct par le site existe aussi, coupé par défaut. Outlook n'est pas encore pris en charge.

**Boîte du candidat.** Gmail, iCloud et Yahoo demandent un mot de passe d'application. Les autres fournisseurs se règlent à la main (serveur SMTP, port 465 ou 587). Outlook, Hotmail et Live ne sont pas pris en charge : Microsoft exige OAuth.

**Annuaire.** Une fois par mois, l'agent lit les listes publiques d'opérateurs (Wikidata, FAA Part 135, CAA britannique, ministère américain des Transports pour le Canada, DGAC), cherche le site de ceux qui n'en ont pas et vérifie que la page est bien la leur. Sur chaque site, il relève la page de recrutement et les seules adresses de service, jamais une adresse au nom d'une personne. Les sites qui refusent la lecture automatique sont laissés de côté. `npm run collect -- --out=releve/releve.json` écrit un relevé que l'agent charge à son démarrage. Le dossier `releve` ne va pas sur GitHub.

**Offres en ligne.** L'agent cherche les annonces de pilote deux fois par jour : systèmes de recrutement connus (`lib/sources.json`), services publics de l'emploi et pages de recrutement de l'annuaire. Il lit des pages publiques, à un rythme lent, respecte `robots.txt` et ne garde que le titre, le lieu, le lien et les critères. Une annonce qui disparaît est retirée. `npm run collect` lance une recherche tout de suite, `COLLECT=0` la coupe. Les critères sont lus par des règles : l'écran invite à vérifier l'annonce.

**Nom et logo.** Le nom du site est écrit une seule fois, dans `lib/brand.ts`. Le logo est dans `components/Logo.tsx` et `app/icon.svg`.

**Dépôt en vrac.** Chaque fichier est lu, reconnu d'après son contenu puis son nom, et rangé. Un PDF de 12 pages au plus qui réunit plusieurs pièces est découpé, et le candidat peut le remettre en un seul fichier. Les photos de travers sont redressées. La bande lisible d'un passeport donne l'identité seulement si ses chiffres de contrôle sont justes.

**CV et lettre.** Le candidat dépose les siens ou les crée ici : cinq modèles, six polices, couleur, taille, marges, photo, A4 ou Letter. Un CV créé ici est redessiné à chaque envoi avec le profil du moment. La lettre ne cite que des faits du profil. Les polices sont dans `assets/fonts`, avec leurs licences.

**Lecture automatique.** Un CV, un carnet ou un certificat médical lisible remplit le profil. La lecture (texte du PDF, sinon OCR) se fait sur la machine. Une valeur saisie par le candidat n'est jamais remplacée. Le lecteur comprend les tableaux et les libellés français, EASA et FAA. Les heures sur une qualification de type remplissent seules CS-25, jet, turbine et équipage. Un carnet manuscrit demande l'IA, donc une clé.

**Langues.** L'interface existe en français et en anglais. Chaque texte s'écrit `t('français', 'English')` ; les libellés partagés sont traduits dans `lib/en.ts`, et un test vérifie qu'il n'en manque pas.

**Adaptation par l'IA.** Mets une clé de l'API Claude dans `.env.local` (`ANTHROPIC_API_KEY=...`), à créer sur https://platform.claude.com/settings/keys. Sans clé, tout le reste fonctionne. Le modèle est choisi dans `lib/tailor.ts` ; il impose une conservation des données de 30 jours chez Anthropic, à mentionner dans la politique de confidentialité.

Autres commandes : `npm test`, `npm run typecheck`, `npm run build`. Les réglages sont dans `.env.example`.

## Où trouver quoi

| Dossier | Contenu |
| --- | --- |
| `app`, `components` | Pages et interface |
| `lib/offers.ts` | Offres et critères, avec la page officielle et la date de relevé |
| `agent/collect.ts`, `lib/ats.ts`, `lib/posting.ts` | Recherche des annonces en ligne, lecteurs par système de recrutement, lecture des critères |
| `lib/sources.json` | Listes d'offres connues |
| `agent/directory.ts`, `lib/lists.ts`, `lib/contacts.ts` | Annuaire : listes officielles, recherche des sites, adresses de service |
| `lib/catalog.ts` | Toutes les offres réunies, et les questions qui en débloquent le plus |
| `lib/operators.json` | Annuaire de 845 opérateurs, établi à partir d'OpenTravelData (CC BY 4.0) et de recherches : nom, code, pays, page de recrutement (379), e-mail (26), et 1 si l'adresse ne sert qu'aux questions. Il dit qui existe, pas qui recrute |
| `lib/eligibility.ts` | Moteur d'éligibilité |
| `lib/checklist.ts` | Liste guidée des pièces, et celles qui manquent à une offre |
| `lib/profile.ts` | Calcul des heures (ME, SE, CS-23, CS-25), déductions et cohérence |
| `lib/hours.ts`, `lib/aircraft.ts` | Lecture des heures dans un texte, et avions reconnus |
| `components/Tracking.tsx` | Suivi des candidatures, envoyées par un agent ou ailleurs |
| `lib/i18n.ts`, `lib/en.ts` | Français et anglais |
| `lib/extract.ts`, `lib/read.ts`, `lib/ocr.ts`, `agent/read.ts` | Tri des pièces et lecture automatique |
| `components/MailDesk.tsx`, `lib/mail-parts.ts` | Composer un e-mail sur une seule page : infos et pièces à cocher, texte à côté, pour une ou plusieurs compagnies |
| `lib/mail.ts`, `agent/mail.ts` | Candidature par e-mail : modèle, pièces choisies, envoi |
| `lib/drafts.ts`, `lib/smtp.ts`, `lib/providers.ts` | Boîte du candidat : brouillons, envoi direct, serveurs |
| `lib/recognize.ts`, `lib/intake.ts` | Type de chaque pièce, découpe d'un PDF, rangement de son contenu |
| `lib/cv.ts`, `lib/make.ts`, `lib/style.ts`, `lib/pdf.ts`, `lib/render.ts` | CV et lettre : contenu, styles, fabrication des PDF |
| `lib/tailor.ts`, `agent/propose.ts` | Versions adaptées par l'IA |
| `agent/live.ts` | Vérification en direct : la page est montrée au candidat, ses gestes sont rejoués |
| `agent/fields.ts` | Association entre les champs d'un formulaire et le profil |
| `agent/run.ts` | Parcours d'un site carrière |
| `testsite` | Site carrière et boîtes e-mail fictifs |

## Règles suivies par les agents

- Une question inconnue n'est jamais devinée : l'agent la pose au candidat, puis réutilise la réponse partout.
- Seules les offres dont tous les critères sont remplis peuvent partir. Le serveur le revérifie.
- Un e-mail ne contient que le texte et les pièces choisis par le candidat.
- Un envoi commencé n'est jamais rejoué automatiquement.
- Un captcha est validé par le candidat, dans le site, et l'agent reprend aussitôt. Il n'est jamais contourné.
- Une version écrite par l'IA ne part qu'après validation. Les nombres absents du dossier sont signalés.
- Les pièces et les mots de passe des comptes créés sont chiffrés (AES-256-GCM).

## Avant une mise en ligne

- Brancher de vrais sites carrière, avec l'accord des compagnies ou après lecture de leurs conditions d'utilisation.
- Remplacer les mots de passe d'application par une connexion OAuth (Google, Microsoft).
- Recevoir les e-mails de confirmation des comptes créés.
- Vérifier les conditions d'utilisation des sites lus par le collecteur, et le faire tourner une seule fois pour tous les candidats.
- Ajouter la réinitialisation du mot de passe, la suppression du compte et le volet RGPD.
