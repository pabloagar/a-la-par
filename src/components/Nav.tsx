import { NavLink } from 'react-router-dom'

export function Nav() {
  return (
    <nav className="nav" aria-label="Secciones">
      <div className="nav__inner">
        <NavLink to="/" end className="nav__link">
          Inicio
        </NavLink>
        <NavLink to="/historial" className="nav__link">
          Historial
        </NavLink>
        <NavLink to="/rutinas" className="nav__link">
          Rutinas
        </NavLink>
      </div>
    </nav>
  )
}
