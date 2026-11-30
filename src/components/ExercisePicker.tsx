import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db, type Measure } from '../data/db'
import { createExercise } from '../data/actions'
import { Sheet } from './Sheet'

const MEASURES: Array<[Measure, boolean, string, string]> = [
  ['peso', false, 'Con peso', 'barra o máquina: kilos y repeticiones'],
  ['peso', true, 'Con mancuernas', 'anotas el peso de cada mancuerna'],
  ['reps', false, 'Sin peso', 'sólo repeticiones'],
  ['tiempo', false, 'Por tiempo', 'segundos']
]

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

export function ExercisePicker({
  exclude = [],
  onPick,
  onClose
}: {
  exclude?: string[]
  onPick: (exerciseId: string) => void
  onClose: () => void
}) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), [])
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)

  const results = useMemo(() => {
    const q = normalize(query)
    return (exercises ?? []).filter((e) => !exclude.includes(e.id) && normalize(e.name).includes(q))
  }, [exercises, query, exclude])

  const exact = (exercises ?? []).some((e) => normalize(e.name) === normalize(query))

  if (creating) {
    return (
      <Sheet title={`¿Cómo se mide ${query.trim()}?`} onClose={onClose}>
        <ul className="list">
          {MEASURES.map(([measure, perDumbbell, title, detail]) => (
            <li key={title}>
              <button
                type="button"
                className="item"
                onClick={async () => onPick(await createExercise(query, measure, perDumbbell))}
              >
                <span className="item__main">
                  <span className="item__title">{title}</span>
                  <span className="item__meta">{detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    )
  }

  return (
    <Sheet title="Agregar ejercicio" onClose={onClose}>
      <input
        className="input"
        placeholder="Buscar o escribir uno nuevo"
        autoFocus
        aria-label="Buscar ejercicio"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="list" style={{ marginTop: 8 }}>
        {query.trim() && !exact && (
          <li>
            <button type="button" className="item" onClick={() => setCreating(true)}>
              <span className="item__main">
                <span className="item__title" style={{ color: 'var(--lago)', fontWeight: 500 }}>
                  Crear «{query.trim()}»
                </span>
              </span>
            </button>
          </li>
        )}
        {results.map((e) => (
          <li key={e.id}>
            <button type="button" className="item" onClick={() => onPick(e.id)}>
              <span className="item__main">
                <span className="item__title">{e.name}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
