import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../data/db'
import { discardWorkout, routineFromWorkout } from '../data/actions'
import { formatDuration, formatLongDate, plural } from '../lib/format'
import { ExerciseBlock } from '../components/ExerciseBlock'
import { Sheet } from '../components/Sheet'
import { TopBar } from '../components/TopBar'

/** Resumen al terminar, y también el detalle de un día en el historial. Todo se puede corregir. */
export function WorkoutDetail() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const justFinished = params.get('recien') === '1'
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const [routineName, setRoutineName] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id)
    if (!workout) return { workout: null }
    const [sets, exercises] = await Promise.all([db.sets.where('workoutId').equals(id).toArray(), db.exercises.toArray()])
    return { workout, sets, exercises: new Map(exercises.map((e) => [e.id, e])) }
  }, [id])

  if (!data) return null
  if (!data.workout) return <Navigate to="/historial" replace />
  const { workout, sets, exercises } = data
  const done = sets!.filter((s) => s.done).length

  return (
    <main className="page page--sin-nav">
      <TopBar to={justFinished ? '/' : '/historial'} />

      <header>
        <h1 className="title">{justFinished ? 'Buen trabajo' : workout.name}</h1>
        <p className="lead">
          {justFinished ? `${workout.name}, ` : `${formatLongDate(workout.startedAt)}, `}
          {workout.groupName ? `con ${workout.groupName}, ` : ''}
          {plural(done, 'serie cumplida', 'series cumplidas')}
          {workout.endedAt ? ` en ${formatDuration(workout.endedAt - workout.startedAt)}` : ''}.
        </p>
        {justFinished && <p className="quiet small" style={{ marginTop: 8 }}>Si algo cambió, corrígelo aquí. Quedará así en tu historial.</p>}
      </header>

      <div style={{ marginTop: 32 }}>
        {workout.exerciseIds.map((exerciseId) => {
          const exercise = exercises!.get(exerciseId)
          if (!exercise) return null
          return (
            <ExerciseBlock key={exerciseId} workoutId={workout.id} exercise={exercise} sets={sets!.filter((s) => s.exerciseId === exerciseId)} />
          )
        })}
      </div>

      <div style={{ marginTop: 36, display: 'grid', gap: 8 }}>
        {!workout.routineId && workout.exerciseIds.length > 0 && (
          <button type="button" className="button button--soft" onClick={() => setSaving(true)}>
            Guardar como rutina
          </button>
        )}
        <Link to="/" className="button">
          Listo
        </Link>
        <button type="button" className="link link--quiet" style={{ justifyContent: 'center' }} onClick={() => setConfirmingDelete(true)}>
          Eliminar este entrenamiento
        </button>
      </div>

      {saving && (
        <Sheet title="Guardar como rutina" onClose={() => setSaving(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!routineName.trim()) return
              await routineFromWorkout(workout.id, routineName)
              setSaving(false)
            }}
          >
            <label className="field">
              <span className="field__label">Nombre</span>
              <input className="input" autoFocus placeholder="Por ejemplo, Piernas" value={routineName} onChange={(e) => setRoutineName(e.target.value)} />
            </label>
            <div style={{ marginTop: 20 }}>
              <button type="submit" className="button" disabled={!routineName.trim()}>
                Guardar rutina
              </button>
            </div>
          </form>
        </Sheet>
      )}

      {confirmingDelete && (
        <Sheet title="¿Eliminar este entrenamiento?" onClose={() => setConfirmingDelete(false)}>
          <p className="quiet">Se borran sus series de tu historial. No se puede deshacer.</p>
          <div style={{ marginTop: 24, display: 'grid', gap: 8 }}>
            <button type="button" className="button button--soft" onClick={() => setConfirmingDelete(false)}>
              Conservarlo
            </button>
            <button
              type="button"
              className="link link--quiet"
              style={{ justifyContent: 'center' }}
              onClick={async () => {
                await discardWorkout(workout.id)
                navigate('/historial', { replace: true })
              }}
            >
              Eliminar
            </button>
          </div>
        </Sheet>
      )}
    </main>
  )
}
