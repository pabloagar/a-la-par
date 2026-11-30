import type { ClockConfig, ClockState } from '../data/db'

export const idleClock = (): ClockState => ({ status: 'idle', startedAt: 0, accumulated: 0 })

export function elapsedMs(state: ClockState, now = Date.now()) {
  return state.accumulated + (state.status === 'running' ? now - state.startedAt : 0)
}

export const startClock = (now = Date.now()): ClockState => ({
  status: 'running',
  startedAt: now,
  accumulated: 0
})

export function pauseClock(state: ClockState, now = Date.now()): ClockState {
  if (state.status !== 'running') return state
  return { status: 'paused', startedAt: 0, accumulated: elapsedMs(state, now) }
}

export function resumeClock(state: ClockState, now = Date.now()): ClockState {
  if (state.status !== 'paused') return state
  return { status: 'running', startedAt: now, accumulated: state.accumulated }
}

export interface ClockView {
  /** Lo que se muestra en grande. */
  seconds: number
  /** Cuánto del anillo está lleno, de 0 a 1. */
  progress: number
  /** Palabra corta bajo los números. */
  label: string
  /** Fase actual (sólo intervalos). */
  phase: 'work' | 'pause' | 'done' | null
  /** El temporizador llegó a cero. */
  finished: boolean
}

/** Traduce el estado guardado a lo que debe verse en pantalla en este instante. */
export function viewClock(config: ClockConfig, state: ClockState, now = Date.now()): ClockView {
  const elapsed = Math.max(0, elapsedMs(state, now)) / 1000

  if (config.kind === 'stopwatch') {
    return {
      seconds: Math.floor(elapsed),
      progress: (elapsed % 60) / 60,
      label: state.status === 'idle' ? 'listo para partir' : state.status === 'paused' ? 'en pausa' : 'tiempo total',
      phase: null,
      finished: false
    }
  }

  if (config.kind === 'rest') {
    if (state.status === 'idle') {
      return { seconds: config.restSeconds, progress: 0, label: 'marca una serie para descansar', phase: null, finished: false }
    }
    const left = Math.max(0, config.restSeconds - elapsed)
    const finished = left <= 0
    return {
      seconds: Math.ceil(left),
      progress: Math.min(1, elapsed / config.restSeconds),
      label: finished ? 'a la siguiente serie' : state.status === 'paused' ? 'en pausa' : 'descanso',
      phase: null,
      finished
    }
  }

  if (config.kind === 'intervals') {
    const cycle = config.workSeconds + config.pauseSeconds
    const total = cycle * config.rounds
    if (state.status === 'idle') {
      return {
        seconds: config.workSeconds,
        progress: 0,
        label: `${config.rounds} rondas`,
        phase: 'work',
        finished: false
      }
    }
    if (elapsed >= total) {
      return { seconds: 0, progress: 1, label: 'listo, buen trabajo', phase: 'done', finished: true }
    }
    const round = Math.floor(elapsed / cycle)
    const inCycle = elapsed - round * cycle
    const working = inCycle < config.workSeconds
    const phaseLength = working ? config.workSeconds : config.pauseSeconds
    const inPhase = working ? inCycle : inCycle - config.workSeconds
    const paused = state.status === 'paused' ? ', en pausa' : ''
    return {
      seconds: Math.ceil(phaseLength - inPhase),
      progress: inPhase / phaseLength,
      label: `${working ? 'trabajo' : 'pausa'}, ronda ${round + 1} de ${config.rounds}${paused}`,
      phase: working ? 'work' : 'pause',
      finished: false
    }
  }

  return { seconds: 0, progress: 0, label: '', phase: null, finished: false }
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, totalSeconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}
