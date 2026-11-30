import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../data/db'
import { saveGoal, saveProfile } from '../data/actions'
import { TopBar } from '../components/TopBar'
import { pushProfile } from '../sync/push'

const DAYS = [1, 2, 3, 4, 5, 6, 7]
const TABLES = ['profile', 'exercises', 'routines', 'workouts', 'sets', 'goals'] as const

export function Settings() {
  const data = useLiveQuery(async () => ({ profile: await db.profile.get('me'), goal: await db.goals.get('weekly') }), [])
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (data?.profile) setName(data.profile.name)
  }, [data?.profile])

  if (!data) return null

  const exportData = async () => {
    const dump: Record<string, unknown[]> = {}
    for (const t of TABLES) dump[t] = await db.table(t).toArray()
    const blob = new Blob([JSON.stringify({ app: 'a-la-par', version: 1, data: dump })], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `a-la-par-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMessage('Copia descargada.')
  }

  const importData = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text())
      if (parsed?.app !== 'a-la-par') throw new Error('formato')
      await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
        for (const t of TABLES) {
          const rows = parsed.data?.[t]
          if (Array.isArray(rows)) await db.table(t).bulkPut(rows)
        }
      })
      setMessage('Copia recuperada.')
    } catch {
      setMessage('Ese archivo no es una copia de A la par.')
    }
  }

  return (
    <main className="page page--sin-nav">
      <TopBar to="/" />
      <h1 className="title">Ajustes</h1>

      <form
        style={{ marginTop: 28 }}
        onSubmit={async (e) => {
          e.preventDefault()
          if (name.trim()) {
            await saveProfile(name)
            void pushProfile()
            setMessage('Nombre guardado.')
          }
        }}
      >
        <label className="field">
          <span className="field__label">Tu nombre</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {data.profile && name.trim() !== data.profile.name && (
          <button type="submit" className="link">
            Guardar nombre
          </button>
        )}
      </form>

      <section style={{ marginTop: 32 }}>
        <h2 className="heading">Tu meta</h2>
        <p className="quiet small">Veces por semana. Cada semana que la cumplas suma a tu racha.</p>
        <div className="chips" style={{ margin: '14px 0 0' }}>
          {DAYS.map((d) => (
            <button key={d} type="button" className="chip" aria-pressed={data.goal?.perWeek === d} onClick={() => saveGoal(d).then(pushProfile)}>
              {d}
            </button>
          ))}
        </div>
        {data.goal && (
          <button type="button" className="link link--quiet" onClick={() => db.goals.delete('weekly').then(pushProfile)}>
            Quitar la meta
          </button>
        )}
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 className="heading">Tus datos</h2>
        <p className="quiet small">Todo se guarda en este celular. Descarga una copia de vez en cuando por si lo cambias.</p>
        <div className="row-actions">
          <button type="button" className="link" onClick={exportData}>
            Descargar copia
          </button>
          <button type="button" className="link link--quiet" onClick={() => fileRef.current?.click()}>
            Recuperar copia
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void importData(file)
            e.target.value = ''
          }}
        />
      </section>

      <p className="quiet small" role="status" style={{ marginTop: 24, minHeight: 24 }}>
        {message}
      </p>
    </main>
  )
}
