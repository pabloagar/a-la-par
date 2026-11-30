import { db, newId, type ClockConfig, type ClockState, type Measure, type Routine, type RoutineItem, type SetLog } from './db'
import { idleClock, startClock } from '../lib/clock'
import { deleteProgress } from '../sync/remote'

export async function saveProfile(name: string) {
  await db.profile.put({ id: 'me', name: name.trim(), createdAt: Date.now() })
}

export async function saveGoal(perWeek: number) {
  await db.goals.put({ id: 'weekly', perWeek, createdAt: Date.now() })
}

export async function createExercise(name: string, measure: Measure, perDumbbell = false) {
  const id = newId()
  await db.exercises.add({ id, name: name.trim(), measure, createdAt: Date.now(), ...(perDumbbell ? { perDumbbell } : {}) })
  return id
}

export async function updateExercise(id: string, changes: { name: string; perDumbbell: boolean; video: string }) {
  await db.exercises.update(id, { name: changes.name.trim(), perDumbbell: changes.perDumbbell, video: changes.video.trim() })
}

export async function saveRoutine(routine: Omit<Routine, 'updatedAt'>) {
  await db.routines.put({ ...routine, updatedAt: Date.now() })
}

export async function archiveRoutine(id: string) {
  await db.routines.update(id, { archived: true, updatedAt: Date.now() })
}

/**
 * Las series que hiciste la última vez en un ejercicio. De aquí sale el pre-llenado:
 * la app asume que hoy harás lo mismo, y sólo corriges si cambió algo.
 */
export async function lastSetsFor(exerciseId: string, excludeWorkoutId?: string): Promise<SetLog[]> {
  const last = await db.sets
    .where('[exerciseId+doneAt]')
    .between([exerciseId, 1], [exerciseId, Infinity])
    .reverse()
    .filter((s) => s.done && s.workoutId !== excludeWorkoutId)
    .first()
  if (!last) return []
  const sets = await db.sets.where('workoutId').equals(last.workoutId).toArray()
  return sets.filter((s) => s.exerciseId === exerciseId && s.done).sort((a, b) => a.index - b.index)
}

async function prefilledSets(workoutId: string, exerciseId: string, count: number, targetReps: number) {
  const previous = await lastSetsFor(exerciseId, workoutId)
  return Array.from({ length: count }, (_, index): SetLog => {
    const source = previous[index] ?? previous[previous.length - 1]
    return {
      id: newId(),
      workoutId,
      exerciseId,
      index,
      weight: source?.weight ?? 0,
      reps: source?.reps ?? targetReps,
      done: false,
      doneAt: null
    }
  })
}

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** El ejercicio de este celular con ese nombre; si no existe, lo crea (viene de una rutina del grupo). */
export async function localExerciseId(name: string, measure: Measure, perDumbbell = false) {
  const all = await db.exercises.toArray()
  const found = all.find((e) => normalize(e.name) === normalize(name))
  return found ? found.id : createExercise(name, measure, perDumbbell)
}

export async function toLocalItems(items: Array<{ name: string; measure: Measure; sets: number; reps: number; perDumbbell?: boolean }>) {
  const result: RoutineItem[] = []
  for (const item of items) {
    result.push({ exerciseId: await localExerciseId(item.name, item.measure, item.perDumbbell), sets: item.sets, reps: item.reps })
  }
  return result
}

export async function toSharedItems(items: RoutineItem[]) {
  const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
  return items.flatMap((item) => {
    const exercise = exercises.get(item.exerciseId)
    return exercise
      ? [{ name: exercise.name, measure: exercise.measure, sets: item.sets, reps: item.reps, ...(exercise.perDumbbell ? { perDumbbell: true } : {}) }]
      : []
  })
}

interface StartOptions {
  /** Una rutina tuya, o una del grupo ya traducida a ejercicios de este celular. */
  routine: { id: string | null; name: string; items: RoutineItem[] } | null
  clock: ClockConfig
  group?: { id: string; name: string; sessionId: string } | null
  /** Reloj compartido: el estado inicial ya viene del grupo. */
  sharedClock?: { state: ClockState } | null
}

/** Antes de empezar otro: cierra el que quedó abierto (o lo borra si no tenía series marcadas). */
async function closeOpenWorkouts() {
  const open = (await db.workouts.toArray()).filter((w) => !w.endedAt)
  for (const w of open) {
    const anyDone = (await db.sets.where('workoutId').equals(w.id).toArray()).some((s) => s.done)
    if (anyDone) await finishWorkout(w.id)
    else await discardWorkout(w.id)
  }
}

export async function startWorkout({ routine, clock, group, sharedClock }: StartOptions) {
  await closeOpenWorkouts()
  const id = newId()
  const items = routine?.items ?? []
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.workouts.add({
      id,
      routineId: routine?.id ?? null,
      name: routine?.name ?? 'Entrenamiento libre',
      startedAt: Date.now(),
      endedAt: null,
      clock,
      clockState: sharedClock ? sharedClock.state : clock.kind === 'stopwatch' ? startClock() : idleClock(),
      exerciseIds: items.map((i) => i.exerciseId),
      sharedClock: Boolean(sharedClock),
      groupId: group?.id ?? null,
      groupName: group?.name ?? null,
      groupSessionId: group?.sessionId ?? null
    })
    for (const item of items) {
      await db.sets.bulkAdd(await prefilledSets(id, item.exerciseId, item.sets, item.reps))
    }
  })
  return id
}

export async function addExerciseToWorkout(workoutId: string, exerciseId: string) {
  const workout = await db.workouts.get(workoutId)
  if (!workout || workout.exerciseIds.includes(exerciseId)) return
  const previous = await lastSetsFor(exerciseId, workoutId)
  const sets = await prefilledSets(workoutId, exerciseId, Math.max(previous.length, 3), 10)
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.workouts.update(workoutId, { exerciseIds: [...workout.exerciseIds, exerciseId] })
    await db.sets.bulkAdd(sets)
  })
}

export async function removeExerciseFromWorkout(workoutId: string, exerciseId: string) {
  const workout = await db.workouts.get(workoutId)
  if (!workout) return
  if (workout.groupSessionId) {
    const exercise = await db.exercises.get(exerciseId)
    if (exercise) void deleteProgress(workout.groupSessionId, exercise.name).catch(() => undefined)
  }
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.workouts.update(workoutId, { exerciseIds: workout.exerciseIds.filter((id) => id !== exerciseId) })
    const sets = await db.sets.where('workoutId').equals(workoutId).toArray()
    await db.sets.bulkDelete(sets.filter((s) => s.exerciseId === exerciseId).map((s) => s.id))
  })
}

export async function toggleSet(setId: string) {
  const set = await db.sets.get(setId)
  if (!set) return
  const done = !set.done
  await db.sets.update(setId, { done, doneAt: done ? Date.now() : null })
  if (done) {
    const workout = await db.workouts.get(set.workoutId)
    // En modo descanso, marcar una serie inicia la cuenta regresiva.
    // Con reloj compartido no: el descanso lo inicia alguien a propósito para todos.
    if (workout && !workout.endedAt && workout.clock.kind === 'rest' && !workout.sharedClock) {
      await db.workouts.update(workout.id, { clockState: startClock() })
    }
  }
}

/**
 * Corrige una serie. Si cambia el peso, las series siguientes que aún no marcas y tenían
 * el mismo peso también se ajustan: casi siempre subes o bajas para todo el ejercicio.
 */
export async function updateSet(setId: string, changes: Pick<SetLog, 'weight' | 'reps'>) {
  const set = await db.sets.get(setId)
  if (!set) return
  await db.transaction('rw', db.sets, async () => {
    await db.sets.update(setId, changes)
    if (changes.weight === set.weight) return
    const following = (await db.sets.where('workoutId').equals(set.workoutId).toArray()).filter(
      (s) => s.exerciseId === set.exerciseId && s.index > set.index && !s.done && s.weight === set.weight
    )
    await Promise.all(following.map((s) => db.sets.update(s.id, { weight: changes.weight })))
  })
}

export async function addSet(workoutId: string, exerciseId: string) {
  const sets = (await db.sets.where('workoutId').equals(workoutId).toArray())
    .filter((s) => s.exerciseId === exerciseId)
    .sort((a, b) => a.index - b.index)
  const last = sets[sets.length - 1]
  await db.sets.add({
    id: newId(),
    workoutId,
    exerciseId,
    index: (last?.index ?? -1) + 1,
    weight: last?.weight ?? 0,
    reps: last?.reps ?? 10,
    done: false,
    doneAt: null
  })
}

export async function removeSet(setId: string) {
  await db.sets.delete(setId)
}

export async function setClockState(workoutId: string, clockState: ClockState) {
  await db.workouts.update(workoutId, { clockState })
}

export async function finishWorkout(workoutId: string) {
  await db.workouts.update(workoutId, { endedAt: Date.now() })
}

export async function discardWorkout(workoutId: string) {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.sets.where('workoutId').equals(workoutId).delete()
    await db.workouts.delete(workoutId)
  })
}

/** Guarda lo que hiciste hoy como una rutina nueva, para repetirlo otro día. */
export async function routineFromWorkout(workoutId: string, name: string) {
  const workout = await db.workouts.get(workoutId)
  if (!workout) return null
  const sets = await db.sets.where('workoutId').equals(workoutId).toArray()
  const items = workout.exerciseIds
    .map((exerciseId) => {
      const mine = sets.filter((s) => s.exerciseId === exerciseId)
      const reps = mine[0]?.reps ?? 10
      return { exerciseId, sets: Math.max(1, mine.length), reps }
    })
    .filter((i) => i.sets > 0)
  const id = newId()
  await saveRoutine({ id, name: name.trim(), items })
  await db.workouts.update(workoutId, { routineId: id, name: name.trim() })
  return id
}
