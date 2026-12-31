import { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, Minus, Plus } from 'lucide-react'
import type { AppState, Day, DraftExercise, Exercise, Session } from '../types'
import { draftProgress, lastLog, progressionFor } from '../logic'
import { fmtClock, fmtKg, fmtNum, fmtPart, fmtSet, fmtSets, nSets, relDay } from '../format'
import {
  addSet,
  bumpWeights,
  discardDraft,
  finishDraft,
  openDraft,
  removeSet,
  setEntry,
  toggleDone,
} from '../store'
import { go, useWakeLock } from '../device'
import { showResult, toast } from '../flash'
import { useI18n } from '../i18n'
import { Pictogram, Sheet, StepField } from '../ui'
import { iconFor } from '../icons'

// Ignore accidental double taps on the plate CTA within 450 ms, even if the button
// advances to the next set or next exercise in between
let lastTap = 0
const isDoubleTap = () => {
  const now = Date.now()
  if (now - lastTap < 450) return true
  lastTap = now
  return false
}

const hasValue = (d?: DraftExercise) => !!d?.sets.some((s) => s.e.some((en) => en.w != null || en.r != null))

const isDone = (d?: DraftExercise) => !!d && d.sets.length > 0 && d.sets.every((s) => s.done)

export function Workout({ state, dayId }: { state: AppState; dayId: string }) {
  const { t } = useI18n()
  const day = state.days.find((d) => d.id === dayId)
  const draft = state.drafts[dayId]
  const [finishing, setFinishing] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  // One open exercise at a time. undefined = initial auto-pick, null = all collapsed
  const [chosen, setChosen] = useState<string | null | undefined>(undefined)
  const firstOpen = useRef<string | undefined>(undefined)
  const scrollTo = useRef<string | null>(null)

  // Open (or sync with the plan) before the first paint
  useLayoutEffect(() => {
    if (day) openDraft(day.id)
  }, [day])

  // Keep the opened exercise anchored right beneath the top bar so primary controls stay put
  useLayoutEffect(() => {
    if (!scrollTo.current) return
    const box = document.getElementById(scrollTo.current)
    box?.scrollIntoView({ block: 'start' })
    box?.querySelector('button')?.focus({ preventScroll: true })
    scrollTo.current = null
  }, [chosen])

  // Same anchor when resuming an already-started workout
  const ready = !!draft
  useLayoutEffect(() => {
    if (ready && firstOpen.current && firstOpen.current !== day?.exercises[0]?.id)
      document.getElementById(`box-${firstOpen.current}`)?.scrollIntoView({ block: 'start' })
    // Run only when the draft first becomes ready
  }, [ready])

  useWakeLock(!!draft)

  if (!day) {
    return (
      <main className="screen">
        <div className="empty">
          <h2>{t.common.dayNotFound}</h2>
          <p>{t.workout.missingBody}</p>
          <p>
            <a className="btn btn-secondary" href="#/">
              {t.workout.backHome}
            </a>
          </p>
        </div>
      </main>
    )
  }
  if (!draft) return null

  const { done, total } = draftProgress(day, draft)
  const todo = day.exercises.filter((ex) => !isDone(draft.exercises[ex.id]))
  // Resume from a half-finished exercise, or start from the first unfinished one.
  // Picked once on open; moving to the next exercise always requires an explicit tap
  firstOpen.current ??= (
    todo.find((ex) => draft.exercises[ex.id]?.sets.some((s) => s.done)) ??
    todo[0] ??
    day.exercises[0]
  )?.id
  const openId = chosen === undefined ? firstOpen.current : chosen

  const open = (id: string | null) => {
    if (id) scrollTo.current = `box-${id}`
    setChosen(id)
  }

  const canSaveAll = day.exercises.some((ex) => hasValue(draft.exercises[ex.id]))

  // Next unfinished exercise after this one, wrapping back to the top
  const nextAfter = (ex: Exercise) => {
    const i = day.exercises.indexOf(ex)
    return [...day.exercises.slice(i + 1), ...day.exercises.slice(0, i)].find((e) => todo.includes(e))
  }

  const finish = (includeAll: boolean) => {
    const res = finishDraft(day.id, includeAll)
    setFinishing(false)
    if (res) {
      showResult(res)
      go('/')
    }
  }

  return (
    <div data-color={day.color}>
      <main className="screen workout">
        <div className="topbar">
          <div className="topbar-row workout-bar">
            <a className="back" href="#/" aria-label={t.workout.backHomeLabel}>
              <ChevronLeft size={28} aria-hidden="true" />
            </a>
            <h1>{day.name}</h1>
            <span className="topbar-count num">
              {t.workout.setsProgress(done, total)}
              <span className="of">{t.workout.setsWord}</span>
            </span>
            {day.exercises.length > 0 && (
              <button type="button" className="btn btn-text" onClick={() => setFinishing(true)}>
                {t.workout.finish}
              </button>
            )}
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-label={t.workout.setsDoneLabel}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            <span style={{ transform: `scaleX(${total ? done / total : 0})` }} />
          </div>
        </div>

        {day.exercises.length === 0 && (
          <div className="empty">
            <h2>{t.common.noExercises}</h2>
            <p>{t.workout.emptyBody}</p>
            <a className="btn btn-primary" href={`#/scheda/aggiungi/${day.id}`}>
              {t.common.addExercises}
            </a>
          </div>
        )}

        <div className="group ex-list">
          {day.exercises.map((ex) => (
            <ExerciseBlock
              key={ex.id}
              day={day}
              ex={ex}
              draftEx={draft.exercises[ex.id]}
              sessions={state.sessions}
              open={openId === ex.id}
              onToggle={() => open(openId === ex.id ? null : ex.id)}
              next={nextAfter(ex)}
              onNext={(id) => open(id)}
              onFinish={() => setFinishing(true)}
            />
          ))}
        </div>

        {day.exercises.length > 0 && (
          <button type="button" className="btn btn-secondary btn-block" onClick={() => setFinishing(true)}>
            {t.workout.finishWorkout}
          </button>
        )}
        <div className="discard">
          <button type="button" className="btn btn-text danger" onClick={() => setDiscarding(true)}>
            {t.workout.discardWorkout}
          </button>
        </div>
      </main>

      <Sheet open={finishing} onClose={() => setFinishing(false)} labelledBy="finish-title">
        {done > 0 ? (
          <>
            <h2 id="finish-title">{t.workout.saveTitle(done, total)}</h2>
            {done < total && <p>{t.workout.uncheckedNotSaved}</p>}
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={() => finish(false)}>
                {t.workout.save}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setFinishing(false)}>
                {t.workout.keepTraining}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="finish-title">{t.workout.noneTickedTitle}</h2>
            <p>{canSaveAll ? t.workout.canSaveAllBody : t.workout.tickOneBody}</p>
            <div className="sheet-actions">
              {canSaveAll && (
                <button type="button" className="btn btn-primary" onClick={() => finish(true)}>
                  {t.workout.saveFilledSets}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setFinishing(false)}>
                {t.workout.backToWorkout}
              </button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet open={discarding} onClose={() => setDiscarding(false)} labelledBy="discard-title">
        <h2 id="discard-title">{t.workout.discardTitle}</h2>
        <p>{t.workout.discardBody}</p>
        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setDiscarding(false)
              discardDraft(day.id)
              toast(t.workout.discardedToast)
              go('/')
            }}
          >
            {t.workout.discardWorkout}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setDiscarding(false)}>
            {t.workout.keepTraining}
          </button>
        </div>
      </Sheet>
    </div>
  )
}

function ExerciseBlock({
  day,
  ex,
  draftEx,
  sessions,
  open,
  onToggle,
  next,
  onNext,
  onFinish,
}: {
  day: Day
  ex: Exercise
  draftEx?: DraftExercise
  sessions: Session[]
  open: boolean
  onToggle: () => void
  next?: Exercise
  onNext: (id: string) => void
  onFinish: () => void
}) {
  const { lang, t } = useI18n()
  const sets = draftEx?.sets ?? []
  const allDone = isDone(draftEx)
  const goal = ex.target != null ? `${sets.length} × ${ex.target}` : nSets(sets.length, lang)

  return (
    <section id={`box-${ex.id}`} className={`ex${open ? ' is-open' : ''}${allDone ? ' is-done' : ''}`}>
      <h2>
        <button
          type="button"
          className="row"
          aria-expanded={open}
          aria-controls={`ex-${ex.id}`}
          onClick={onToggle}
        >
          <span className="ex-icon">
            <Pictogram icon={iconFor(ex)} size={36} />
          </span>
          <span className="row-main">
            <span className="row-title">{ex.name}</span>
            <span className="row-sub">
              {open ? (
                <>
                  {goal} · {t.workout.rest(fmtClock(ex.rest))}
                  {ex.note && ` · ${ex.note}`}
                </>
              ) : (
                <span className="num">
                  {hasValue(draftEx)
                    ? (ex.parts ? ex.parts.map((name, p) => fmtPart(name, p, lang)) : [null]).map((name, p) => (
                        // Supersets show one line per part
                        <span key={p} className="part-sets">
                          {name && <span className="sr-only">{name}: </span>}
                          {fmtSets(sets.map((s) => s.e.slice(p, p + 1)), lang)}
                        </span>
                      ))
                    : goal}
                </span>
              )}
            </span>
          </span>
          <span className="ex-check">
            {allDone && <Check size={24} strokeWidth={2.6} aria-label={t.workout.done} />}
          </span>
        </button>
      </h2>
      {open && (
        <div className="ex-body" id={`ex-${ex.id}`}>
          <SetEditor
            day={day}
            ex={ex}
            draftEx={draftEx}
            sessions={sessions}
            next={next}
            onNext={onNext}
            onFinish={onFinish}
          />
        </div>
      )}
    </section>
  )
}

// Active exercise set editor: horizontal strip to pick a set and fixed-height color plate to edit it
function SetEditor({
  day,
  ex,
  draftEx,
  sessions,
  next,
  onNext,
  onFinish,
}: {
  day: Day
  ex: Exercise
  draftEx?: DraftExercise
  sessions: Session[]
  next?: Exercise
  onNext: (id: string) => void
  onFinish: () => void
}) {
  const { lang, t } = useI18n()
  const sets = draftEx?.sets ?? []
  const [picked, setPicked] = useState<number | null>(null)

  const todoIdx = sets.findIndex((s) => !s.done)
  const idx = picked != null && picked < sets.length ? picked : todoIdx
  const set = sets[idx]
  const last = lastLog(sessions, ex.id)
  const lastSet = last && last.session.source !== 'note' ? last.log.sets[idx] : undefined
  const suggestion = progressionFor(ex, sessions)
  const strip = useRef<HTMLDivElement>(null)

  // Keep the active set cell centered when the strip scrolls horizontally
  useLayoutEffect(() => {
    const el = strip.current
    const cell = el?.children[idx] as HTMLElement | undefined
    if (el && cell) el.scrollLeft = cell.offsetLeft - (el.clientWidth - cell.offsetWidth) / 2
  }, [idx, sets.length])

  const anyDone = sets.some((s) => s.done)
  // Match the exercise's progression step, falling back to 2.5 kg
  const wStep = ex.step > 0 ? ex.step : 2.5

  // Previous session reference for this exact set slot
  const before = (p: number) =>
    last &&
    lastSet?.[p] && (
      <span className="before num">
        <span>{relDay(last.session.date, undefined, lang)}</span> <span>{fmtSet([lastSet[p]], lang)}</span>
      </span>
    )

  const check = () => {
    if (isDoubleTap()) return
    toggleDone(day.id, ex.id, idx)
    setPicked(set.done ? idx : null)
  }

  return (
    <>
      <div ref={strip} className="set-strip" role="group" aria-label={t.workout.setsGroupLabel}>
        {sets.map((s, i) => (
          <button
            key={i}
            type="button"
            className={`set-cell${s.done ? ' is-done' : ''}`}
            aria-current={i === idx ? 'true' : undefined}
            aria-label={t.workout.setCellLabel(i + 1, fmtSet(s.e, lang), s.done)}
            onClick={() => setPicked(i)}
          >
            <span className="set-top">
              {s.done ? <Check size={18} strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            {s.e.map((en, p) => (
              <span key={p}>{fmtSet([en], lang)}</span>
            ))}
          </button>
        ))}
      </div>

      <div className={`plate current${ex.parts ? ' is-pair' : ''}`}>
        {set ? (
          <>
            <div className="current-head">
              <strong>{t.workout.setOf(idx + 1, sets.length)}</strong>
              {!ex.parts && before(0)}
              {!last && <span>{t.workout.firstTime}</span>}
            </div>
            {/* Keyed by set index so a focused field never leaks into the next set */}
            <div className="current-rows" key={idx}>
              {(ex.parts ?? [null]).map((rawPart, p) => {
                const partName = ex.parts ? fmtPart(rawPart, p, lang) : null
                const prefix = t.workout.setPrefix(idx + 1, partName)
                return (
                  <div key={p}>
                    {ex.parts && (
                      <p className="part-name">
                        <strong>{partName}</strong>
                        {before(p)}
                      </p>
                    )}
                    <StepField
                      value={set.e[p]?.w ?? null}
                      onChange={(v) => setEntry(day.id, ex.id, idx, p, 'w', v)}
                      label={t.workout.weightFieldLabel(prefix, !!ex.bodyweight)}
                      unit={t.workout.weightUnit(!!ex.bodyweight)}
                      decimals
                      placeholder={ex.bodyweight ? '0' : '–'}
                      step={wStep}
                      from={null}
                      what={fmtKg(wStep, lang)}
                    />
                    <StepField
                      value={set.e[p]?.r ?? null}
                      onChange={(v) => setEntry(day.id, ex.id, idx, p, 'r', v)}
                      label={t.workout.repsFieldLabel(prefix)}
                      unit={t.format.repsShort}
                      placeholder={ex.target != null ? String(ex.target) : ex.bodyweight ? 'max' : '–'}
                      step={1}
                      from={ex.target}
                      what={t.format.oneRep}
                    />
                  </div>
                )
              })}
            </div>
            <button
              type="button"
              className={`plate-btn${set.done ? ' is-off' : ''}`}
              aria-label={set.done ? t.workout.uncheckSetLabel(idx + 1) : t.workout.markSetDoneLabel(idx + 1)}
              onClick={check}
            >
              {set.done ? (
                t.workout.uncheck
              ) : (
                <>
                  <Check size={22} strokeWidth={3} aria-hidden="true" />
                  {t.workout.setDone}
                </>
              )}
            </button>
          </>
        ) : (
          <>
            <div className="current-head">{next && <strong>{t.workout.upNext}</strong>}</div>
            <div className="current-rows current-end">
              <strong>{next ? next.name : t.workout.allDone}</strong>
            </div>
            <button
              type="button"
              className="plate-btn"
              onClick={() => !isDoubleTap() && (next ? onNext(next.id) : onFinish())}
            >
              {next ? t.workout.goToNext : t.workout.finishWorkout}
            </button>
          </>
        )}
      </div>

      {/* Keep the suggestion slot occupied until the exercise ends so controls below never jump */}
      {(suggestion || !!draftEx?.bumped) && (
        <div className="suggest">
          <p>
            {draftEx?.bumped
              ? t.workout.weightIncreased(fmtKg(draftEx.bumped, lang))
              : suggestion?.kind === 'target'
                ? t.workout.targetHit
                : t.workout.sameWeight(suggestion?.times ?? 0)}
          </p>
          {!anyDone &&
            (draftEx?.bumped ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => bumpWeights(day.id, ex.id, -(draftEx.bumped ?? 0))}
              >
                {t.workout.undo}
              </button>
            ) : (
              suggestion && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => bumpWeights(day.id, ex.id, suggestion.step)}
                >
                  {t.workout.increaseByKg(fmtNum(suggestion.step, lang))}
                </button>
              )
            ))}
        </div>
      )}

      <div className="ex-actions">
        <button type="button" className="btn btn-text" onClick={() => addSet(day.id, ex.id)}>
          <Plus size={18} aria-hidden="true" />
          {t.workout.addSet}
        </button>
        {sets.length > 1 && (
          <button
            type="button"
            className="btn btn-text"
            onClick={() => {
              setPicked(null)
              removeSet(day.id, ex.id)
            }}
          >
            <Minus size={18} aria-hidden="true" />
            {t.workout.removeSet}
          </button>
        )}
      </div>
    </>
  )
}
