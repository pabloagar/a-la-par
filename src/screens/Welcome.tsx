import { useState } from 'react'
import { saveGoal, saveProfile } from '../data/actions'
import { Mark } from '../components/Icons'

const DAYS = [1, 2, 3, 4, 5, 6, 7]

export function Welcome() {
  const [step, setStep] = useState<'name' | 'goal'>('name')
  const [name, setName] = useState('')
  const [perWeek, setPerWeek] = useState(2)

  if (step === 'name') {
    return (
      <form
        className="welcome"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) setStep('goal')
        }}
      >
        <Mark className="welcome__mark" />
        <h1 className="title">Hola. ¿Cómo te llamas?</h1>
        <p className="lead">Así te verán los demás cuando entrenen juntos.</p>
        <div style={{ marginTop: 28 }}>
          <input
            className="input input--big"
            aria-label="Tu nombre"
            autoComplete="given-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="welcome__actions">
          <button className="button" type="submit" disabled={!name.trim()}>
            Seguir
          </button>
        </div>
      </form>
    )
  }

  const finish = async (withGoal: boolean) => {
    await saveProfile(name)
    if (withGoal) await saveGoal(perWeek)
  }

  return (
    <div className="welcome">
      <Mark className="welcome__mark" />
      <h1 className="title">¿Cuántas veces por semana quieres entrenar?</h1>
      <p className="lead">Es tu meta. Cada semana que la cumplas suma a tu racha. La puedes cambiar cuando quieras.</p>
      <div className="chips" style={{ margin: '28px 0 0' }}>
        {DAYS.map((d) => (
          <button key={d} type="button" className="chip" aria-pressed={perWeek === d} onClick={() => setPerWeek(d)}>
            {d}
          </button>
        ))}
      </div>
      <div className="welcome__actions">
        <button className="button" type="button" onClick={() => finish(true)}>
          Empezar
        </button>
        <button className="link link--quiet" type="button" style={{ justifyContent: 'center' }} onClick={() => finish(false)}>
          Ahora no
        </button>
      </div>
    </div>
  )
}
