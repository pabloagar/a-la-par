import Dexie, { type EntityTable } from 'dexie'

/** Cómo se mide un ejercicio: con peso y repeticiones, sólo repeticiones, o segundos. */
export type Measure = 'peso' | 'reps' | 'tiempo'

export interface Profile {
  id: 'me'
  name: string
  createdAt: number
}

export interface Exercise {
  id: string
  name: string
  measure: Measure
  createdAt: number
  /** Con mancuernas: el peso anotado es el de cada una ("7,5 kg c/u"). */
  perDumbbell?: boolean
  /** Link a un video que muestra cómo se hace (opcional). */
  video?: string
}

export interface RoutineItem {
  exerciseId: string
  sets: number
  /** Repeticiones objetivo, o segundos si el ejercicio se mide en tiempo. */
  reps: number
}

export interface Routine {
  id: string
  name: string
  items: RoutineItem[]
  updatedAt: number
  archived?: boolean
}

export type ClockKind = 'none' | 'stopwatch' | 'rest' | 'intervals'

export interface ClockConfig {
  kind: ClockKind
  /** Segundos de descanso (modo descanso). */
  restSeconds: number
  /** Intervalos: segundos de trabajo, de pausa y número de rondas. */
  workSeconds: number
  pauseSeconds: number
  rounds: number
}

/**
 * Estado del reloj. No se guarda "el segundo actual": sólo cuándo partió y cuánto
 * se acumuló antes de la última pausa. Cada pantalla calcula la hora desde aquí,
 * lo que después permite sincronizarlo entre celulares sin desfase.
 */
export interface ClockState {
  status: 'idle' | 'running' | 'paused'
  startedAt: number
  accumulated: number
}

export interface Workout {
  id: string
  routineId: string | null
  name: string
  startedAt: number
  endedAt: number | null
  clock: ClockConfig
  clockState: ClockState
  /** Orden de los ejercicios en este entrenamiento. */
  exerciseIds: string[]
  /** Si se entrena con un grupo: cuál, y el entrenamiento compartido al que se unió. */
  groupId?: string | null
  groupName?: string | null
  groupSessionId?: string | null
  /** El reloj es el mismo para todo el grupo (videollamada). */
  sharedClock?: boolean
}

export interface SetLog {
  id: string
  workoutId: string
  exerciseId: string
  index: number
  weight: number
  reps: number
  done: boolean
  doneAt: number | null
}

export interface Goal {
  id: 'weekly'
  /** Entrenamientos por semana. */
  perWeek: number
  createdAt: number
}

export const db = new Dexie('a-la-par') as Dexie & {
  profile: EntityTable<Profile, 'id'>
  exercises: EntityTable<Exercise, 'id'>
  routines: EntityTable<Routine, 'id'>
  workouts: EntityTable<Workout, 'id'>
  sets: EntityTable<SetLog, 'id'>
  goals: EntityTable<Goal, 'id'>
}

db.version(1).stores({
  profile: 'id',
  exercises: 'id, name',
  routines: 'id, updatedAt',
  workouts: 'id, startedAt, endedAt, routineId',
  sets: 'id, workoutId, exerciseId, [exerciseId+doneAt]',
  goals: 'id'
})

/** Los ejercicios con mancuernas de la lista inicial: el peso se anota por mancuerna. */
const DUMBBELL_IDS = [
  'base-press-inclinado-con-mancuernas',
  'base-aperturas',
  'base-elevaciones-laterales',
  'base-remo-con-mancuerna',
  'base-curl-martillo'
]

db.version(2)
  .stores({})
  .upgrade((tx) => tx.table('exercises').where('id').anyOf(DUMBBELL_IDS).modify({ perDumbbell: true }))

export const newId = () => crypto.randomUUID()

const STARTER: Array<[string, Measure]> = [
  ['Press banca', 'peso'],
  ['Press inclinado con mancuernas', 'peso'],
  ['Aperturas', 'peso'],
  ['Fondos', 'reps'],
  ['Flexiones', 'reps'],
  ['Press militar', 'peso'],
  ['Elevaciones laterales', 'peso'],
  ['Dominadas', 'reps'],
  ['Jalón al pecho', 'peso'],
  ['Remo con barra', 'peso'],
  ['Remo con mancuerna', 'peso'],
  ['Curl de bíceps', 'peso'],
  ['Curl martillo', 'peso'],
  ['Extensión de tríceps', 'peso'],
  ['Press francés', 'peso'],
  ['Sentadilla', 'peso'],
  ['Peso muerto', 'peso'],
  ['Prensa', 'peso'],
  ['Zancadas', 'peso'],
  ['Curl femoral', 'peso'],
  ['Extensión de cuádriceps', 'peso'],
  ['Hip thrust', 'peso'],
  ['Pantorrillas', 'peso'],
  ['Abdominales', 'reps'],
  ['Plancha', 'tiempo'],
  ['Burpees', 'reps'],
  ['Saltar la cuerda', 'tiempo']
]

/** Carga la lista inicial de ejercicios la primera vez que se abre la app. */
export async function seedIfEmpty() {
  const count = await db.exercises.count()
  if (count > 0) return
  const now = Date.now()
  // Ids fijos: si esto corre dos veces a la vez, no se duplican los ejercicios.
  const slug = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')
  await db.exercises.bulkPut(
    STARTER.map(([name, measure], i) => {
      const id = `base-${slug(name)}`
      return { id, name, measure, createdAt: now + i, ...(DUMBBELL_IDS.includes(id) ? { perDumbbell: true } : {}) }
    })
  )
}
