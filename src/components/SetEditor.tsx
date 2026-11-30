import { useState } from 'react'
import type { Measure, SetLog } from '../data/db'
import { removeSet, updateSet } from '../data/actions'
import { Sheet } from './Sheet'
import { Stepper } from './Stepper'

/** Corregir el peso o las repeticiones de una serie. */
export function SetEditor({
  set,
  measure,
  perDumbbell,
  onClose
}: {
  set: SetLog
  measure: Measure
  perDumbbell?: boolean
  onClose: () => void
}) {
  const [weight, setWeight] = useState(set.weight)
  const [reps, setReps] = useState(set.reps)

  const save = async () => {
    await updateSet(set.id, { weight, reps })
    onClose()
  }

  return (
    <Sheet title={`Serie ${set.index + 1}`} onClose={onClose}>
      {measure === 'peso' && <Stepper label={perDumbbell ? 'Kilos por mancuerna' : 'Kilos'} value={weight} step={2.5} decimals max={999} onChange={setWeight} />}
      <Stepper
        label={measure === 'tiempo' ? 'Segundos' : 'Repeticiones'}
        value={reps}
        step={measure === 'tiempo' ? 5 : 1}
        max={measure === 'tiempo' ? 3600 : 999}
        onChange={setReps}
      />
      <div style={{ marginTop: 24 }}>
        <button type="button" className="button" onClick={save}>
          Guardar
        </button>
        <div className="row-actions" style={{ justifyContent: 'center', marginTop: 8 }}>
          <button
            type="button"
            className="link link--quiet"
            onClick={async () => {
              await removeSet(set.id)
              onClose()
            }}
          >
            Quitar esta serie
          </button>
        </div>
      </div>
    </Sheet>
  )
}
