import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { db } from '../data/db'
import { countedWorkouts, dayStart, exerciseProgress } from '../data/stats'
import { formatMonth, formatNumber, formatShortDate, plural, setText } from '../lib/format'
import { ChevronIcon, NextIcon, PrevIcon } from '../components/Icons'
import { TopBar } from '../components/TopBar'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export function History() {
  const [monthOffset, setMonthOffset] = useState(0)
  const data = useLiveQuery(async () => {
    const [workouts, sets, exercises] = await Promise.all([db.workouts.toArray(), db.sets.toArray(), db.exercises.toArray()])
    const counted = countedWorkouts(workouts, sets).sort((a, b) => b.startedAt - a.startedAt)
    const doneByWorkout = new Map<string, number>()
    const usedExercises = new Set<string>()
    for (const s of sets) {
      if (!s.done) continue
      doneByWorkout.set(s.workoutId, (doneByWorkout.get(s.workoutId) ?? 0) + 1)
      usedExercises.add(s.exerciseId)
    }
    return {
      counted,
      doneByWorkout,
      exercises: exercises.filter((e) => usedExercises.has(e.id)).sort((a, b) => a.name.localeCompare(b.name, 'es'))
    }
  }, [])

  if (!data) return null
  const { counted, doneByWorkout, exercises } = data

  const today = new Date()
  const month = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1)
  const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1)
  const inMonth = counted.filter((w) => w.startedAt >= month.getTime() && w.startedAt < nextMonth.getTime())
  const trainedDays = new Set(inMonth.map((w) => dayStart(w.startedAt)))

  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const leading = (month.getDay() + 6) % 7
  const todayStart = dayStart(Date.now())

  return (
    <main className="page">
      <h1 className="title">Historial</h1>

      <section style={{ marginTop: 28 }} aria-label="Calendario">
        <div className="month__head">
          <p className="month__name">{formatMonth(month.getTime())}</p>
          <div className="month__nav">
            <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => setMonthOffset((m) => m - 1)}>
              <PrevIcon />
            </button>
            <button type="button" className="icon-button" aria-label="Mes siguiente" disabled={monthOffset >= 0} style={{ opacity: monthOffset >= 0 ? 0.3 : 1 }} onClick={() => setMonthOffset((m) => m + 1)}>
              <NextIcon />
            </button>
          </div>
        </div>
        <div className="month__grid">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="month__weekday" aria-hidden>
              {d}
            </span>
          ))}
          {Array.from({ length: leading }, (_, i) => (
            <span key={`x${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = new Date(month.getFullYear(), month.getMonth(), i + 1).getTime()
            const trained = trainedDays.has(day)
            return (
              <span
                key={i}
                className={`month__day${trained ? ' month__day--trained' : ''}${day === todayStart ? ' month__day--today' : ''}`}
                aria-label={trained ? `Día ${i + 1}, entrenaste` : undefined}
              >
                {i + 1}
              </span>
            )
          })}
        </div>
        <p className="quiet small" style={{ marginTop: 12 }}>
          {inMonth.length === 0 ? 'Sin entrenamientos este mes.' : `${plural(inMonth.length, 'entrenamiento', 'entrenamientos')} este mes.`}
        </p>
      </section>

      {inMonth.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2 className="heading">Días</h2>
          <ul className="list">
            {inMonth.map((w) => (
              <li key={w.id}>
                <Link to={`/entrenamiento/${w.id}`} className="item">
                  <span className="item__main">
                    <span className="item__title">{w.name}</span>
                    <span className="item__meta">
                      {formatShortDate(w.startedAt)}, {plural(doneByWorkout.get(w.id) ?? 0, 'serie', 'series')}
                    </span>
                  </span>
                  <ChevronIcon />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {exercises.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2 className="heading">Cómo has avanzado</h2>
          <ul className="list">
            {exercises.map((e) => (
              <li key={e.id}>
                <Link to={`/ejercicio/${e.id}`} className="item">
                  <span className="item__main">
                    <span className="item__title">{e.name}</span>
                  </span>
                  <ChevronIcon />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {counted.length === 0 && (
        <p className="quiet" style={{ marginTop: 28 }}>
          Cuando termines tu primer entrenamiento, aparecerá aquí.
        </p>
      )}
    </main>
  )
}

export function ExerciseProgress() {
  const { id = '' } = useParams()
  const data = useLiveQuery(async () => {
    const [exercise, sets, workouts] = await Promise.all([db.exercises.get(id), db.sets.where('exerciseId').equals(id).toArray(), db.workouts.toArray()])
    return { exercise, points: exerciseProgress(sets, workouts, id) }
  }, [id])

  if (!data?.exercise) return null
  const { exercise, points } = data
  const byWeight = exercise.measure === 'peso'
  const value = (p: (typeof points)[number]) => (byWeight ? p.weight : p.reps)

  return (
    <main className="page page--sin-nav">
      <TopBar />
      <h1 className="title">{exercise.name}</h1>
      <p className="lead">
        {byWeight ? 'Tu serie más pesada de cada día.' : exercise.measure === 'tiempo' ? 'Tu serie más larga de cada día.' : 'Tu mejor serie de cada día.'}
      </p>

      {points.length === 0 ? (
        <p className="quiet" style={{ marginTop: 28 }}>
          Todavía no hay series cumplidas de este ejercicio.
        </p>
      ) : (
        <>
          {points.length > 1 && <Chart values={points.map(value)} dates={points.map((p) => p.date)} unit={byWeight ? 'kg' : exercise.measure === 'tiempo' ? 's' : ''} />}
          <ul className="list" style={{ marginTop: 24 }}>
            {[...points].reverse().map((p) => (
              <li key={p.date}>
                <div className="item">
                  <span className="item__main">
                    <span className="item__title">{setText(exercise.measure, p.weight, p.reps, exercise.perDumbbell)}</span>
                    <span className="item__meta">{formatShortDate(p.date)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}

/** Una línea simple: sin ejes llenos de números, sólo dónde empezaste y dónde vas. */
function Chart({ values, dates, unit }: { values: number[]; dates: number[]; unit: string }) {
  const width = 360
  const height = 200
  const pad = { top: 28, right: 16, bottom: 52, left: 16 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const x = (i: number) => pad.left + (i / (values.length - 1)) * (width - pad.left - pad.right)
  const y = (v: number) => pad.top + (1 - (v - min) / range) * (height - pad.top - pad.bottom)
  const path = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const last = values.length - 1
  const label = (v: number) => `${formatNumber(v)}${unit ? ` ${unit}` : ''}`

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Pasaste de ${label(values[0])} a ${label(values[last])}`} style={{ marginTop: 28 }}>
      <line className="chart__grid" x1={pad.left} x2={width - pad.right} y1={height - pad.bottom} y2={height - pad.bottom} />
      <path className="chart__line" d={path} />
      {values.map((v, i) => (
        <circle key={i} className="chart__point" cx={x(i)} cy={y(v)} r={values.length > 14 ? 2.5 : 4} />
      ))}
      <text className="chart__label" x={x(0)} y={y(values[0]) + (values[0] <= values[last] ? 24 : -12)}>
        {label(values[0])}
      </text>
      <text className="chart__label" x={x(last)} y={y(values[last]) - 12} textAnchor="end">
        {label(values[last])}
      </text>
      <text className="chart__label" x={x(0)} y={height - 6}>
        {formatShortDate(dates[0])}
      </text>
      <text className="chart__label" x={x(last)} y={height - 6} textAnchor="end">
        {formatShortDate(dates[last])}
      </text>
    </svg>
  )
}
