import type { Measure } from '../data/db'

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 })
export const formatNumber = (n: number) => number.format(n)

/** "40 kg × 10", "7,5 kg c/u × 8", "12 repeticiones" o "45 s", según cómo se mide el ejercicio. */
export function setParts(measure: Measure, weight: number, reps: number, perDumbbell = false) {
  if (measure === 'tiempo') return { numbers: `${reps}`, unit: 's' }
  if (measure === 'reps') return { numbers: `${reps}`, unit: reps === 1 ? 'repetición' : 'repeticiones' }
  return { numbers: `${weight ? formatNumber(weight) : '–'} kg${perDumbbell ? ' c/u' : ''} × ${reps}`, unit: '' }
}

export function setText(measure: Measure, weight: number, reps: number, perDumbbell = false) {
  const { numbers, unit } = setParts(measure, weight, reps, perDumbbell)
  return unit ? `${numbers} ${unit}` : numbers
}

/** El video del ejercicio, o una búsqueda en YouTube si todavía no tiene uno. */
export function exerciseVideo(exercise: { name: string; video?: string }) {
  if (exercise.video && /^https?:\/\//i.test(exercise.video)) return { url: exercise.video, label: 'Ver video' }
  return {
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`cómo hacer ${exercise.name}`)}`,
    label: 'Buscar video'
  }
}

const longDate = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' })
const monthName = new Intl.DateTimeFormat('es-CL', { month: 'long', year: 'numeric' })

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const formatLongDate = (t: number) => capitalize(longDate.format(t))
export const formatShortDate = (t: number) => shortDate.format(t).replace('.', '')
export const formatMonth = (t: number) => capitalize(monthName.format(t))

export function formatDuration(ms: number) {
  const minutes = Math.round(ms / 60000)
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
