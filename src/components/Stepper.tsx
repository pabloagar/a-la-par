import { useEffect, useState } from 'react'
import { formatNumber } from '../lib/format'

interface Props {
  label: string
  value: number
  step: number
  min?: number
  max?: number
  decimals?: boolean
  onChange: (value: number) => void
}

/** Un número con botones − y +, que también se puede escribir a mano. */
export function Stepper({ label, value, step, min = 0, max = 9999, decimals = false, onChange }: Props) {
  const [draft, setDraft] = useState(formatNumber(value))
  useEffect(() => {
    setDraft(formatNumber(value))
  }, [value])

  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  const commit = () => {
    const parsed = Number(draft.replace(',', '.'))
    if (Number.isFinite(parsed)) onChange(clamp(decimals ? Math.round(parsed * 100) / 100 : Math.round(parsed)))
    else setDraft(formatNumber(value))
  }

  return (
    <div className="stepper">
      <span className="stepper__label">{label}</span>
      <div className="stepper__control">
        <button type="button" className="stepper__button" aria-label={`Menos ${label.toLowerCase()}`} onClick={() => onChange(clamp(value - step))}>
          −
        </button>
        <input
          className="stepper__value"
          inputMode={decimals ? 'decimal' : 'numeric'}
          aria-label={label}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <button type="button" className="stepper__button" aria-label={`Más ${label.toLowerCase()}`} onClick={() => onChange(clamp(value + step))}>
          +
        </button>
      </div>
    </div>
  )
}
