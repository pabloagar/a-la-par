import { db } from '../data/db'
import { countedWorkouts, weekSummary } from '../data/stats'
import { setText } from '../lib/format'
import { groupsEnabled, upsertProfile, upsertProgress } from './remote'

/** Comparte con el grupo tu nombre, tu meta y tu racha (no tus series). */
export async function pushProfile() {
  if (!groupsEnabled) return
  const [profile, goal, workouts, sets] = await Promise.all([
    db.profile.get('me'),
    db.goals.get('weekly'),
    db.workouts.toArray(),
    db.sets.toArray()
  ])
  if (!profile) return
  const summary = weekSummary(countedWorkouts(workouts, sets), goal?.perWeek ?? 1)
  try {
    await upsertProfile({
      name: profile.name,
      goal_per_week: goal?.perWeek ?? null,
      this_week: summary.thisWeek,
      streak: goal ? summary.streak : 0
    })
  } catch {
    /* sin conexión: se reintenta la próxima vez que abras la app */
  }
}

/** Comparte cuánto llevas en cada ejercicio de un entrenamiento con el grupo. */
export async function pushWorkoutProgress(workoutId: string) {
  if (!groupsEnabled) return
  const workout = await db.workouts.get(workoutId)
  if (!workout?.groupSessionId) return
  const [sets, exercises] = await Promise.all([db.sets.where('workoutId').equals(workoutId).toArray(), db.exercises.toArray()])
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const rows = workout.exerciseIds.flatMap((exerciseId, position) => {
    const exercise = byId.get(exerciseId)
    if (!exercise) return []
    const mine = sets.filter((s) => s.exerciseId === exerciseId)
    const done = mine.filter((s) => s.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
    return [
      {
        session_id: workout.groupSessionId!,
        exercise: exercise.name,
        position,
        done: done.length,
        total: mine.length,
        last_set: done[0]
          ? exercise.measure === 'peso' && !done[0].weight
            ? setText('reps', 0, done[0].reps)
            : setText(exercise.measure, done[0].weight, done[0].reps, exercise.perDumbbell)
          : null,
        finished: workout.endedAt !== null,
        updated_at: new Date(done[0]?.doneAt ?? workout.startedAt).toISOString()
      }
    ]
  })
  // Una fila de presencia: así los demás ven que te uniste aunque aún no tengas ejercicios.
  rows.push({
    session_id: workout.groupSessionId,
    exercise: '',
    position: -1,
    done: 0,
    total: 0,
    last_set: null,
    finished: workout.endedAt !== null,
    updated_at: new Date(workout.startedAt).toISOString()
  })
  try {
    await upsertProgress(rows)
  } catch {
    /* sin conexión: se vuelve a enviar con la próxima serie o al recuperar señal */
  }
}
