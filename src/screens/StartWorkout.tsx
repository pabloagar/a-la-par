import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db, type ClockConfig, type ClockKind, type ClockState } from '../data/db'
import { startWorkout, toLocalItems } from '../data/actions'
import { activeSessions, groupsEnabled, listGroupRoutines, listGroups, startOrJoinSession } from '../sync/remote'
import { useRemote } from '../sync/useRemote'
import { serverOffset, toLocal, toServer } from '../sync/sharedClock'
import { idleClock, startClock } from '../lib/clock'
import { primeAudio } from '../lib/feedback'
import { plural } from '../lib/format'
import { TopBar } from '../components/TopBar'
import { Stepper } from '../components/Stepper'

const STORAGE_KEY = 'a-la-par:reloj'
const DEFAULT_CLOCK: ClockConfig = { kind: 'rest', restSeconds: 90, workSeconds: 40, pauseSeconds: 20, rounds: 8 }

function loadClock(): ClockConfig {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? { ...DEFAULT_CLOCK, ...JSON.parse(saved) } : DEFAULT_CLOCK
  } catch {
    return DEFAULT_CLOCK
  }
}

const CLOCKS: Array<[ClockKind, string, string]> = [
  ['rest', 'Descanso entre series', 'Al marcar una serie parte la cuenta regresiva.'],
  ['stopwatch', 'Cronómetro', 'Cuenta el tiempo total del entrenamiento.'],
  ['intervals', 'Intervalos', 'Trabajo y pausa por rondas, como en un circuito.'],
  ['none', 'Sin reloj', 'Sólo para anotar.']
]

const clockName = (kind?: ClockKind) => CLOCKS.find(([k]) => k === kind)?.[1].toLowerCase() ?? 'reloj'

const REST_OPTIONS = [60, 90, 120, 180]
const restLabel = (s: number) => (s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)

/** La rutina elegida: una tuya ("local:id"), una del grupo ("grupo:id") o libre (null). */
type RoutineKey = string | null

export function StartWorkout() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const routines = useLiveQuery(() => db.routines.orderBy('updatedAt').reverse().toArray(), [])
  const [groupId, setGroupId] = useState<string | null>(params.get('grupo'))
  const [routineKey, setRoutineKey] = useState<RoutineKey>(params.get('rutina') ? `local:${params.get('rutina')}` : null)
  const [clock, setClock] = useState<ClockConfig>(loadClock)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shareClock, setShareClock] = useState(false)

  const remote = useRemote(
    async () => {
      const [groups, groupRoutines, sessions] = await Promise.all([listGroups(), listGroupRoutines(), activeSessions()])
      return { groups, groupRoutines, sessions }
    },
    [],
    ['group_members', 'group_routines', 'group_sessions']
  )

  const visible = (routines ?? []).filter((r) => !r.archived)
  const groups = remote.data?.groups ?? []
  const group = groups.find((g) => g.id === groupId) ?? null
  const groupRoutines = (remote.data?.groupRoutines ?? []).filter((r) => r.group_id === groupId)
  const session = remote.data?.sessions.find((s) => s.group_id === groupId) ?? null
  const update = (changes: Partial<ClockConfig>) => setClock((c) => ({ ...c, ...changes }))

  // Si el grupo ya está entrenando una de sus rutinas, se propone la misma.
  useEffect(() => {
    if (!session) return
    const same = groupRoutines.find((r) => r.name === session.name)
    if (same) setRoutineKey(`grupo:${same.id}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id])

  const start = async () => {
    setStarting(true)
    setError(null)
    primeAudio()
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clock))
    } catch {
      /* sin almacenamiento: se usa el valor por defecto la próxima vez */
    }

    let routine: Parameters<typeof startWorkout>[0]['routine'] = null
    if (routineKey?.startsWith('local:')) {
      const local = visible.find((r) => r.id === routineKey.slice(6))
      if (local) routine = { id: local.id, name: local.name, items: local.items }
    } else if (routineKey?.startsWith('grupo:')) {
      const shared = groupRoutines.find((r) => r.id === routineKey.slice(6))
      if (shared) routine = { id: null, name: shared.name, items: await toLocalItems(shared.items) }
    }

    let joined: Parameters<typeof startWorkout>[0]['group'] = null
    let useClock = clock
    let sharedClock: { state: ClockState } | null = null
    if (group) {
      try {
        // Reloj compartido: se guarda con la hora del servidor para que todos lo vean igual.
        let sharedInit: { clock: ClockConfig; clock_state: ClockState } | null = null
        if (!session && shareClock && clock.kind !== 'none') {
          const initial = clock.kind === 'stopwatch' ? startClock() : idleClock()
          sharedInit = { clock, clock_state: toServer(initial, await serverOffset()) }
        }
        const s = await startOrJoinSession(group.id, routine?.name ?? 'Entrenamiento libre', sharedInit)
        joined = { id: group.id, name: group.name, sessionId: s.id }
        if (s.shared_clock && s.clock && s.clock_state) {
          useClock = s.clock as ClockConfig
          sharedClock = { state: toLocal(s.clock_state as ClockState, await serverOffset()) }
        }
      } catch {
        setError(navigator.onLine ? 'No se pudo conectar con el grupo. Intenta de nuevo.' : 'Sin internet no se puede entrenar con el grupo. Puedes entrenar solo y se guarda igual.')
        setStarting(false)
        return
      }
    }

    const id = await startWorkout({ routine, clock: useClock, group: joined, sharedClock })
    navigate(`/entrenando/${id}`, { replace: true })
  }

  const radio = (key: RoutineKey, title: string, detail: string) => (
    <button key={key ?? 'libre'} type="button" role="radio" className="choice" aria-checked={routineKey === key} onClick={() => setRoutineKey(key)}>
      <span className="choice__mark" />
      <span>
        {title}
        <span className="choice__detail">{detail}</span>
      </span>
    </button>
  )

  return (
    <main className="page page--sin-nav">
      <TopBar to="/" />
      <h1 className="title">Entrenar</h1>

      {groupsEnabled && groups.length > 0 && (
        <section style={{ marginTop: 32 }} role="radiogroup" aria-label="Con quién">
          <h2 className="heading">Con quién</h2>
          <button type="button" role="radio" className="choice" aria-checked={groupId === null} onClick={() => setGroupId(null)}>
            <span className="choice__mark" />
            <span>Solo</span>
          </button>
          {groups.map((g) => {
            const live = remote.data?.sessions.find((s) => s.group_id === g.id)
            return (
              <button key={g.id} type="button" role="radio" className="choice" aria-checked={groupId === g.id} onClick={() => setGroupId(g.id)}>
                <span className="choice__mark" />
                <span>
                  {g.name}
                  <span className="choice__detail">
                    {live ? `Entrenando ahora: ${live.name}. Te unes y ven cómo va cada uno.` : 'Ven cómo va cada uno mientras entrenan.'}
                  </span>
                </span>
              </button>
            )
          })}
        </section>
      )}

      <section style={{ marginTop: 32 }} role="radiogroup" aria-label="Rutina">
        <h2 className="heading">Qué vas a hacer</h2>
        {group && groupRoutines.map((r) => radio(`grupo:${r.id}`, r.name, `Rutina de ${group.name}, ${plural(r.items.length, 'ejercicio', 'ejercicios')}`))}
        {visible.map((r) => radio(`local:${r.id}`, r.name, plural(r.items.length, 'ejercicio', 'ejercicios')))}
        {radio(null, 'Libre', 'Agregas los ejercicios sobre la marcha.')}
      </section>

      {session?.shared_clock ? (
        <section style={{ marginTop: 32 }}>
          <h2 className="heading">Reloj</h2>
          <p className="quiet">
            {group?.group_members.find((m) => m.user_id === session.started_by)?.profiles?.name ?? 'Alguien'} puso un reloj compartido (
            {clockName((session.clock as ClockConfig | null)?.kind)}). Al unirte verás el mismo, en vivo.
          </p>
        </section>
      ) : (
      <section style={{ marginTop: 32 }} role="radiogroup" aria-label="Reloj">
        <h2 className="heading">Reloj</h2>
        {group && !session && (
          <div className="chips" style={{ margin: '0 0 8px' }} aria-label="Reloj del grupo">
            <button type="button" className="chip" aria-pressed={!shareClock} onClick={() => setShareClock(false)}>
              Cada uno el suyo
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={shareClock}
              onClick={() => {
                setShareClock(true)
                if (clock.kind === 'none') update({ kind: 'intervals' })
              }}
            >
              El mismo para todos
            </button>
          </div>
        )}
        {group && !session && (
          <p className="quiet small" style={{ marginBottom: 4 }}>
            {shareClock
              ? 'Para la videollamada: si alguien lo pausa o lo inicia, cambia para todos.'
              : 'Para el gimnasio: cada uno descansa a su ritmo.'}
          </p>
        )}
        {CLOCKS.filter(([kind]) => !(shareClock && group && !session && kind === 'none')).map(([kind, title, detail]) => (
          <div key={kind}>
            <button type="button" role="radio" className="choice" aria-checked={clock.kind === kind} onClick={() => update({ kind })}>
              <span className="choice__mark" />
              <span>
                {title}
                <span className="choice__detail">
                  {kind === 'rest' && shareClock && group && !session ? 'Alguien lo inicia y corre para todos a la vez.' : detail}
                </span>
              </span>
            </button>
            {clock.kind === 'rest' && kind === 'rest' && (
              <div className="chips" aria-label="Duración del descanso">
                {REST_OPTIONS.map((s) => (
                  <button key={s} type="button" className="chip" aria-pressed={clock.restSeconds === s} onClick={() => update({ restSeconds: s })}>
                    {restLabel(s)}
                  </button>
                ))}
              </div>
            )}
            {clock.kind === 'intervals' && kind === 'intervals' && (
              <div style={{ marginLeft: 36 }}>
                <p className="quiet small">Tiempos en segundos.</p>
                <Stepper label="Trabajo" value={clock.workSeconds} step={5} min={5} max={600} onChange={(v) => update({ workSeconds: v })} />
                <Stepper label="Pausa" value={clock.pauseSeconds} step={5} min={0} max={600} onChange={(v) => update({ pauseSeconds: v })} />
                <Stepper label="Rondas" value={clock.rounds} step={1} min={1} max={50} onChange={(v) => update({ rounds: v })} />
              </div>
            )}
          </div>
        ))}
      </section>
      )}

      <div style={{ marginTop: 36 }}>
        <button type="button" className="button" onClick={start} disabled={starting}>
          {group ? (session ? `Unirme a ${group.name}` : `Empezar con ${group.name}`) : 'Empezar'}
        </button>
        {error && (
          <p className="quiet small" role="alert" style={{ marginTop: 12 }}>
            {error}
          </p>
        )}
      </div>
    </main>
  )
}
