import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { db, newId, type RoutineItem } from '../data/db'
import { archiveRoutine, saveRoutine, toLocalItems, toSharedItems } from '../data/actions'
import { archiveGroupRoutine, getGroupRoutine, groupsEnabled, listGroupRoutines, listGroups, saveGroupRoutine } from '../sync/remote'
import { useRemote } from '../sync/useRemote'
import { plural } from '../lib/format'
import { ChevronIcon } from '../components/Icons'
import { ExercisePicker } from '../components/ExercisePicker'
import { Sheet } from '../components/Sheet'
import { Stepper } from '../components/Stepper'
import { TopBar } from '../components/TopBar'

export function Routines() {
  const routines = useLiveQuery(() => db.routines.orderBy('updatedAt').reverse().toArray(), [])
  if (!routines) return null
  const visible = routines.filter((r) => !r.archived)

  return (
    <main className="page">
      <h1 className="title">Rutinas</h1>
      <p className="lead">Arma una vez lo que sueles hacer y después sólo la eliges.</p>

      {visible.length > 0 && (
        <ul className="list" style={{ marginTop: 28 }}>
          {visible.map((r) => (
            <li key={r.id}>
              <Link to={`/rutinas/${r.id}`} className="item">
                <span className="item__main">
                  <span className="item__title">{r.name}</span>
                  <span className="item__meta">{plural(r.items.length, 'ejercicio', 'ejercicios')}</span>
                </span>
                <ChevronIcon />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div style={{ marginTop: 28 }}>
        <Link to="/rutinas/nueva" className="button button--soft">
          Crear rutina
        </Link>
      </div>

      {groupsEnabled && <GroupRoutineLists />}
    </main>
  )
}

function GroupRoutineLists() {
  const { data } = useRemote(
    async () => {
      const [groups, routines] = await Promise.all([listGroups(), listGroupRoutines()])
      return groups.map((g) => ({ group: g, routines: routines.filter((r) => r.group_id === g.id) }))
    },
    [],
    ['group_routines', 'group_members']
  )
  if (!data) return null
  return (
    <>
      {data.map(({ group, routines }) => (
        <section key={group.id} style={{ marginTop: 36 }}>
          <h2 className="heading">De {group.name}</h2>
          {routines.length > 0 && (
            <ul className="list">
              {routines.map((r) => (
                <li key={r.id}>
                  <Link to={`/grupo/${group.id}/rutina/${r.id}`} className="item">
                    <span className="item__main">
                      <span className="item__title">{r.name}</span>
                      <span className="item__meta">{plural(r.items.length, 'ejercicio', 'ejercicios')}</span>
                    </span>
                    <ChevronIcon />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link to={`/grupo/${group.id}/rutina/nueva`} className="link">
            Crear rutina para {group.name}
          </Link>
        </section>
      ))}
    </>
  )
}

export function RoutineEditor() {
  const { id } = useParams()
  const isNew = !id || id === 'nueva'
  const existing = useLiveQuery(async () => (isNew ? null : ((await db.routines.get(id!)) ?? null)), [id])
  if (existing === undefined) return null
  if (!isNew && !existing) return <Navigate to="/rutinas" replace />
  const routineId = existing?.id ?? null
  return (
    <RoutineForm
      key={id}
      title={routineId ? 'Editar rutina' : 'Nueva rutina'}
      back="/rutinas"
      initialName={existing?.name ?? ''}
      initialItems={existing?.items ?? []}
      onSave={(name, items) => saveRoutine({ id: routineId ?? newId(), name, items })}
      onRemove={routineId ? () => archiveRoutine(routineId) : undefined}
    />
  )
}

/** Una rutina del grupo: se guarda con nombres de ejercicio, y cada celular la traduce a los suyos. */
export function GroupRoutineEditor() {
  const { groupId = '', id = '' } = useParams()
  const isNew = id === 'nueva'
  const [initial, setInitial] = useState<{ name: string; items: RoutineItem[] } | null | undefined>(isNew ? { name: '', items: [] } : undefined)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isNew) return
    getGroupRoutine(id)
      .then(async (r) => setInitial(r ? { name: r.name, items: await toLocalItems(r.items) } : null))
      .catch(() => setError('No se pudo cargar la rutina. Revisa tu conexión.'))
  }, [id, isNew])

  if (error) return <main className="page page--sin-nav"><TopBar /><p className="quiet">{error}</p></main>
  if (initial === undefined) return null
  if (initial === null) return <Navigate to={`/grupo/${groupId}`} replace />

  return (
    <RoutineForm
      key={id}
      title={isNew ? 'Nueva rutina del grupo' : 'Rutina del grupo'}
      back={`/grupo/${groupId}`}
      initialName={initial.name}
      initialItems={initial.items}
      note="Todos en el grupo ven esta rutina. Cada uno anota sus propios pesos."
      onSave={async (name, items) =>
        saveGroupRoutine({ ...(isNew ? {} : { id }), group_id: groupId, name, items: await toSharedItems(items) })
      }
      onRemove={isNew ? undefined : () => archiveGroupRoutine(id)}
    />
  )
}

interface FormProps {
  title: string
  back: string
  note?: string
  initialName: string
  initialItems: RoutineItem[]
  onSave: (name: string, items: RoutineItem[]) => Promise<unknown>
  onRemove?: () => Promise<unknown>
}

function RoutineForm({ title, back, note, initialName, initialItems, onSave, onRemove }: FormProps) {
  const navigate = useNavigate()
  const [saveError, setSaveError] = useState<string | null>(null)
  const exercises = useLiveQuery(async () => new Map((await db.exercises.toArray()).map((e) => [e.id, e])), [])
  const [name, setName] = useState(initialName)
  const [items, setItems] = useState(initialItems)
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)

  const save = async () => {
    try {
      await onSave(name.trim(), items)
      navigate(back, { replace: true })
    } catch {
      setSaveError('No se pudo guardar. Revisa tu conexión e intenta de nuevo.')
    }
  }

  const editingItem = editing !== null ? items[editing] : null
  const editingExercise = editingItem ? exercises?.get(editingItem.exerciseId) : undefined
  const updateItem = (changes: Partial<RoutineItem>) =>
    setItems((list) => list.map((item, i) => (i === editing ? { ...item, ...changes } : item)))

  return (
    <main className="page page--sin-nav">
      <TopBar to={back} />
      <h1 className="title">{title}</h1>
      {note && <p className="lead">{note}</p>}

      <label className="field" style={{ marginTop: 28 }}>
        <span className="field__label">Nombre</span>
        <input className="input" placeholder="Por ejemplo, Pecho y tríceps" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      <section style={{ marginTop: 32 }}>
        <h2 className="heading">Ejercicios</h2>
        {items.length === 0 ? (
          <p className="quiet">Agrega los ejercicios en el orden en que los haces.</p>
        ) : (
          <ul className="list">
            {items.map((item, i) => {
              const exercise = exercises?.get(item.exerciseId)
              const unit = exercise?.measure === 'tiempo' ? 'segundos' : 'repeticiones'
              return (
                <li key={item.exerciseId}>
                  <button type="button" className="item" onClick={() => setEditing(i)}>
                    <span className="item__main">
                      <span className="item__title">{exercise?.name}</span>
                      <span className="item__meta">
                        {plural(item.sets, 'serie', 'series')} de {item.reps} {unit}
                      </span>
                    </span>
                    <ChevronIcon />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <button type="button" className="link" onClick={() => setPicking(true)}>
          Agregar ejercicio
        </button>
      </section>

      <div style={{ marginTop: 32, display: 'grid', gap: 8 }}>
        <button type="button" className="button" disabled={!name.trim() || items.length === 0} onClick={save}>
          Guardar rutina
        </button>
        {onRemove && (
          <button
            type="button"
            className="link link--quiet"
            style={{ justifyContent: 'center' }}
            onClick={async () => {
              try {
                await onRemove()
                navigate(back, { replace: true })
              } catch {
                setSaveError('No se pudo quitar. Revisa tu conexión e intenta de nuevo.')
              }
            }}
          >
            Quitar esta rutina
          </button>
        )}
        {saveError && (
          <p className="quiet small" role="alert">
            {saveError}
          </p>
        )}
      </div>

      {picking && (
        <ExercisePicker
          exclude={items.map((i) => i.exerciseId)}
          onClose={() => setPicking(false)}
          onPick={async (exerciseId) => {
            const exercise = await db.exercises.get(exerciseId)
            setItems((list) => [...list, { exerciseId, sets: 3, reps: exercise?.measure === 'tiempo' ? 30 : 10 }])
            setPicking(false)
          }}
        />
      )}

      {editingItem && (
        <Sheet title={editingExercise?.name ?? 'Ejercicio'} onClose={() => setEditing(null)}>
          <Stepper label="Series" value={editingItem.sets} step={1} min={1} max={20} onChange={(v) => updateItem({ sets: v })} />
          <Stepper
            label={editingExercise?.measure === 'tiempo' ? 'Segundos' : 'Repeticiones'}
            value={editingItem.reps}
            step={editingExercise?.measure === 'tiempo' ? 5 : 1}
            min={1}
            max={999}
            onChange={(v) => updateItem({ reps: v })}
          />
          <div style={{ marginTop: 24, display: 'grid', gap: 8 }}>
            <button type="button" className="button" onClick={() => setEditing(null)}>
              Listo
            </button>
            <button
              type="button"
              className="link link--quiet"
              style={{ justifyContent: 'center' }}
              onClick={() => {
                setItems((list) => list.filter((_, i) => i !== editing))
                setEditing(null)
              }}
            >
              Quitar de la rutina
            </button>
          </div>
        </Sheet>
      )}
    </main>
  )
}
