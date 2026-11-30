import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../data/db'
import { countedWorkouts, weekSummary } from '../data/stats'
import { plural } from '../lib/format'
import { ChevronIcon } from '../components/Icons'
import { GroupsSection } from './Groups'
import { groupsEnabled } from '../sync/remote'

export function Home() {
  const data = useLiveQuery(async () => {
    const [profile, goal, workouts, sets, routines] = await Promise.all([
      db.profile.get('me'),
      db.goals.get('weekly'),
      db.workouts.toArray(),
      db.sets.toArray(),
      db.routines.orderBy('updatedAt').reverse().toArray()
    ])
    const active = workouts.find((w) => !w.endedAt)
    return { profile, goal, workouts, sets, routines: routines.filter((r) => !r.archived), active }
  }, [])

  if (!data) return null
  const { profile, goal, workouts, sets, routines, active } = data
  const summary = goal ? weekSummary(countedWorkouts(workouts, sets), goal.perWeek) : null

  return (
    <main className="page stack">
      <header>
        <h1 className="title">Hola, {profile?.name}</h1>
      </header>

      <section aria-label="Tu semana">
        {summary && goal ? (
          <Link to="/ajustes" style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}>
            <div className="week">
              <div className="dots" aria-hidden>
                {Array.from({ length: Math.max(goal.perWeek, summary.thisWeek) }, (_, i) => (
                  <span key={i} className={`dot${i < summary.thisWeek ? ' dot--on' : ''}`} />
                ))}
              </div>
              <span>
                {summary.thisWeek} de {goal.perWeek} esta semana
              </span>
            </div>
            <p className="quiet small" style={{ marginTop: 10 }}>
              {streakText(summary.streak, summary.thisWeek >= goal.perWeek)}
            </p>
          </Link>
        ) : (
          <Link to="/ajustes" className="link">
            Ponte una meta semanal
          </Link>
        )}
      </section>

      <section>
        {active ? (
          <Link to={`/entrenando/${active.id}`} className="button">
            Volver a {active.name.toLowerCase()}
          </Link>
        ) : (
          <Link to="/entrenar" className="button">
            Entrenar
          </Link>
        )}
      </section>

      <section>
        <h2 className="heading">Tus rutinas</h2>
        {routines.length === 0 ? (
          <p className="quiet">
            Todavía no tienes rutinas. <Link to="/rutinas/nueva" className="link" style={{ minHeight: 0 }}>Crea una</Link> o
            entrena libre y guárdalo como rutina al terminar.
          </p>
        ) : (
          <ul className="list">
            {routines.map((r) => (
              <li key={r.id}>
                <Link to={`/entrenar?rutina=${r.id}`} className="item">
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
      </section>

      {groupsEnabled && <GroupsSection />}

      <footer>
        <Link to="/ajustes" className="link link--quiet">
          Ajustes
        </Link>
      </footer>
    </main>
  )
}

function streakText(streak: number, metThisWeek: boolean) {
  if (streak === 0) return metThisWeek ? 'Meta cumplida esta semana.' : 'Cada semana que cumplas tu meta suma a tu racha.'
  const weeks = streak === 1 ? '1 semana' : `${streak} semanas seguidas`
  return metThisWeek ? `Meta cumplida. Llevas ${weeks}.` : `Llevas ${weeks} cumpliendo tu meta.`
}
