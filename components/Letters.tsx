'use client'
import { useState, useTransition } from 'react'
import { updateLetter } from '../app/actions'

export function Letters({ fr, en }: { fr: string; en: string }) {
  const [lang, setLang] = useState<'fr' | 'en'>('fr'), [text, setText] = useState({ fr, en }), [saved, setSaved] = useState({ fr, en })
  const [pending, start] = useTransition(), [error, setError] = useState(false), dirty = text[lang] !== saved[lang]
  return (
    <section className="panneau"><h2>Lettre de motivation</h2>
      <div className="pile" style={{ gap: 12 }}>
        <div className="choix">{(['fr', 'en'] as const).map(l => <label key={l}><input type="radio" name="langue" checked={lang === l} onChange={() => setLang(l)} /><span>{l === 'fr' ? 'Français' : 'Anglais'}</span></label>)}</div>
        <p className="discret">Les mots entre accolades se remplissent seuls pour chaque offre. Tu peux aussi adapter la lettre offre par offre.</p>
        <textarea aria-label="Texte de la lettre" rows={16} value={text[lang]} onChange={e => setText({ ...text, [lang]: e.target.value })} />
        {error && <p className="erreur" role="alert">La lettre n'a pas été enregistrée. Réessaie.</p>}
        <div><button className="btn" disabled={!dirty || pending} onClick={() => start(async () => { try { await updateLetter(lang === 'fr' ? '' : 'en', text[lang]); setSaved({ ...saved, [lang]: text[lang] }); setError(false) } catch { setError(true) } })}>{dirty ? 'Enregistrer la lettre' : 'Lettre enregistrée'}</button></div>
      </div>
    </section>
  )
}
