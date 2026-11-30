import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { BackIcon } from './Icons'

export function TopBar({ name, to, right }: { name?: string; to?: string; right?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <div className="topbar">
      <button type="button" className="icon-button" aria-label="Volver" onClick={() => (to ? navigate(to) : navigate(-1))}>
        <BackIcon />
      </button>
      <span className="topbar__name">{name}</span>
      {right}
    </div>
  )
}
