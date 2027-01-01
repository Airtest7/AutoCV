'use client'
import { useState, useTransition } from 'react'
import { deleteDoc, designLetter, updateLetter } from '../app/actions'
import { makeLetter, POINTS, pointsOf, TONES, type Point, type Tone } from '../lib/make'
import type { Style } from '../lib/style'
import type { Profile } from '../lib/types'
import { useT } from './Lang'
import { Preview, StylePanel } from './Style'
import { Segments } from './ui'
import { Upload } from './Upload'

type File = { id: string; name: string } | null
type L = 'fr' | 'en'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export function LetterStudio({ files, fr, en, cvStyle, own, profile }: { files: Record<L, File>; fr: string; en: string; cvStyle: Style; own: Style | null; profile: Profile }) {
  const t = useT(), [lang, setLang] = useState<L>(t.lang), file = files[lang], [view, setView] = useState<Record<L, 'file' | 'text'>>({ fr: files.fr ? 'file' : 'text', en: files.en ? 'file' : 'text' }), [panel, setPanel] = useState<'texte' | 'style' | 'vue'>('texte')
  const [text, setText] = useState({ fr, en }), [style, setStyle] = useState(own), [saved, setSaved] = useState({ fr, en, style: own }), [pending, start] = useTransition(), [error, setError] = useState(false)
  const can = pointsOf(profile), [tone, setTone] = useState<Tone>('sobre'), [points, setPoints] = useState<Point[]>(can.slice(0, 5)), [mine, setMine] = useState(''), [before, setBefore] = useState<string | null>(null)
  const run = (f: () => Promise<unknown>) => start(async () => { try { await f(); setError(false) } catch { setError(true) } }), dirty = text.fr !== saved.fr || text.en !== saved.en || !same(style, saved.style), put = (v: string) => setText({ ...text, [lang]: v })
  const save = () => run(async () => { if (text.fr !== saved.fr) await updateLetter('', text.fr); if (text.en !== saved.en) await updateLetter('en', text.en); if (!same(style, saved.style)) await designLetter(style); setSaved({ ...text, style }) })
  return (
    <div className="pile" style={{ gap: 20 }}>
      <div className="ligne" style={{ justifyContent: 'space-between' }}><Segments label={t('Langue', 'Language')} value={lang} options={[['fr', t('En français', 'In French')], ['en', t('En anglais', 'In English')]]} onPick={l => { setLang(l); setBefore(null) }} /><span className="petit gris">{lang === 'fr' ? t('Envoyée aux compagnies françaises.', 'Sent to French airlines.') : t('Envoyée à toutes les autres compagnies.', 'Sent to every other airline.')}</span></div>
      <div className="choix-duo" role="radiogroup" aria-label={t('Lettre envoyée aux compagnies', 'Letter sent to airlines')}>
        <button type="button" role="radio" aria-checked={view[lang] === 'text'} onClick={() => setView({ ...view, [lang]: 'text' })}><b>{t('Créée ici', 'Built here')}</b><span>{t('Générée avec ton profil, adaptée au nom de chaque compagnie', 'Generated from your profile, adapted to each airline’s name')}</span>{!file && <em>{t('C’est elle qui part', 'This one is sent')}</em>}</button>
        <button type="button" role="radio" aria-checked={view[lang] === 'file'} onClick={() => setView({ ...view, [lang]: 'file' })}><b>{t('Mon fichier', 'My file')}</b><span>{file ? file.name : t('Dépose ton PDF, il part tel quel', 'Upload your PDF, sent as is')}</span>{file && <em>{t('C’est lui qui part', 'This one is sent')}</em>}</button>
      </div>
      {error && <p className="ko" role="alert">{t("Le changement n'a pas été enregistré. Réessaie.", 'The change was not saved. Try again.')}</p>}
      {view[lang] === 'file' ? <section className="carte pad pile">{file ? <><div><a href={`/pieces/${file.id}`} target="_blank"><b>{file.name}</b></a><p className="petit gris">{t('Ton fichier part tel quel, avec ta mise en page.', 'Your file is sent as is, with your own layout.')}</p></div><div className="ligne"><Upload key={lang} kind="lettre" lang={lang} label={t('Remplacer', 'Replace')} /><button className="lien rouge" disabled={pending} onClick={() => run(async () => { await deleteDoc(file.id); setView({ ...view, [lang]: 'text' }) })}>{t('Retirer et utiliser la lettre créée ici', 'Remove it and use the letter built here')}</button></div><Preview label={file.name} body={{ kind: 'piece', id: file.id }} /></>
        : <><div><b>{t('Dépose ta lettre', 'Upload your letter')}</b><p className="petit gris">{t('En PDF, avec la mise en page que tu veux. La même part à toutes les compagnies.', 'As PDF, with any layout you like. The same one goes to every airline.')}</p></div><div><Upload key={lang} kind="lettre" lang={lang} label={t('Ajouter ma lettre', 'Add my letter')} className="btn main" /></div></>}</section>
        : <section className="studio">
          <div className="studio-barre"><div className="seulement-mobile"><Segments label={t('Affichage', 'View')} value={panel} options={[['texte', t('Texte', 'Text')], ['style', 'Style'], ['vue', t('Aperçu', 'Preview')]]} onPick={setPanel} /></div><div className="sauf-mobile"><Segments label={t('Réglages', 'Settings')} value={panel === 'vue' ? 'texte' : panel} options={[['texte', t('Texte', 'Text')], ['style', 'Style']]} onPick={setPanel} /></div><button className="btn main" disabled={pending || !dirty} onClick={save}>{pending ? t('Un instant…', 'One moment…') : dirty ? t('Enregistrer', 'Save') : t('Enregistrée', 'Saved')}</button></div>
          <div className={`studio-corps vue-${panel}`}>
            <div className="studio-reglages">{panel === 'style' ? <div className="pile" style={{ gap: 22 }}><div className="liste plate"><label className="reglage">{t('Même style que mon CV', 'Same style as my resume')}<input type="checkbox" className="bascule" checked={!style} onChange={e => setStyle(e.target.checked ? null : cvStyle)} /></label></div>{style && <StylePanel style={style} onChange={setStyle} hasPhoto={false} letter />}</div>
              : <div className="pile" style={{ gap: 20 }}>
                <details className="carte generateur" open={text[lang] === (lang === 'fr' ? fr : en)}><summary>{t('Générer ma lettre', 'Generate my letter')}</summary><div className="pile">
                  <div><p className="petit gris" style={{ marginBottom: 6 }}>{t('Ton', 'Tone')}</p><Segments label={t('Ton', 'Tone')} value={tone} options={(Object.keys(TONES) as Tone[]).map(k => [k, t(TONES[k][0], TONES[k][1])])} onPick={setTone} /></div>
                  {can.length > 0 ? <div><p className="petit gris" style={{ marginBottom: 8 }}>{t('À mettre en avant', 'What to highlight')}</p><div className="puces">{can.map(k => <button key={k} type="button" aria-pressed={points.includes(k)} onClick={() => setPoints(points.includes(k) ? points.filter(x => x !== k) : [...points, k])}>{t(POINTS[k][0], POINTS[k][1])}</button>)}</div></div> : <p className="petit gris">{t('Remplis ton profil et la lettre parlera de tes heures, de ta formation et de tes qualifications.', 'Fill in your profile and the letter will mention your hours, training and ratings.')}</p>}
                  <label className="champ">{t('Une phrase à toi, si tu veux', 'A sentence of your own, if you like')}<textarea style={{ minHeight: 72 }} value={mine} maxLength={1200} placeholder={lang === 'fr' ? 'J’ai découvert l’aviation en planeur, à quinze ans.' : 'I discovered flying in gliders when I was fifteen.'} onChange={e => setMine(e.target.value)} /></label>
                  <div className="ligne"><button type="button" className="btn main" onClick={() => { setBefore(text[lang]); put(makeLetter(profile, lang, { tone, points, own: mine })) }}>{t('Générer', 'Generate')}</button>{before !== null && before !== text[lang] && <button type="button" className="lien" onClick={() => { put(before); setBefore(null) }}>{t('Revenir au texte d’avant', 'Back to the previous text')}</button>}</div>
                </div></details>
                <div className="pile" style={{ gap: 8 }}><textarea className="haute" aria-label={t('Texte de la lettre', 'Letter text')} value={text[lang]} onChange={e => put(e.target.value)} /><p className="petit gris">{t('Les mots entre accolades se remplissent seuls pour chaque compagnie.', 'Words in braces are filled in for each airline.')}</p></div></div>}</div>
            <div className="studio-vue"><Preview label={t('Ta lettre', 'Your letter')} body={{ kind: 'lettre', text: text[lang], style: style ?? cvStyle, lang }} /><p className="petit gris">{t('Exemple avec une compagnie fictive.', 'Example with a made-up airline.')}</p></div>
          </div></section>}
    </div>
  )
}
