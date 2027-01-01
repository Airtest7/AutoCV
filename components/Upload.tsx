'use client'
import { useState, useTransition } from 'react'
import { dropFiles } from '../app/actions'
import type { DocKind } from '../lib/types'

export const MAX = 10 * 1024 * 1024, ACCEPT = '.pdf,.jpg,.jpeg,.png'

export function Upload({ kind, offerId, label, what, className = 'btn', onDone }: { kind: DocKind; offerId?: string; label: string; what?: string; className?: string; onDone?: () => void }) {
  const [pending, start] = useTransition(), [error, setError] = useState('')
  return <>
    <label className={className}>{pending ? 'Envoi…' : label}{what && <span className="sr"> : {what}</span>}
      <input className="sr" type="file" accept={ACCEPT} disabled={pending} onChange={e => {
        const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
        if (file.size > MAX) return setError('Fichier de plus de 10 Mo.')
        const form = new FormData(); form.append('files', file); form.append('kind', kind); if (offerId) form.append('offerId', offerId)
        start(async () => { try { const r = await dropFiles(form); setError(r.refused[0] ? `Refusé : ${r.refused[0].why}.` : ''); if (!r.refused.length) onDone?.() } catch { setError("L'envoi a échoué. Réessaie.") } })
      }} /></label>
    {error && <span className="ko petit" role="alert">{error}</span>}
  </>
}
