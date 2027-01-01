'use client'
import { useState, useTransition } from 'react'
import { dropFiles } from '../app/actions'
import type { DocKind } from '../lib/types'
import { useT } from './Lang'

export const MAX = 10 * 1024 * 1024, ACCEPT = '.pdf,.jpg,.jpeg,.png'

export function Upload({ kind, offerId, lang, label, what, className = 'btn', onDone }: { kind: DocKind; offerId?: string; lang?: 'fr' | 'en'; label: string; what?: string; className?: string; onDone?: () => void }) {
  const t = useT(), [pending, start] = useTransition(), [error, setError] = useState('')
  return <>
    <label className={className}>{pending ? t('Envoi…', 'Uploading…') : label}{what && <span className="sr">{t.colon}{what}</span>}
      <input className="sr" type="file" accept={ACCEPT} disabled={pending} onChange={e => {
        const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
        if (file.size > MAX) return setError(t('Fichier de plus de 10 Mo.', 'File over 10 MB.'))
        const form = new FormData(); form.append('files', file); form.append('kind', kind); if (offerId) form.append('offerId', offerId); if (lang) form.append('lang', lang)
        start(async () => { try { const r = await dropFiles(form); setError(r.refused[0] ? `${t('Refusé', 'Refused')}${t.colon}${t(r.refused[0].why)}.` : ''); if (!r.refused.length) onDone?.() } catch { setError(t("L'envoi a échoué. Réessaie.", 'Upload failed. Try again.')) } })
      }} /></label>
    {error && <span className="ko petit" role="alert">{error}</span>}
  </>
}
