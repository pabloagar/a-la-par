import { useCallback, useEffect, useRef, useState } from 'react'
import { ensureSignedIn, supabase } from './remote'

interface RemoteState<T> {
  data: T | undefined
  error: string | null
  reload: () => void
}

let channelCount = 0

/**
 * Carga datos del grupo y los vuelve a cargar cuando algo cambia en las tablas indicadas
 * (lo que otro miembro anotó llega solo) o cuando vuelve la conexión.
 */
export function useRemote<T>(load: () => Promise<T>, deps: unknown[], tables: string[]): RemoteState<T> {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string | null>(null)
  const loadRef = useRef(load)
  loadRef.current = load

  const reload = useCallback(() => {
    if (!supabase) return
    loadRef
      .current()
      .then((result) => {
        setData(result)
        setError(null)
      })
      .catch((e: Error) => setError(navigator.onLine ? e.message : 'offline'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    if (!supabase) return
    reload()
    let timer: number | undefined
    const soon = () => {
      clearTimeout(timer)
      timer = window.setTimeout(reload, 250)
    }
    const sb = supabase
    const channel = sb.channel(`cambios-${++channelCount}`)
    let active = true
    ensureSignedIn()
      .then(() => {
        if (!active) return
        for (const table of tables) {
          channel.on('postgres_changes', { event: '*', schema: 'public', table }, soon)
        }
        channel.subscribe()
      })
      .catch(() => undefined)
    window.addEventListener('online', reload)
    document.addEventListener('visibilitychange', soon)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('online', reload)
      document.removeEventListener('visibilitychange', soon)
      void sb.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, tables.join(',')])

  return { data, error, reload }
}
