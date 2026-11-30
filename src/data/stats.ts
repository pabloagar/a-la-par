import type { SetLog, Workout } from './db'

const DAY = 24 * 60 * 60 * 1000

/** Lunes 00:00 de la semana de esa fecha (hora local). */
export function weekStart(time: number) {
  const d = new Date(time)
  d.setHours(0, 0, 0, 0)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return d.getTime()
}

export function dayStart(time: number) {
  const d = new Date(time)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Un entrenamiento cuenta cuando terminó y tiene al menos una serie cumplida. */
export function countedWorkouts(workouts: Workout[], sets: SetLog[]) {
  const withDone = new Set(sets.filter((s) => s.done).map((s) => s.workoutId))
  return workouts.filter((w) => w.endedAt && withDone.has(w.id))
}

export interface WeekSummary {
  thisWeek: number
  /** Semanas seguidas cumpliendo la meta. */
  streak: number
  /** Las últimas 8 semanas, de la más antigua a la actual. */
  recent: Array<{ start: number; count: number; met: boolean }>
}

export function weekSummary(counted: Workout[], perWeek: number, now = Date.now()): WeekSummary {
  const perWeekCount = new Map<number, number>()
  for (const w of counted) {
    const key = weekStart(w.startedAt)
    perWeekCount.set(key, (perWeekCount.get(key) ?? 0) + 1)
  }
  const current = weekStart(now)
  const count = (start: number) => perWeekCount.get(start) ?? 0
  const prevWeek = (start: number) => weekStart(start - DAY)

  // La semana actual suma si ya se cumplió; si no, todavía hay tiempo y no rompe la racha.
  let streak = 0
  let cursor = count(current) >= perWeek ? current : prevWeek(current)
  while (count(cursor) >= perWeek) {
    streak++
    cursor = prevWeek(cursor)
  }

  const recent: WeekSummary['recent'] = []
  let start = current
  for (let i = 0; i < 8; i++) {
    recent.unshift({ start, count: count(start), met: count(start) >= perWeek })
    start = prevWeek(start)
  }

  return { thisWeek: count(current), streak, recent }
}

/** Mejor serie de cada entrenamiento para un ejercicio: lo que se dibuja en el progreso. */
export function exerciseProgress(sets: SetLog[], workouts: Workout[], exerciseId: string) {
  const ended = new Map(workouts.filter((w) => w.endedAt).map((w) => [w.id, w]))
  const best = new Map<string, SetLog>()
  for (const s of sets) {
    if (!s.done || s.exerciseId !== exerciseId || !ended.has(s.workoutId)) continue
    const current = best.get(s.workoutId)
    if (!current || s.weight > current.weight || (s.weight === current.weight && s.reps > current.reps)) {
      best.set(s.workoutId, s)
    }
  }
  return [...best.entries()]
    .map(([workoutId, set]) => ({ date: ended.get(workoutId)!.startedAt, weight: set.weight, reps: set.reps }))
    .sort((a, b) => a.date - b.date)
}
