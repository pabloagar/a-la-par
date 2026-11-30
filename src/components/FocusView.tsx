import { useState } from 'react'
import type { Exercise, SetLog, Workout } from '../data/db'
import { toggleSet } from '../data/actions'
import { idleClock, viewClock } from '../lib/clock'
import { exerciseVideo, formatNumber, setText } from '../lib/format'
import { useLastTime } from '../lib/useLastTime'
import { useNow } from '../lib/useNow'
import { ClockFace, saveClock } from './ClockFace'
import { Companions } from './Companions'
import { ExerciseOptions } from './ExerciseOptions'
import { CheckIcon } from './Icons'
import { SetEditor } from './SetEditor'

interface Props {
  workout: Workout
  sets: SetLog[]
  exercises: Map<string, Exercise>
  onAddExercise: () => void
  onRemoveExercise: (exerciseId: string) => void
  onShowList: () => void
  onFinish: () => void
}

/**
 * Una serie a la vez: sólo lo que toca ahora, en grande. Al marcarla parte el descanso
 * y se ve qué viene después. Para ver o corregir todo, está la vista de lista.
 */
export function FocusView({ workout, sets, exercises, onAddExercise, onRemoveExercise, onShowList, onFinish }: Props) {
  const [editing, setEditing] = useState<SetLog | null>(null)
  const [options, setOptions] = useState<Exercise | null>(null)

  // Todas las series en el orden en que se hacen.
  const ordered = workout.exerciseIds.flatMap((exerciseId) =>
    sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.index - b.index)
  )
  const current = ordered.find((s) => !s.done) ?? null
  const lastDone = [...ordered].filter((s) => s.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0] ?? null

  const { clock, clockState } = workout
  const now = useNow(clockState.status === 'running')
  const clockView = viewClock(clock, clockState, now)
  const resting = clock.kind === 'rest' && clockState.status !== 'idle' && !clockView.finished
  const showClock = clock.kind === 'stopwatch' || clock.kind === 'intervals' || (clock.kind === 'rest' && workout.sharedClock)

  const describe = (set: SetLog) => {
    const exercise = exercises.get(set.exerciseId)
    const ofExercise = ordered.filter((s) => s.exerciseId === set.exerciseId)
    return {
      exercise,
      position: ofExercise.findIndex((s) => s.id === set.id) + 1,
      count: ofExercise.length
    }
  }

  const undo = () => {
    if (!lastDone) return
    void toggleSet(lastDone.id)
    if (clock.kind === 'rest' && !workout.sharedClock) saveClock(workout, idleClock())
  }

  const doneLine = lastDone && (
    <p className="focus__done-line" role="status">
      <span className="focus__done-mark" aria-hidden>
        <CheckIcon />
      </span>
      <span style={{ flex: 1 }}>
        {describe(lastDone).exercise?.name}: {exerciseText(describe(lastDone).exercise, lastDone)}
      </span>
      <button type="button" className="link link--quiet" style={{ minHeight: 40 }} onClick={undo}>
        Deshacer
      </button>
    </p>
  )

  const companions = workout.groupSessionId && <Companions sessionId={workout.groupSessionId} groupName={workout.groupName ?? null} />

  const secondary = (
    <div className="focus__secondary">
      <button type="button" className="link link--quiet" onClick={onShowList}>
        Ver todas las series
      </button>
      <button type="button" className="link link--quiet" onClick={onFinish}>
        Terminar
      </button>
    </div>
  )

  // ---------- Descansando ----------
  if (resting) {
    const next = current ? describe(current) : null
    return (
      <div className="focus">
        {doneLine}
        <ClockFace workout={workout} showControls={false} label="descanso" />
        <p className="focus__next">
          {next?.exercise ? (
            <>
              Después
              <strong>
                {next.exercise.name}, serie {next.position} de {next.count}
              </strong>
            </>
          ) : (
            'Era la última serie.'
          )}
        </p>
        {companions}
        <div className="focus__spacer" />
        <div className="focus__actions">
          <button type="button" className="button" onClick={() => saveClock(workout, idleClock())}>
            Saltar descanso
          </button>
          <div className="focus__secondary">
            <button
              type="button"
              className="link"
              onClick={() => saveClock(workout, { ...clockState, accumulated: clockState.accumulated - 15000 })}
            >
              15 s más
            </button>
            <button type="button" className="link link--quiet" onClick={onShowList}>
              Ver todas las series
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ---------- Sin ejercicios todavía ----------
  if (workout.exerciseIds.length === 0) {
    return (
      <div className="focus">
        {showClock && <ClockFace workout={workout} compact />}
        <h1 className="focus__title" style={{ marginTop: 16 }}>
          ¿Con qué empiezas?
        </h1>
        <p className="lead">Agrega el primer ejercicio. Después puedes sumar más sobre la marcha.</p>
        {companions}
        <div className="focus__spacer" />
        <div className="focus__actions">
          <button type="button" className="button" onClick={onAddExercise}>
            Agregar ejercicio
          </button>
          <button type="button" className="link link--quiet" style={{ justifyContent: 'center' }} onClick={onFinish}>
            Salir
          </button>
        </div>
      </div>
    )
  }

  // ---------- Todo marcado ----------
  if (!current) {
    return (
      <div className="focus">
        {doneLine}
        {showClock && <ClockFace workout={workout} compact />}
        <h1 className="focus__title" style={{ marginTop: 16 }}>
          Todo listo
        </h1>
        <p className="lead">Marcaste todas las series. ¿Terminas aquí o sigues con algo más?</p>
        {companions}
        <div className="focus__spacer" />
        <div className="focus__actions" style={{ gap: 12 }}>
          <button type="button" className="button" onClick={onFinish}>
            Terminar entrenamiento
          </button>
          <button type="button" className="button button--soft" onClick={onAddExercise}>
            Agregar ejercicio
          </button>
          <button type="button" className="link link--quiet" style={{ justifyContent: 'center' }} onClick={onShowList}>
            Ver todas las series
          </button>
        </div>
      </div>
    )
  }

  // ---------- La serie que toca ----------
  const { exercise, position, count } = describe(current)
  if (!exercise) return null
  const exerciseNumber = workout.exerciseIds.indexOf(exercise.id) + 1
  const needsWeight = exercise.measure === 'peso' && !current.weight
  const ofExercise = ordered.filter((s) => s.exerciseId === exercise.id)

  return (
    <div className="focus">
      {doneLine}
      {showClock && <ClockFace workout={workout} compact />}

      <p className="focus__crumb" style={{ marginTop: showClock ? 12 : 0 }}>
        Ejercicio {exerciseNumber} de {workout.exerciseIds.length}
      </p>
      <h1 className="focus__title">
        <button type="button" className="focus__title-button" onClick={() => setOptions(exercise)}>
          {exercise.name}
        </button>
      </h1>
      <div className="focus__links">
        <a className="link link--quiet" href={exerciseVideo(exercise).url} target="_blank" rel="noreferrer">
          {exerciseVideo(exercise).label}
        </a>
        <button type="button" className="link link--quiet" onClick={() => setOptions(exercise)}>
          Opciones
        </button>
      </div>

      <div className="focus__progress">
        <span className="focus__progress-label">
          Serie {position} de {count}
        </span>
        <div className="segments" aria-hidden>
          {ofExercise.map((s) => (
            <span key={s.id} className={`segments__part${s.done ? ' segments__part--done' : s.id === current.id ? ' segments__part--now' : ''}`} />
          ))}
        </div>
      </div>

      <div className="focus__numbers">
        {exercise.measure === 'peso' && (
          <button
            type="button"
            className={`focus__number${needsWeight ? ' focus__number--empty' : ''}`}
            onClick={() => setEditing(current)}
            aria-label={needsWeight ? 'Elegir peso' : `Cambiar peso, ${formatNumber(current.weight)} kilos`}
          >
            <span className="focus__value">
              {needsWeight ? '–' : formatNumber(current.weight)}
              <small>{exercise.perDumbbell ? 'kg c/u' : 'kg'}</small>
            </span>
            <span className="focus__caption">{needsWeight ? 'Elegir peso' : 'Cambiar peso'}</span>
          </button>
        )}
        <button
          type="button"
          className="focus__number"
          onClick={() => setEditing(current)}
          aria-label={`Cambiar ${exercise.measure === 'tiempo' ? 'segundos' : 'repeticiones'}, ${current.reps}`}
          style={exercise.measure === 'peso' ? undefined : { gridColumn: '1 / -1' }}
        >
          <span className="focus__value">
            {current.reps}
            {exercise.measure === 'tiempo' && <small>s</small>}
          </span>
          <span className="focus__caption">{exercise.measure === 'tiempo' ? 'Segundos' : 'Repeticiones'}</span>
        </button>
      </div>

      <LastTimeHint exercise={exercise} workoutId={workout.id} needsWeight={needsWeight} />

      {companions}

      <div className="focus__spacer" />
      <div className="focus__actions">
        {needsWeight ? (
          <button type="button" className="button" onClick={() => setEditing(current)}>
            Elegir peso
          </button>
        ) : (
          <button type="button" className="button" onClick={() => toggleSet(current.id)}>
            Marcar serie
          </button>
        )}
        {secondary}
      </div>

      {editing && (
        <SetEditor
          set={{ ...editing, index: position - 1 }}
          measure={exercise.measure}
          perDumbbell={exercise.perDumbbell}
          onClose={() => setEditing(null)}
        />
      )}
      {options && (
        <ExerciseOptions exercise={options} onRemove={() => onRemoveExercise(options.id)} onClose={() => setOptions(null)} />
      )}
    </div>
  )
}

function LastTimeHint({ exercise, workoutId, needsWeight }: { exercise: Exercise; workoutId: string; needsWeight: boolean }) {
  const lastTime = useLastTime(exercise, workoutId)
  if (needsWeight && !lastTime) {
    return <p className="focus__hint">Primera vez con este ejercicio. Elige el peso y la próxima vez ya vendrá anotado.</p>
  }
  return lastTime ? <p className="focus__hint">{lastTime}</p> : null
}

function exerciseText(exercise: Exercise | undefined, set: SetLog) {
  if (!exercise) return ''
  return setText(exercise.measure, set.weight, set.reps, exercise.perDumbbell)
}
