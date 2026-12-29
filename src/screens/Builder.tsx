import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import type { AppState, ColorKey, Day, Exercise } from '../types'
import { COLORS, uid } from '../logic'
import { catalogById, catalogName, customExercise, fromCatalog } from '../catalog'
import { replacePlan } from '../store'
import { go } from '../device'
import { toast } from '../flash'
import { nEx } from '../format'
import { useI18n } from '../i18n'
import { ExercisePicker, type Custom } from './Picker'

type BuilderDay = { key: string; name: string; color: ColorKey; picks: string[]; customs: Custom[] }

const makeDays = (names: string[]): BuilderDay[] =>
  names.map((name, i) => ({ key: uid(), name, color: COLORS[i % COLORS.length], picks: [], customs: [] }))

// Build a plan from scratch: pick days, pick exercises per day, then review and save
export function Builder({ state }: { state: AppState }) {
  const { lang, t } = useI18n()
  const presets = t.builder.presets
  const [days, setDays] = useState<BuilderDay[]>(() => makeDays(presets[0].names))
  // -1 = days step, 0..n-1 = exercises for each day, n = review summary
  const [step, setStep] = useState(-1)
  const total = days.length + 2
  const current = step >= 0 && step < days.length ? days[step] : null
  const hasPlan = state.onboarded && state.days.some((d) => d.exercises.length > 0)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  // Functional update so rapid taps never clobber each other
  const patchDay = (key: string, fn: (d: BuilderDay) => Partial<BuilderDay>) =>
    setDays((ds) => ds.map((d) => (d.key === key ? { ...d, ...fn(d) } : d)))

  const back = () => {
    if (step > -1) setStep(step - 1)
    else go(state.onboarded ? '/scheda' : '/')
  }

  const create = () => {
    const used = new Set<string>()
    const plan: Day[] = days.map((d) => {
      // Reuse an existing day's ID when the name matches so history stays connected
      const existing = state.days.find((x) => x.name.trim().toLowerCase() === d.name.trim().toLowerCase())
      const exercises: Exercise[] = [
        ...d.picks.map((id) => fromCatalog(catalogById(id)!, used, lang)),
        ...d.customs.map((c) => customExercise(c.name, used)),
      ]
      return { id: existing?.id ?? uid(), name: d.name.trim(), color: d.color, exercises }
    })
    replacePlan(plan)
    toast(t.builder.createdToast)
    go('/')
  }

  const namesOk = days.every((d) => d.name.trim())
  const count = current ? current.picks.length + current.customs.length : 0

  return (
    <>
      <main className="screen builder">
        <div className="topbar">
          <div className="topbar-row">
            <button type="button" className="back" onClick={back}>
              <ChevronLeft size={26} aria-hidden="true" />
              {step === -1 ? t.common.cancel : t.common.back}
            </button>
            <span className="topbar-count">{t.builder.stepOf(step + 2, total)}</span>
          </div>
          <div className="progress" aria-hidden="true">
            <span style={{ transform: `scaleX(${(step + 2) / total})` }} />
          </div>
        </div>

        {step === -1 && (
          <>
            <header className="head">
              <h1>{t.builder.daysTitle}</h1>
            </header>

            <div className="presets" role="group" aria-label={t.builder.presetsLabel}>
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={days.map((d) => d.name).join('|') === p.names.join('|')}
                  onClick={() => setDays(makeDays(p.names))}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="group">
              {days.map((d, i) => (
                <div key={d.key} className="row day-row" data-color={d.color}>
                  <span className="dot" aria-hidden="true" />
                  <input
                    className="text-input"
                    value={d.name}
                    maxLength={24}
                    aria-label={t.builder.dayNameLabel(i + 1)}
                    onChange={(e) => {
                      const name = e.target.value
                      patchDay(d.key, () => ({ name }))
                    }}
                  />
                  <button
                    type="button"
                    className="icon-btn plain"
                    aria-label={t.builder.removeDayLabel(d.name, i + 1)}
                    disabled={days.length <= 1}
                    onClick={() => setDays((ds) => ds.filter((x) => x.key !== d.key))}
                  >
                    <X size={20} aria-hidden="true" />
                  </button>
                </div>
              ))}
              {days.length < 7 && (
                <div className="row-wrap">
                  <button
                    type="button"
                    className="row add-row"
                    onClick={() =>
                      setDays((ds) => [
                        ...ds,
                        ...makeDays([t.common.defaultDayN(ds.length + 1)]).map((d) => ({
                          ...d,
                          color: COLORS[ds.length % COLORS.length],
                        })),
                      ])
                    }
                  >
                    <Plus size={20} aria-hidden="true" />
                    {t.builder.addDay}
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {current && (
          <>
            <header className="head">
              <h1>{t.builder.chooseExercisesTitle}</h1>
              <div className="picker-day" data-color={current.color}>
                <span className="dot" aria-hidden="true" />
                {current.name}
              </div>
            </header>
            <ExercisePicker
              key={current.key}
              dayName={current.name}
              picked={current.picks}
              onToggle={(id) =>
                patchDay(current.key, (d) => ({
                  picks: d.picks.includes(id) ? d.picks.filter((x) => x !== id) : [...d.picks, id],
                }))
              }
              customs={current.customs}
              onAddCustom={(name) =>
                patchDay(current.key, (d) => ({ customs: [...d.customs, { id: uid(), name }] }))
              }
              onRemoveCustom={(id) =>
                patchDay(current.key, (d) => ({ customs: d.customs.filter((c) => c.id !== id) }))
              }
            />
          </>
        )}

        {step === days.length && (
          <>
            <header className="head">
              <h1>{t.builder.reviewTitle}</h1>
            </header>
            <div className="group">
              {days.map((d, i) => {
                const names = [
                  ...d.picks.map((id) => catalogName(catalogById(id)!, lang)),
                  ...d.customs.map((c) => c.name),
                ]
                return (
                  <button
                    key={d.key}
                    type="button"
                    className="row"
                    data-color={d.color}
                    onClick={() => setStep(i)}
                  >
                    <span className="dot" aria-hidden="true" />
                    <span className="row-main">
                      <span className="row-title">{d.name}</span>
                      <span className="row-sub">
                        {names.length
                          ? `${nEx(names.length, lang)} · ${names.join(', ')}`
                          : t.common.noExercises}
                      </span>
                    </span>
                    <ChevronRight className="row-end" size={20} aria-hidden="true" />
                  </button>
                )
              })}
            </div>
            {hasPlan && <p className="muted">{t.builder.replaceNotice}</p>}
          </>
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          {step === -1 && (
            <button type="button" className="btn btn-primary btn-block" disabled={!namesOk} onClick={() => setStep(0)}>
              {t.builder.chooseExercisesBtn}
            </button>
          )}
          {current && (
            <button type="button" className="btn btn-primary btn-block" onClick={() => setStep(step + 1)}>
              {step < days.length - 1 ? t.builder.next : t.builder.reviewTitle}
              <span className="num" aria-live="polite">
                · {nEx(count, lang)}
              </span>
            </button>
          )}
          {step === days.length && (
            <button type="button" className="btn btn-primary btn-block" onClick={create}>
              {t.builder.createPlanBtn}
            </button>
          )}
        </div>
      </footer>
    </>
  )
}
