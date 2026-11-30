import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { db, seedIfEmpty } from './data/db'
import { Nav } from './components/Nav'
import { Welcome } from './screens/Welcome'
import { Home } from './screens/Home'
import { StartWorkout } from './screens/StartWorkout'
import { WorkoutScreen } from './screens/WorkoutScreen'
import { WorkoutDetail } from './screens/WorkoutDetail'
import { RoutineEditor, Routines } from './screens/Routines'
import { ExerciseProgress, History } from './screens/History'
import { Settings } from './screens/Settings'
import { GroupScreen, JoinGroup, NewGroup, PENDING_INVITE } from './screens/Groups'
import { GroupRoutineEditor } from './screens/Routines'
import { groupsEnabled } from './sync/remote'
import { pushProfile } from './sync/push'

const WITH_NAV = ['/', '/historial', '/rutinas']

function Screens() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  // Si llegaste por un link de invitación antes de poner tu nombre, se retoma aquí.
  useEffect(() => {
    let code: string | null = null
    try {
      code = localStorage.getItem(PENDING_INVITE)
    } catch {
      code = null
    }
    if (code && groupsEnabled) navigate(`/unirse/${code}`, { replace: true })
    void pushProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/entrenar" element={<StartWorkout />} />
        <Route path="/entrenando/:id" element={<WorkoutScreen />} />
        <Route path="/entrenamiento/:id" element={<WorkoutDetail />} />
        <Route path="/historial" element={<History />} />
        <Route path="/ejercicio/:id" element={<ExerciseProgress />} />
        <Route path="/rutinas" element={<Routines />} />
        <Route path="/rutinas/:id" element={<RoutineEditor />} />
        <Route path="/ajustes" element={<Settings />} />
        {groupsEnabled && (
          <>
            <Route path="/grupos/nuevo" element={<NewGroup />} />
            <Route path="/grupo/:id" element={<GroupScreen />} />
            <Route path="/grupo/:groupId/rutina/:id" element={<GroupRoutineEditor />} />
            <Route path="/unirse/:code" element={<JoinGroup />} />
          </>
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {WITH_NAV.includes(location.pathname) && <Nav />}
    </>
  )
}

export function App() {
  useEffect(() => {
    void seedIfEmpty()
  }, [])
  const profile = useLiveQuery(async () => (await db.profile.get('me')) ?? null, [])

  if (profile === undefined) return null
  return (
    <div className="app">
      {profile ? (
        <HashRouter>
          <Screens />
        </HashRouter>
      ) : (
        <Welcome />
      )}
    </div>
  )
}
