import { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, Minus, Plus } from 'lucide-react'
import type { AppState, Day, DraftExercise, Exercise, Session } from '../types'
import { draftProgress, lastLog, progressionFor } from '../logic'
import { fmtClock, fmtKg, fmtNum, fmtSet, fmtSets, relDay } from '../format'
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
import { Pictogram, Sheet, StepField } from '../ui'
import { iconFor } from '../icons'

// Un doppio tocco sul pulsante del blocco colorato vale uno, anche se nel frattempo il
// pulsante e' diventato quello della serie o dell'esercizio dopo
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
  const day = state.days.find((d) => d.id === dayId)
  const draft = state.drafts[dayId]
  const [finishing, setFinishing] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  // Un solo esercizio aperto. undefined = non ancora scelto, null = tutti chiusi
  const [chosen, setChosen] = useState<string | null | undefined>(undefined)
  const firstOpen = useRef<string | undefined>(undefined)
  const scrollTo = useRef<string | null>(null)

  // Apre (o riallinea alla scheda) l'allenamento prima di disegnare la pagina
  useLayoutEffect(() => {
    if (day) openDraft(day.id)
  }, [day])

  // L'esercizio aperto si ferma sempre sotto la barra: i comandi restano nello stesso punto
  useLayoutEffect(() => {
    if (!scrollTo.current) return
    const box = document.getElementById(scrollTo.current)
    box?.scrollIntoView({ block: 'start' })
    box?.querySelector('button')?.focus({ preventScroll: true })
    scrollTo.current = null
  }, [chosen])

  // Lo stesso quando riprendi un allenamento gia' iniziato
  const ready = !!draft
  useLayoutEffect(() => {
    if (ready && firstOpen.current && firstOpen.current !== day?.exercises[0]?.id)
      document.getElementById(`box-${firstOpen.current}`)?.scrollIntoView({ block: 'start' })
    // solo all'apertura
  }, [ready])

  useWakeLock(!!draft)

  if (!day) {
    return (
      <main className="screen">
        <div className="empty">
          <h2>Giorno non trovato</h2>
          <p>Forse l'hai eliminato dalla scheda.</p>
          <p>
            <a className="btn btn-secondary" href="#/">
              Torna all'inizio
            </a>
          </p>
        </div>
      </main>
    )
  }
  if (!draft) return null

  const { done, total } = draftProgress(day, draft)
  const todo = day.exercises.filter((ex) => !isDone(draft.exercises[ex.id]))
  // Si riparte dall'esercizio lasciato a meta', altrimenti dal primo da fare. Si decide una volta
  // sola: finito l'esercizio, il prossimo si apre quando lo tocchi e non da solo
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

  // Il prossimo da fare dopo questo, poi si riparte dall'alto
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
            <a className="back" href="#/" aria-label="Torna alla schermata Allenamento">
              <ChevronLeft size={28} aria-hidden="true" />
            </a>
            <h1>{day.name}</h1>
            <span className="topbar-count num">
              {done} di {total}
              <span className="of"> serie</span>
            </span>
            {day.exercises.length > 0 && (
              <button type="button" className="btn btn-text" onClick={() => setFinishing(true)}>
                Termina
              </button>
            )}
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-label="Serie fatte"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            <span style={{ transform: `scaleX(${total ? done / total : 0})` }} />
          </div>
        </div>

        {day.exercises.length === 0 && (
          <div className="empty">
            <h2>Nessun esercizio</h2>
            <p>Aggiungi gli esercizi di questo giorno.</p>
            <a className="btn btn-primary" href={`#/scheda/aggiungi/${day.id}`}>
              Aggiungi esercizi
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
            Termina allenamento
          </button>
        )}
        <div className="discard">
          <button type="button" className="btn btn-text danger" onClick={() => setDiscarding(true)}>
            Scarta allenamento
          </button>
        </div>
      </main>

      <Sheet open={finishing} onClose={() => setFinishing(false)} labelledBy="finish-title">
        {done > 0 ? (
          <>
            <h2 id="finish-title">Salvare {done} serie su {total}?</h2>
            {done < total && <p>Quelle senza spunta non vengono salvate.</p>}
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={() => finish(false)}>
                Salva
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setFinishing(false)}>
                Continua ad allenarti
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="finish-title">Nessuna serie segnata</h2>
            <p>
              {canSaveAll
                ? 'Puoi salvare tutte le serie compilate così come sono.'
                : 'Segna almeno una serie per salvare l’allenamento.'}
            </p>
            <div className="sheet-actions">
              {canSaveAll && (
                <button type="button" className="btn btn-primary" onClick={() => finish(true)}>
                  Salva le serie compilate
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setFinishing(false)}>
                Torna all'allenamento
              </button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet open={discarding} onClose={() => setDiscarding(false)} labelledBy="discard-title">
        <h2 id="discard-title">Scartare l'allenamento?</h2>
        <p>Le serie di oggi non verranno salvate. La scheda e lo storico restano come sono.</p>
        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setDiscarding(false)
              discardDraft(day.id)
              toast('Allenamento scartato')
              go('/')
            }}
          >
            Scarta allenamento
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setDiscarding(false)}>
            Continua ad allenarti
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
  const sets = draftEx?.sets ?? []
  const allDone = isDone(draftEx)
  const goal = `${sets.length} ${ex.target != null ? `× ${ex.target}` : 'serie'}`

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
                  {goal} · recupero {fmtClock(ex.rest)}
                  {ex.note && ` · ${ex.note}`}
                </>
              ) : (
                <span className="num">
                  {hasValue(draftEx)
                    ? (ex.parts ?? ['']).map((name, p) => (
                        // Nei superset una riga per parte
                        <span key={p} className="part-sets">
                          {name && <span className="sr-only">{name}: </span>}
                          {fmtSets(sets.map((s) => s.e.slice(p, p + 1)))}
                        </span>
                      ))
                    : goal}
                </span>
              )}
            </span>
          </span>
          <span className="ex-check">
            {allDone && <Check size={24} strokeWidth={2.6} aria-label="Finito" />}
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

// Le serie dell'esercizio aperto: le caselle per sceglierne una e il blocco per compilarla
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
  const sets = draftEx?.sets ?? []
  const [picked, setPicked] = useState<number | null>(null)

  const todoIdx = sets.findIndex((s) => !s.done)
  const idx = picked != null && picked < sets.length ? picked : todoIdx
  const set = sets[idx]
  const last = lastLog(sessions, ex.id)
  const lastSet = last && last.session.source !== 'note' ? last.log.sets[idx] : undefined
  const suggestion = progressionFor(ex, sessions)
  const strip = useRef<HTMLDivElement>(null)

  // Con molte serie la fila scorre di lato: la casella scelta resta in vista
  useLayoutEffect(() => {
    const el = strip.current
    const cell = el?.children[idx] as HTMLElement | undefined
    if (el && cell) el.scrollLeft = cell.offsetLeft - (el.clientWidth - cell.offsetWidth) / 2
  }, [idx, sets.length])

  const anyDone = sets.some((s) => s.done)
  // Lo stesso scatto del suggerimento di progressione; 2,5 kg se l'esercizio non ne ha uno
  const wStep = ex.step > 0 ? ex.step : 2.5

  // Cosa avevi fatto l'altra volta in questa stessa serie
  const before = (p: number) =>
    last &&
    lastSet?.[p] && (
      <span className="before num">
        <span>{relDay(last.session.date)}</span> <span>{fmtSet([lastSet[p]])}</span>
      </span>
    )

  const check = () => {
    if (isDoubleTap()) return
    toggleDone(day.id, ex.id, idx)
    setPicked(set.done ? idx : null)
  }

  return (
    <>
      <div ref={strip} className="set-strip" role="group" aria-label="Serie">
        {sets.map((s, i) => (
          <button
            key={i}
            type="button"
            className={`set-cell${s.done ? ' is-done' : ''}`}
            aria-current={i === idx ? 'true' : undefined}
            aria-label={`Serie ${i + 1}: ${fmtSet(s.e)}${s.done ? ', fatta' : ''}`}
            onClick={() => setPicked(i)}
          >
            <span className="set-top">
              {s.done ? <Check size={18} strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            {s.e.map((en, p) => (
              <span key={p}>{fmtSet([en])}</span>
            ))}
          </button>
        ))}
      </div>

      <div className={`plate current${ex.parts ? ' is-pair' : ''}`}>
        {set ? (
          <>
            <div className="current-head">
              <strong>
                Serie {idx + 1} di {sets.length}
              </strong>
              {!ex.parts && before(0)}
              {!last && <span>Prima volta</span>}
            </div>
            {/* La chiave cambia con la serie: un campo aperto non scrive su quella dopo */}
            <div className="current-rows" key={idx}>
              {(ex.parts ?? [null]).map((partName, p) => {
                const of = `Serie ${idx + 1}${partName ? `, ${partName}` : ''}`
                return (
                  <div key={p}>
                    {partName && (
                      <p className="part-name">
                        <strong>{partName}</strong>
                        {before(p)}
                      </p>
                    )}
                    <StepField
                      value={set.e[p]?.w ?? null}
                      onChange={(v) => setEntry(day.id, ex.id, idx, p, 'w', v)}
                      label={`${of}, ${ex.bodyweight ? 'zavorra' : 'peso'} in kg`}
                      unit={ex.bodyweight ? 'kg\nzavorra' : 'kg'}
                      decimals
                      placeholder={ex.bodyweight ? '0' : '–'}
                      step={wStep}
                      from={null}
                      what={fmtKg(wStep)}
                    />
                    <StepField
                      value={set.e[p]?.r ?? null}
                      onChange={(v) => setEntry(day.id, ex.id, idx, p, 'r', v)}
                      label={`${of}, ripetizioni`}
                      unit="rip"
                      placeholder={ex.target != null ? String(ex.target) : ex.bodyweight ? 'max' : '–'}
                      step={1}
                      from={ex.target}
                      what="1 ripetizione"
                    />
                  </div>
                )
              })}
            </div>
            <button
              type="button"
              className={`plate-btn${set.done ? ' is-off' : ''}`}
              aria-label={set.done ? `Togli la spunta dalla serie ${idx + 1}` : `Serie ${idx + 1} fatta`}
              onClick={check}
            >
              {set.done ? (
                'Togli la spunta'
              ) : (
                <>
                  <Check size={22} strokeWidth={3} aria-hidden="true" />
                  Serie fatta
                </>
              )}
            </button>
          </>
        ) : (
          <>
            <div className="current-head">{next && <strong>Il prossimo è</strong>}</div>
            <div className="current-rows current-end">
              <strong>{next ? next.name : 'Hai finito tutto'}</strong>
            </div>
            <button type="button" className="plate-btn" onClick={() => !isDoubleTap() && (next ? onNext(next.id) : onFinish())}>
              {next ? 'Vai al prossimo' : 'Termina allenamento'}
            </button>
          </>
        )}
      </div>

      {/* Il testo resta fino alla fine dell'esercizio, cosi' quello che c'e' sotto non si sposta */}
      {(suggestion || !!draftEx?.bumped) && (
        <div className="suggest">
          <p>
            {draftEx?.bumped
              ? `Peso aumentato di ${fmtKg(draftEx.bumped)}`
              : suggestion?.kind === 'obiettivo'
                ? 'Obiettivo raggiunto l’ultima volta'
                : `Stesso peso da ${suggestion?.times} allenamenti`}
          </p>
          {!anyDone &&
            (draftEx?.bumped ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => bumpWeights(day.id, ex.id, -(draftEx.bumped ?? 0))}
              >
                Annulla
              </button>
            ) : (
              suggestion && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => bumpWeights(day.id, ex.id, suggestion.step)}
                >
                  Aumenta di {fmtNum(suggestion.step)} kg
                </button>
              )
            ))}
        </div>
      )}

      <div className="ex-actions">
        <button type="button" className="btn btn-text" onClick={() => addSet(day.id, ex.id)}>
          <Plus size={18} aria-hidden="true" />
          Aggiungi serie
        </button>
        {sets.length > 1 && (
          <button type="button" className="btn btn-text" onClick={() => {
              setPicked(null)
              removeSet(day.id, ex.id)
            }}
          >
            <Minus size={18} aria-hidden="true" />
            Togli serie
          </button>
        )}
      </div>
    </>
  )
}
