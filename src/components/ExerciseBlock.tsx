import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Exercise, SetLog } from '../data/db'
import { addSet, toggleSet } from '../data/actions'
import { setParts } from '../lib/format'
import { CheckIcon } from './Icons'
import { SetEditor } from './SetEditor'
import { Sheet } from './Sheet'

interface Props {
  workoutId: string
  exercise: Exercise
  sets: SetLog[]
  onRemove?: () => void
}

/** Un ejercicio con sus series: tocar el círculo la marca, tocar los números la corrige. */
export function ExerciseBlock({ workoutId, exercise, sets, onRemove }: Props) {
  const [editing, setEditing] = useState<SetLog | null>(null)
  const [options, setOptions] = useState(false)
  const ordered = [...sets].sort((a, b) => a.index - b.index)
  const firstTime = exercise.measure === 'peso' && ordered.length > 0 && ordered.every((s) => !s.weight && !s.done)

  return (
    <section className="exercise" aria-label={exercise.name}>
      <h2 className="exercise__name">
        <button type="button" className="exercise__name-button" onClick={() => setOptions(true)}>
          {exercise.name}
        </button>
      </h2>
      {firstTime && <p className="exercise__hint">Toca una serie para poner el peso. La próxima vez ya vendrá anotado.</p>}
      <div>
        {ordered.map((set, i) => {
          const { numbers, unit } = setParts(exercise.measure, set.weight, set.reps)
          return (
            <div key={set.id} className={`set${set.done ? ' set--done' : ''}`}>
              <button type="button" className="set__value" onClick={() => setEditing(set)} aria-label={`Corregir serie ${i + 1}`}>
                <span className="set__index">{i + 1}</span>
                <span className="set__numbers">{numbers}</span>
                {unit && <span className="set__unit">{unit}</span>}
              </button>
              <button
                type="button"
                className="check"
                role="checkbox"
                aria-checked={set.done}
                aria-label={`Serie ${i + 1} cumplida`}
                onClick={() => toggleSet(set.id)}
              >
                <CheckIcon />
              </button>
            </div>
          )
        })}
      </div>
      <div className="row-actions">
        <button type="button" className="link" onClick={() => addSet(workoutId, exercise.id)}>
          Agregar serie
        </button>
      </div>
      {options && (
        <Sheet title={exercise.name} onClose={() => setOptions(false)}>
          <div style={{ display: 'grid', gap: 8 }}>
            <Link to={`/ejercicio/${exercise.id}`} className="button button--soft">
              Ver cómo has avanzado
            </Link>
            {onRemove && (
              <button
                type="button"
                className="link link--quiet"
                style={{ justifyContent: 'center' }}
                onClick={() => {
                  setOptions(false)
                  onRemove()
                }}
              >
                Quitar de este entrenamiento
              </button>
            )}
          </div>
        </Sheet>
      )}
      {editing && (
        <SetEditor
          set={{ ...editing, index: ordered.findIndex((s) => s.id === editing.id) }}
          measure={exercise.measure}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}
