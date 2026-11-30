import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import './styles.css'

registerSW({ immediate: true })

// Un link de invitación abierto por primera vez: se guarda para después de la bienvenida.
const invite = location.hash.match(/^#\/unirse\/([a-z0-9]+)/i)
if (invite) {
  try {
    localStorage.setItem('a-la-par:invitacion', invite[1])
  } catch {
    /* sin almacenamiento: la persona puede volver a abrir el link */
  }
}

// Pide al navegador que no borre los datos guardados en este celular.
void navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
