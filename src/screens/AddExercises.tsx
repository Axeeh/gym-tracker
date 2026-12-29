import { useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import type { AppState, Exercise } from '../types'
import { nEx } from '../format'
import { uid } from '../logic'
import { catalogById, customExercise, fromCatalog } from '../catalog'
import { addExercises } from '../store'
import { go } from '../device'
import { toast } from '../flash'
import { useI18n } from '../i18n'
import { ExercisePicker, type Custom } from './Picker'

// Add catalog or custom exercises to an existing day in the plan
export function AddExercises({ state, dayId }: { state: AppState; dayId: string }) {
  const { lang, t } = useI18n()
  const day = state.days.find((d) => d.id === dayId)
  const [picks, setPicks] = useState<string[]>([])
  const [customs, setCustoms] = useState<Custom[]>([])

  if (!day) {
    return (
      <main className="screen">
        <div className="empty">
          <h2>{t.common.dayNotFound}</h2>
          <p>
            <a className="btn btn-secondary" href="#/scheda">
              {t.common.backToPlan}
            </a>
          </p>
        </div>
      </main>
    )
  }

  // Catalog exercises already in this day (duplicates carry a "catalogId-<uid>" suffix)
  const present = new Set(
    day.exercises.map((ex) => ex.id.replace(/-[a-z0-9]{12,}$/, '')).filter((id) => catalogById(id)),
  )
  const count = picks.length + customs.length

  const back = () => go(`/scheda/${day.id}`)

  const confirm = () => {
    const used = new Set(state.days.flatMap((d) => d.exercises.map((ex) => ex.id)))
    const added: Exercise[] = [
      ...picks.map((id) => fromCatalog(catalogById(id)!, used, lang)),
      ...customs.map((c) => customExercise(c.name, used)),
    ]
    addExercises(day.id, added)
    toast(added.length === 1 ? t.addExercises.addedOne : t.addExercises.addedMany(added.length))
    back()
  }

  return (
    <div data-color={day.color}>
      <main className="screen builder">
        <div className="topbar">
          <div className="topbar-row">
            <button type="button" className="back" onClick={back}>
              <ChevronLeft size={26} aria-hidden="true" />
              {day.name}
            </button>
          </div>
        </div>
        <header className="head">
          <h1>{t.common.addExercises}</h1>
          <div className="picker-day">
            <span className="dot" aria-hidden="true" />
            {day.name}
          </div>
        </header>
        <ExercisePicker
          dayName={day.name}
          picked={picks}
          present={present}
          onToggle={(id) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
          customs={customs}
          onAddCustom={(name) => setCustoms((c) => [...c, { id: uid(), name }])}
          onRemoveCustom={(id) => setCustoms((c) => c.filter((x) => x.id !== id))}
        />
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <button type="button" className="btn btn-primary btn-block" disabled={count === 0} onClick={confirm}>
            <span aria-live="polite">
              {count ? t.addExercises.addCount(nEx(count, lang)) : t.common.addExercises}
            </span>
          </button>
        </div>
      </footer>
    </div>
  )
}
