import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Exercise } from '../data/db'
import { updateExercise } from '../data/actions'
import { exerciseVideo } from '../lib/format'
import { Sheet } from './Sheet'

/** Lo que se puede hacer con un ejercicio: ver el video, el progreso, editarlo o quitarlo. */
export function ExerciseOptions({ exercise, onRemove, onClose }: { exercise: Exercise; onRemove?: () => void; onClose: () => void }) {
  const [editing, setEditing] = useState(false)
  const video = exerciseVideo(exercise)

  if (editing) return <ExerciseEditor exercise={exercise} onClose={onClose} />

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <div style={{ display: 'grid', gap: 8 }}>
        <a href={video.url} target="_blank" rel="noreferrer" className="button button--soft">
          {video.label}
        </a>
        <Link to={`/ejercicio/${exercise.id}`} className="button button--soft">
          Ver cómo has avanzado
        </Link>
        <button type="button" className="link" style={{ justifyContent: 'center' }} onClick={() => setEditing(true)}>
          Editar ejercicio
        </button>
        {onRemove && (
          <button
            type="button"
            className="link link--quiet"
            style={{ justifyContent: 'center', minHeight: 40 }}
            onClick={() => {
              onClose()
              onRemove()
            }}
          >
            Quitar de este entrenamiento
          </button>
        )}
      </div>
    </Sheet>
  )
}

function ExerciseEditor({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const [name, setName] = useState(exercise.name)
  const [perDumbbell, setPerDumbbell] = useState(Boolean(exercise.perDumbbell))
  const [video, setVideo] = useState(exercise.video ?? '')
  const validVideo = !video.trim() || /^https?:\/\//i.test(video.trim())

  return (
    <Sheet title="Editar ejercicio" onClose={onClose}>
      <form
        style={{ display: 'grid', gap: 20 }}
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim() || !validVideo) return
          await updateExercise(exercise.id, { name, perDumbbell, video })
          onClose()
        }}
      >
        <label className="field">
          <span className="field__label">Nombre</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        {exercise.measure === 'peso' && (
          <div role="radiogroup" aria-label="Cómo anotas el peso">
            <span className="field__label">Cómo anotas el peso</span>
            <button type="button" role="radio" className="choice" aria-checked={!perDumbbell} onClick={() => setPerDumbbell(false)}>
              <span className="choice__mark" />
              <span>
                Peso total
                <span className="choice__detail">Barra o máquina.</span>
              </span>
            </button>
            <button type="button" role="radio" className="choice" aria-checked={perDumbbell} onClick={() => setPerDumbbell(true)}>
              <span className="choice__mark" />
              <span>
                Por mancuerna
                <span className="choice__detail">Anotas el peso de cada una, por ejemplo 7,5 kg c/u.</span>
              </span>
            </button>
          </div>
        )}

        <label className="field">
          <span className="field__label">Video que muestra cómo se hace (opcional)</span>
          <input
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://youtube.com/…"
            value={video}
            onChange={(e) => setVideo(e.target.value)}
          />
          {!validVideo && <span className="quiet small">El link tiene que empezar con https://</span>}
        </label>

        <button type="submit" className="button" disabled={!name.trim() || !validVideo}>
          Guardar
        </button>
      </form>
    </Sheet>
  )
}
