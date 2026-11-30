import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise } from '../data/db'
import { lastSetsFor } from '../data/actions'
import { formatShortDate, setText } from './format'

/** "Última vez: 45 kg × 10, 26 nov": la mejor serie del entrenamiento anterior con ese ejercicio. */
export function useLastTime(exercise: Exercise | undefined, workoutId: string) {
  return useLiveQuery(async () => {
    if (!exercise) return null
    const sets = await lastSetsFor(exercise.id, workoutId)
    if (sets.length === 0) return null
    const best = [...sets].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0]
    const workout = await db.workouts.get(best.workoutId)
    const when = workout ? `, ${formatShortDate(workout.startedAt)}` : ''
    return `Última vez: ${setText(exercise.measure, best.weight, best.reps, exercise.perDumbbell)}${when}`
  }, [exercise?.id, exercise?.perDumbbell, workoutId])
}
