import type { ClockConfig, ClockState } from '../data/db'
import { db } from '../data/db'
import { ensureSignedIn, supabase } from './remote'

/**
 * Reloj compartido. En la base se guarda el estado con la hora del servidor; cada celular
 * lo traduce a su propia hora. Así el reloj marca lo mismo en todos aunque sus relojes difieran.
 */
let offsetPromise: Promise<number> | null = null

/** Cuánto se adelanta el servidor respecto a este celular, en ms. */
export function serverOffset(): Promise<number> {
  offsetPromise ??= (async () => {
    if (!supabase) return 0
    await ensureSignedIn()
    let best = { rtt: Infinity, offset: 0 }
    for (let i = 0; i < 4; i++) {
      const t0 = Date.now()
      const { data, error } = await supabase.rpc('server_now')
      const t1 = Date.now()
      if (error || typeof data !== 'number') return 0
      const rtt = t1 - t0
      if (rtt < best.rtt) best = { rtt, offset: data - (t0 + t1) / 2 }
    }
    return Math.round(best.offset)
  })().catch(() => 0)
  return offsetPromise
}

const shift = (state: ClockState, by: number): ClockState =>
  state.status === 'running' ? { ...state, startedAt: state.startedAt + by } : state

export const toServer = (state: ClockState, offset: number) => shift(state, offset)
export const toLocal = (state: ClockState, offset: number) => shift(state, -offset)

/** Escribe el reloj para todos. */
export async function pushSharedClock(sessionId: string, state: ClockState) {
  if (!supabase) return
  const offset = await serverOffset()
  await supabase
    .from('group_sessions')
    .update({ clock_state: toServer(state, offset), updated_at: new Date().toISOString() })
    .eq('id', sessionId)
}

interface RemoteClock {
  shared_clock: boolean
  clock: ClockConfig | null
  clock_state: ClockState | null
}

async function applyRemote(workoutId: string, row: RemoteClock) {
  if (!row.shared_clock || !row.clock_state) return
  const offset = await serverOffset()
  const local = toLocal(row.clock_state, offset)
  const workout = await db.workouts.get(workoutId)
  if (!workout) return
  const same = JSON.stringify(workout.clockState) === JSON.stringify(local) && JSON.stringify(workout.clock) === JSON.stringify(row.clock)
  if (!same) await db.workouts.update(workoutId, { clockState: local, ...(row.clock ? { clock: row.clock } : {}) })
}

/**
 * Mantiene el reloj de este entrenamiento igual al del grupo: lo lee al entrar,
 * escucha cada cambio y lo vuelve a leer al recuperar señal o volver a la app.
 */
export function followSharedClock(workoutId: string, sessionId: string) {
  if (!supabase) return () => undefined
  const sb = supabase
  let active = true
  const refresh = async () => {
    const { data } = await sb.from('group_sessions').select('shared_clock, clock, clock_state').eq('id', sessionId).maybeSingle()
    if (active && data) await applyRemote(workoutId, data as RemoteClock)
  }
  const channel = sb.channel(`reloj-${sessionId}-${Math.random().toString(36).slice(2)}`)
  ensureSignedIn()
    .then(() => {
      if (!active) return
      channel
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'group_sessions', filter: `id=eq.${sessionId}` }, (payload) => {
          void applyRemote(workoutId, payload.new as RemoteClock)
        })
        .subscribe()
      void refresh()
    })
    .catch(() => undefined)
  const onVisible = () => document.visibilityState === 'visible' && void refresh()
  window.addEventListener('online', refresh)
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    active = false
    window.removeEventListener('online', refresh)
    document.removeEventListener('visibilitychange', onVisible)
    void sb.removeChannel(channel)
  }
}
