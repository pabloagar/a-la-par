import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { db } from '../data/db'
import { addExerciseToWorkout, discardWorkout, finishWorkout, removeExerciseFromWorkout } from '../data/actions'
import { useWakeLock } from '../lib/useWakeLock'
import { ClockFace } from '../components/ClockFace'
import { Companions } from '../components/Companions'
import { pushProfile, pushWorkoutProgress } from '../sync/push'
import { followSharedClock } from '../sync/sharedClock'
import { ExerciseBlock } from '../components/ExerciseBlock'
import { FocusView } from '../components/FocusView'
import { ExercisePicker } from '../components/ExercisePicker'
import { Sheet } from '../components/Sheet'
import { TopBar } from '../components/TopBar'

const VIEW_KEY = 'a-la-par:vista'
type View = 'focus' | 'list'

function loadView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'focus'
  } catch {
    return 'focus'
  }
}

export function WorkoutScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [picking, setPicking] = useState(false)
  const [confirmingExit, setConfirmingExit] = useState(false)
  // Una serie a la vez (por defecto) o todas las series en lista. Se recuerda la elección.
  const [view, setViewState] = useState<View>(loadView)
  const setView = (next: View) => {
    setViewState(next)
    window.scrollTo(0, 0)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      /* sin almacenamiento: vuelve a la vista por defecto la próxima vez */
    }
  }

  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id)
    if (!workout) return { workout: null }
    const [sets, exercises] = await Promise.all([db.sets.where('workoutId').equals(id).toArray(), db.exercises.toArray()])
    return { workout, sets, exercises: new Map(exercises.map((e) => [e.id, e])) }
  }, [id])

  useWakeLock(Boolean(data?.workout && !data.workout.endedAt))

  // Con grupo: cada cambio en tus series se comparte (un instante después, para juntar toques seguidos).
  const sessionId = data?.workout?.groupSessionId ?? null
  const setsKey = data?.sets?.map((s) => `${s.id}:${s.done}:${s.weight}:${s.reps}`).join('|') ?? ''
  const order = data?.workout?.exerciseIds.join('|') ?? ''
  useEffect(() => {
    if (!sessionId) return
    const timer = window.setTimeout(() => void pushWorkoutProgress(id), 400)
    return () => clearTimeout(timer)
  }, [sessionId, setsKey, order, id])
  const sharedClock = Boolean(data?.workout?.sharedClock && !data.workout.endedAt)
  useEffect(() => {
    if (!sessionId || !sharedClock) return
    return followSharedClock(id, sessionId)
  }, [sessionId, sharedClock, id])
  useEffect(() => {
    if (!sessionId) return
    const onOnline = () => void pushWorkoutProgress(id)
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [sessionId, id])

  if (!data) return null
  if (!data.workout) return <Navigate to="/" replace />
  const { workout, sets, exercises } = data
  if (workout.endedAt) return <Navigate to={`/entrenamiento/${workout.id}`} replace />

  const doneCount = sets!.filter((s) => s.done).length

  const finish = async () => {
    if (doneCount === 0) {
      setConfirmingExit(true)
      return
    }
    await finishWorkout(workout.id)
    void pushWorkoutProgress(workout.id)
    void pushProfile()
    navigate(`/entrenamiento/${workout.id}?recien=1`, { replace: true })
  }

  const sheets = (
    <>
      {picking && (
        <ExercisePicker
          exclude={workout.exerciseIds}
          onClose={() => setPicking(false)}
          onPick={async (exerciseId) => {
            await addExerciseToWorkout(workout.id, exerciseId)
            setPicking(false)
          }}
        />
      )}

      {confirmingExit && (
        <Sheet title="Todavía no marcas ninguna serie" onClose={() => setConfirmingExit(false)}>
          <p className="quiet">Si sales ahora, este entrenamiento no se guarda en tu historial.</p>
          <div style={{ marginTop: 24, display: 'grid', gap: 8 }}>
            <button type="button" className="button" onClick={() => setConfirmingExit(false)}>
              Seguir entrenando
            </button>
            <button
              type="button"
              className="link link--quiet"
              style={{ justifyContent: 'center' }}
              onClick={async () => {
                await discardWorkout(workout.id)
                navigate('/', { replace: true })
              }}
            >
              Salir sin guardar
            </button>
          </div>
        </Sheet>
      )}
    </>
  )

  if (view === 'focus') {
    return (
      <main className="page page--sin-nav">
        <TopBar name={workout.name} to="/" />
        <FocusView
          workout={workout}
          sets={sets!}
          exercises={exercises!}
          onAddExercise={() => setPicking(true)}
          onRemoveExercise={(exerciseId) => removeExerciseFromWorkout(workout.id, exerciseId)}
          onShowList={() => setView('list')}
          onFinish={finish}
        />
        {sheets}
      </main>
    )
  }

  return (
    <main className="page page--sin-nav">
      <TopBar name={workout.name} to="/" />

      {workout.clock.kind !== 'none' && <ClockFace workout={workout} />}

      {workout.groupSessionId && <Companions sessionId={workout.groupSessionId} groupName={workout.groupName ?? null} />}

      <div style={{ marginTop: workout.clock.kind === 'none' ? 0 : 28 }}>
        {workout.exerciseIds.length === 0 && (
          <p className="quiet" style={{ marginBottom: 8 }}>
            Agrega el primer ejercicio para empezar a anotar.
          </p>
        )}
        {workout.exerciseIds.map((exerciseId) => {
          const exercise = exercises!.get(exerciseId)
          if (!exercise) return null
          return (
            <ExerciseBlock
              key={exerciseId}
              workoutId={workout.id}
              exercise={exercise}
              sets={sets!.filter((s) => s.exerciseId === exerciseId)}
              onRemove={() => removeExerciseFromWorkout(workout.id, exerciseId)}
            />
          )
        })}
      </div>

      {workout.exerciseIds.length === 0 ? (
        <div style={{ marginTop: 20, display: 'grid', gap: 8 }}>
          <button type="button" className="button" onClick={() => setPicking(true)}>
            Agregar ejercicio
          </button>
          <button type="button" className="link link--quiet" style={{ justifyContent: 'center' }} onClick={finish}>
            Salir
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 28, display: 'grid', gap: 12 }}>
          <button type="button" className="button button--soft" onClick={() => setPicking(true)}>
            Agregar ejercicio
          </button>
          <button type="button" className="button" onClick={finish}>
            Terminar entrenamiento
          </button>
        </div>
      )}

      <div className="view-switch">
        <button type="button" className="link link--quiet" onClick={() => setView('focus')}>
          Ver una serie a la vez
        </button>
      </div>

      {sheets}
    </main>
  )
}
