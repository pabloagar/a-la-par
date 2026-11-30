import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  activeSessions,
  createGroup,
  inviteLink,
  joinGroup,
  leaveGroup,
  listGroupRoutines,
  listGroups,
  myUserId,
  peekGroup,
  type Group,
  type GroupSession
} from '../sync/remote'
import { useRemote } from '../sync/useRemote'
import { pushProfile } from '../sync/push'
import { plural } from '../lib/format'
import { ChevronIcon } from '../components/Icons'
import { Sheet } from '../components/Sheet'
import { TopBar } from '../components/TopBar'

export const PENDING_INVITE = 'a-la-par:invitacion'

const OFFLINE = 'Los grupos necesitan internet. Tus entrenamientos se siguen guardando en este celular.'

function errorText(error: string | null) {
  if (!error) return null
  return error === 'offline' ? OFFLINE : 'No se pudo cargar. Revisa tu conexión e intenta de nuevo.'
}

/** "Tomás", "Tomás y Nico", "Tomás, Nico y Vale". */
export function namesList(names: string[]) {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
}

function useMe() {
  const [me, setMe] = useState<string | null>(null)
  useEffect(() => {
    myUserId().then(setMe, () => undefined)
  }, [])
  return me
}

/** En el inicio: tus grupos y quién está entrenando ahora. */
export function GroupsSection() {
  const me = useMe()
  const { data, error } = useRemote(
    async () => {
      const [groups, sessions] = await Promise.all([listGroups(), activeSessions()])
      return { groups, sessions }
    },
    [],
    ['group_members', 'group_sessions', 'session_progress', 'profiles']
  )

  return (
    <section>
      <h2 className="heading">Tus grupos</h2>
      {error && !data && <p className="quiet small">{errorText(error)}</p>}
      {data && data.groups.length === 0 && (
        <p className="quiet">
          Para entrenar con tu hermano o amigos,{' '}
          <Link to="/grupos/nuevo" className="link" style={{ minHeight: 0 }}>
            crea un grupo
          </Link>{' '}
          y compárteles el link.
        </p>
      )}
      {data && data.groups.length > 0 && (
        <ul className="list">
          {data.groups.map((g) => (
            <li key={g.id}>
              <Link to={`/grupo/${g.id}`} className="item">
                <span className="item__main">
                  <span className="item__title">{g.name}</span>
                  <span className="item__meta">{groupMeta(g, data.sessions, me)}</span>
                </span>
                <ChevronIcon />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data && data.groups.length > 0 && (
        <Link to="/grupos/nuevo" className="link link--quiet">
          Crear otro grupo
        </Link>
      )}
    </section>
  )
}

function groupMeta(group: Group, sessions: GroupSession[], me: string | null) {
  const session = sessions.find((s) => s.group_id === group.id)
  const others = group.group_members.filter((m) => m.user_id !== me).map((m) => m.profiles?.name ?? 'Alguien')
  if (session) {
    const who = group.group_members.find((m) => m.user_id === session.started_by)
    const name = session.started_by === me ? 'Estás' : `${who?.profiles?.name ?? 'Alguien'} está`
    return `${name} entrenando ${session.name.toLowerCase()} ahora. Toca para unirte.`
  }
  if (others.length === 0) return 'Todavía sólo estás tú. Invita a alguien.'
  return `Con ${namesList(others)}`
}

export function NewGroup() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <main className="page page--sin-nav">
      <TopBar to="/" />
      <h1 className="title">Nuevo grupo</h1>
      <p className="lead">Después te damos un link para invitar por WhatsApp.</p>
      <form
        style={{ marginTop: 28 }}
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          setBusy(true)
          setError(null)
          try {
            await pushProfile()
            const group = await createGroup(name)
            navigate(`/grupo/${group.id}?nuevo=1`, { replace: true })
          } catch {
            setError(navigator.onLine ? 'No se pudo crear el grupo. Intenta de nuevo.' : OFFLINE)
            setBusy(false)
          }
        }}
      >
        <label className="field">
          <span className="field__label">Nombre del grupo</span>
          <input className="input" autoFocus placeholder="Por ejemplo, Hermanos" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div style={{ marginTop: 20 }}>
          <button type="submit" className="button" disabled={!name.trim() || busy}>
            Crear grupo
          </button>
        </div>
        {error && (
          <p className="quiet small" role="alert" style={{ marginTop: 16 }}>
            {error}
          </p>
        )}
      </form>
    </main>
  )
}

async function shareInvite(group: Group): Promise<string> {
  const url = inviteLink(group.invite_code)
  const text = `Entrena conmigo en «${group.name}» con A la par`
  try {
    if (navigator.share) {
      await navigator.share({ title: 'A la par', text, url })
      return ''
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return ''
  }
  try {
    await navigator.clipboard.writeText(`${text}: ${url}`)
    return 'Link copiado. Pégalo en WhatsApp.'
  } catch {
    return url
  }
}

export function GroupScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const me = useMe()
  const [message, setMessage] = useState('')
  const [confirmLeave, setConfirmLeave] = useState(false)
  const isNew = new URLSearchParams(location.hash.split('?')[1]).get('nuevo') === '1'

  const { data, error } = useRemote(
    async () => {
      const [groups, routines, sessions] = await Promise.all([listGroups(), listGroupRoutines(id), activeSessions()])
      return { group: groups.find((g) => g.id === id) ?? null, routines, session: sessions.find((s) => s.group_id === id) ?? null }
    },
    [id],
    ['group_members', 'group_routines', 'group_sessions', 'profiles']
  )

  if (!data) {
    return (
      <main className="page page--sin-nav">
        <TopBar to="/" />
        {error && <p className="quiet">{errorText(error)}</p>}
      </main>
    )
  }
  if (!data.group) {
    return (
      <main className="page page--sin-nav">
        <TopBar to="/" />
        <p className="quiet">Ya no estás en este grupo.</p>
      </main>
    )
  }

  const { group, routines, session } = data
  const members = [...group.group_members].sort((a, b) => a.joined_at.localeCompare(b.joined_at))
  const alone = members.length === 1

  return (
    <main className="page page--sin-nav">
      <TopBar to="/" />
      <h1 className="title">{group.name}</h1>
      {isNew && alone && <p className="lead">Listo. Ahora invita a los demás con el link.</p>}

      <div style={{ marginTop: 28, display: 'grid', gap: 12 }}>
        {/* Si todavía estás solo, lo primero es invitar. */}
        <Link to={`/entrenar?grupo=${group.id}`} className={`button${alone ? ' button--soft' : ''}`} style={{ order: alone ? 2 : 1 }}>
          {session ? `Unirme a ${session.name.toLowerCase()}` : 'Entrenar con el grupo'}
        </Link>
        <button
          type="button"
          className={`button${alone ? '' : ' button--soft'}`}
          style={{ order: alone ? 1 : 2 }}
          onClick={async () => setMessage(await shareInvite(group))}
        >
          Invitar
        </button>
        {message && (
          <p className="quiet small" role="status" style={{ wordBreak: 'break-all', order: 3 }}>
            {message}
          </p>
        )}
      </div>

      {session && (
        <p className="quiet" style={{ marginTop: 16 }}>
          {members.find((m) => m.user_id === session.started_by)?.profiles?.name ?? 'Alguien'} empezó {session.name.toLowerCase()}. Al unirte
          verás cómo va cada uno.
        </p>
      )}

      <section style={{ marginTop: 36 }}>
        <h2 className="heading">Personas</h2>
        <ul className="list">
          {members.map((m) => (
            <li key={m.user_id}>
              <div className="item">
                <span className="item__main">
                  <span className="item__title">
                    {m.profiles?.name ?? 'Alguien'}
                    {m.user_id === me ? ' (tú)' : ''}
                  </span>
                  <span className="item__meta">{memberMeta(m.profiles)}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 className="heading">Rutinas del grupo</h2>
        {routines.length === 0 ? (
          <p className="quiet small">Una rutina del grupo la ven todos. Cada uno anota sus propios pesos.</p>
        ) : (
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
          Crear rutina del grupo
        </Link>
      </section>

      <div style={{ marginTop: 32 }}>
        <button type="button" className="link link--quiet" onClick={() => setConfirmLeave(true)}>
          Salir del grupo
        </button>
      </div>

      {confirmLeave && (
        <Sheet title={`¿Salir de ${group.name}?`} onClose={() => setConfirmLeave(false)}>
          <p className="quiet">Tus entrenamientos siguen en tu historial. Para volver, alguien del grupo te comparte el link.</p>
          <div style={{ marginTop: 24, display: 'grid', gap: 8 }}>
            <button type="button" className="button button--soft" onClick={() => setConfirmLeave(false)}>
              Quedarme
            </button>
            <button
              type="button"
              className="link link--quiet"
              style={{ justifyContent: 'center' }}
              onClick={async () => {
                await leaveGroup(group.id)
                navigate('/', { replace: true })
              }}
            >
              Salir del grupo
            </button>
          </div>
        </Sheet>
      )}
    </main>
  )
}

function memberMeta(p: Group['group_members'][number]['profiles']) {
  if (!p) return ''
  if (!p.goal_per_week) return `${plural(p.this_week, 'entrenamiento', 'entrenamientos')} esta semana`
  const week = `${p.this_week} de ${p.goal_per_week} esta semana`
  if (p.streak === 0) return week
  return `${week}, racha de ${plural(p.streak, 'semana', 'semanas')}`
}

export function JoinGroup() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState<Awaited<ReturnType<typeof peekGroup>> | undefined>()

  useEffect(() => {
    try {
      localStorage.removeItem(PENDING_INVITE)
    } catch {
      /* sin almacenamiento */
    }
    peekGroup(code).then(setInvite, () => setError(navigator.onLine ? 'No se pudo abrir la invitación.' : OFFLINE))
  }, [code])

  return (
    <main className="page page--sin-nav">
      <TopBar to="/" />
      {invite === null && (
        <>
          <h1 className="title">Este link no funciona</h1>
          <p className="lead">Pide que te lo vuelvan a mandar desde el grupo.</p>
        </>
      )}
      {invite && (
        <>
          <h1 className="title">Te invitaron a {invite.group_name}</h1>
          <p className="lead">
            {invite.member_names.length > 0
              ? `Ya ${invite.member_names.length === 1 ? 'está' : 'están'} ${namesList(invite.member_names)}.`
              : ''}{' '}
            Verán tu nombre y tu racha, y cómo vas
            cuando entrenen juntos. Tus series siguen siendo tuyas.
          </p>
          <div style={{ marginTop: 28 }}>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await pushProfile()
                  const groupId = await joinGroup(code)
                  navigate(`/grupo/${groupId}`, { replace: true })
                } catch {
                  setError('No se pudo unir. Intenta de nuevo.')
                  setBusy(false)
                }
              }}
            >
              Unirme
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="quiet small" role="alert" style={{ marginTop: 16 }}>
          {error}
        </p>
      )}
    </main>
  )
}
