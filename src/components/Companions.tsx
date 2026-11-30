import { useEffect, useState } from 'react'
import { listProgress, myUserId, type Progress } from '../sync/remote'
import { useRemote } from '../sync/useRemote'
import { plural } from '../lib/format'

interface Person {
  userId: string
  name: string
  line: string
  done: number
}

/** Qué está haciendo cada persona del grupo: su ejercicio actual y cuánto lleva. */
function summarize(rows: Progress[], me: string | null): Person[] {
  const byUser = new Map<string, Progress[]>()
  for (const row of rows) {
    if (row.user_id === me) continue
    byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row])
  }
  return [...byUser.entries()].map(([userId, list]) => {
    const name = list[0].profiles?.name ?? 'Alguien'
    const done = list.reduce((n, r) => n + r.done, 0)
    if (list.some((r) => r.finished)) {
      return { userId, name, done, line: `Terminó, ${plural(done, 'serie', 'series')}` }
    }
    const started = list.filter((r) => r.done > 0).sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    const current = started[0] ?? [...list].filter((r) => r.exercise).sort((a, b) => a.position - b.position)[0]
    if (!current || current.done === 0) return { userId, name, done, line: 'Recién empezando' }
    const last = current.last_set ? `. Última: ${current.last_set}` : ''
    return { userId, name, done, line: `${current.exercise}, ${current.done} de ${current.total}${last}` }
  })
}

export function Companions({ sessionId, groupName }: { sessionId: string; groupName: string | null }) {
  const [me, setMe] = useState<string | null>(null)
  useEffect(() => {
    myUserId().then(setMe, () => undefined)
  }, [])
  const { data, error } = useRemote(() => listProgress(sessionId), [sessionId], ['session_progress'])
  const people = summarize(data ?? [], me)

  return (
    <section className="companions" aria-label="Cómo van los demás" aria-live="polite">
      <h2 className="heading">{groupName ? `Con ${groupName}` : 'Con tu grupo'}</h2>
      {error === 'offline' && <p className="quiet small">Sin internet. Lo que anotes se compartirá al volver la señal.</p>}
      {!error && data && people.length === 0 && <p className="quiet small">Todavía no se une nadie más. Les aparecerá en su app al entrar al grupo.</p>}
      {people.map((p) => (
        <div key={p.userId} className="companion">
          <span className="companion__name">{p.name}</span>
          <span className="companion__line">{p.line}</span>
        </div>
      ))}
    </section>
  )
}
