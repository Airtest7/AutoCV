# Auto CV pilote

Un pilote dépose son dossier une fois. Le site trouve les offres où il est éligible, puis des agents créent les comptes, remplissent les formulaires et envoient les pièces.

## Lancer

Il faut Node 22.13 ou plus récent et Google Chrome.

```
npm install
npm run dev
```

Ouvre http://localhost:3000. La commande lance trois programmes : le site, l'agent, et un site carrière de test (port 4100).

**Mode test.** Les agents ne postulent que sur le site de test. Aucune compagnie ne reçoit de dossier. La cible est choisie dans `agent/process.ts`.

**Adaptation par l'IA.** Mets une clé de l'API Claude dans `.env.local` (`ANTHROPIC_API_KEY=...`), à créer sur https://platform.claude.com/settings/keys. Sans clé, tout le reste fonctionne. Le modèle est choisi dans `lib/tailor.ts` ; il impose une conservation des données de 30 jours chez Anthropic, à mentionner dans la politique de confidentialité.

Autres commandes : `npm test`, `npm run typecheck`, `npm run build`. Les réglages sont dans `.env.example`.

## Où trouver quoi

| Dossier | Contenu |
| --- | --- |
| `app`, `components` | Pages et interface |
| `lib/offers.ts` | Offres et critères, avec la page officielle et la date de relevé |
| `lib/eligibility.ts` | Moteur d'éligibilité |
| `lib/checklist.ts` | Liste guidée des pièces, et quelles compagnies s'en servent |
| `lib/extract.ts` | Tri des pièces et lecture du CV |
| `lib/cv.ts`, `lib/pdf.ts` | Contenu du CV et fabrication des PDF |
| `lib/tailor.ts`, `agent/propose.ts` | Versions adaptées par l'IA |
| `agent/live.ts` | Vérification en direct : la page est montrée au candidat, ses gestes sont rejoués |
| `agent/fields.ts` | Association entre les champs d'un formulaire et le profil |
| `agent/run.ts` | Parcours d'un site carrière |
| `testsite` | Site carrière fictif |

## Règles suivies par les agents

- Une question inconnue n'est jamais devinée : l'agent la pose au candidat, puis réutilise la réponse partout.
- Seules les offres dont tous les critères sont remplis peuvent partir. Le serveur le revérifie.
- Un envoi commencé n'est jamais rejoué automatiquement.
- Un captcha est validé par le candidat, dans le site, et l'agent reprend aussitôt. Il n'est jamais contourné.
- Une version écrite par l'IA ne part qu'après validation. Les nombres absents du dossier sont signalés.
- Les pièces et les mots de passe des comptes créés sont chiffrés (AES-256-GCM).

## Avant une mise en ligne

- Brancher de vrais sites carrière, avec l'accord des compagnies ou après lecture de leurs conditions d'utilisation.
- Recevoir les e-mails de confirmation des comptes créés.
- Remplacer la liste d'offres manuelle par une collecte régulière.
- Ajouter la réinitialisation du mot de passe, la suppression du compte et le volet RGPD.
