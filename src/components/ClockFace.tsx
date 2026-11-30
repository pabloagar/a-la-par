import { useEffect, useRef, useState } from 'react'
import type { ClockState, Workout } from '../data/db'
import { setClockState } from '../data/actions'
import { formatClock, idleClock, pauseClock, resumeClock, startClock, viewClock } from '../lib/clock'
import { chime, primeAudio } from '../lib/feedback'
import { useNow } from '../lib/useNow'
import { pushSharedClock } from '../sync/sharedClock'

const R = 110
const CIRCUMFERENCE = 2 * Math.PI * R

/** El reloj del entrenamiento: números grandes dentro de un anillo que se llena lento. */
export function ClockFace({
  workout,
  compact = false,
  showControls = true,
  label: labelOverride
}: {
  workout: Workout
  /** Más chico, para el modo una serie a la vez. */
  compact?: boolean
  showControls?: boolean
  /** Texto bajo los números en vez del de siempre (por ejemplo, qué viene después). */
  label?: string
}) {
  const { clock, clockState } = workout
  const now = useNow(clockState.status === 'running')
  const view = viewClock(clock, clockState, now)

  const shared = Boolean(workout.sharedClock && workout.groupSessionId)
  const save = (next: ClockState) => {
    primeAudio()
    void setClockState(workout.id, next)
    if (shared) void pushSharedClock(workout.groupSessionId!, next).catch(() => undefined)
  }

  // Avisar con un tono cuando termina el descanso o cambia la fase de un intervalo.
  const previous = useRef<{ phase: typeof view.phase; finished: boolean } | null>(null)
  useEffect(() => {
    const prev = previous.current
    previous.current = { phase: view.phase, finished: view.finished }
    if (!prev || clockState.status !== 'running') return
    if (view.finished && !prev.finished) chime('end')
    else if (view.phase && prev.phase && view.phase !== prev.phase && !view.finished) chime('phase')
  }, [view.phase, view.finished, clockState.status])

  // Cuando el anillo sale de la pantalla al bajar, aparece un reloj pequeño arriba.
  const faceRef = useRef<HTMLDivElement>(null)
  const [faceVisible, setFaceVisible] = useState(true)
  useEffect(() => {
    const el = faceRef.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setFaceVisible(entry.isIntersecting), { threshold: 0.2 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const isPause = view.phase === 'pause'
  const label = labelOverride ?? (shared && clock.kind === 'rest' && clockState.status === 'idle' ? 'descanso para todos' : view.label)
  const digits = formatClock(view.seconds)

  return (
    <>
      <section className={`clock${isPause ? ' clock--pause' : ''}${compact ? ' clock--compact' : ''}`} aria-label="Reloj">
        <div className="clock__face" ref={faceRef}>
          <svg className="clock__ring" viewBox="0 0 232 232" aria-hidden>
            <circle className="clock__track" cx="116" cy="116" r={R} />
            <circle
              className="clock__progress"
              cx="116"
              cy="116"
              r={R}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - view.progress)}
              style={{ opacity: view.progress > 0 ? 1 : 0 }}
            />
          </svg>
          <div className="clock__center">
            <div className="clock__digits" role="timer" aria-live="off">
              {digits}
            </div>
            <div className="clock__label">{label}</div>
          </div>
        </div>
        {showControls && <div className="clock__controls">{controls(clock.kind, clockState, view.finished, save, shared)}</div>}
        {shared && showControls && <p className="quiet small clock__shared">Reloj compartido: lo que hagas aquí cambia para todos.</p>}
      </section>

      <div
        className={`clock-mini${!faceVisible ? ' clock-mini--visible' : ''}${isPause ? ' clock-mini--pause' : ''}`}
        aria-hidden={faceVisible}
      >
        <div className="clock-mini__inner">
          <span className="clock-mini__digits">{digits}</span>
          <span className="quiet small">{label}</span>
        </div>
        <div className="clock-mini__bar" style={{ width: `${view.progress * 100}%` }} />
      </div>
    </>
  )
}

function controls(
  kind: Workout['clock']['kind'],
  state: ClockState,
  finished: boolean,
  save: (next: ClockState) => void,
  shared: boolean
) {
  const button = (label: string, next: () => ClockState, quiet = false) => (
    <button key={label} type="button" className={`link${quiet ? ' link--quiet' : ''}`} onClick={() => save(next())}>
      {label}
    </button>
  )

  if (kind === 'rest') {
    // Compartido: el descanso se inicia a propósito, para todos a la vez.
    if (shared && (state.status !== 'running' || finished)) return [button('Empezar descanso', startClock)]
    if (state.status !== 'running' || finished) return null
    return [
      button('Saltar descanso', idleClock, true),
      button('15 s más', () => ({ ...state, accumulated: state.accumulated - 15000 }))
    ]
  }

  if (kind === 'intervals' && finished) return [button('Otra vez', startClock)]

  if (state.status === 'idle') return [button('Empezar', startClock)]
  if (state.status === 'running') return [button('Pausar', () => pauseClock(state))]
  return [button('Seguir', () => resumeClock(state)), button('Reiniciar', idleClock, true)]
}

/** Cambiar el reloj desde otra parte de la pantalla (por ejemplo "Saltar descanso"), también para el grupo. */
export function saveClock(workout: Workout, next: ClockState) {
  primeAudio()
  void setClockState(workout.id, next)
  if (workout.sharedClock && workout.groupSessionId) void pushSharedClock(workout.groupSessionId, next).catch(() => undefined)
}
