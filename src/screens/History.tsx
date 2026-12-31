import { useState } from 'react'
import { CalendarDays, ChevronRight, FileDown, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { AppState, LoggedExercise, Session } from '../types'
import { byDateDesc, partCount, sessionSetCount, sessionVolume } from '../logic'
import { fmtDate, fmtMonth, fmtNum, fmtPart, fmtSets, nEx, nSets, nWorkouts, parseNum } from '../format'
import { deleteSession, didSaveFail, saveLoggedSets } from '../store'
import { toast } from '../flash'
import { exportSessionPdf } from '../pdf'
import { localeFor, useI18n } from '../i18n'
import { Sheet } from '../ui'

export function History({ state }: { state: AppState }) {
  const { lang, t } = useI18n()
  const [openId, setOpenId] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<Session | null>(null)
  const [edit, setEdit] = useState<{ session: Session; log: LoggedExercise } | null>(null)

  const sorted = byDateDesc(state.sessions)
  const real = sorted.filter((s) => s.source !== 'note')
  const notes = sorted.filter((s) => s.source === 'note')

  const months: { label: string; items: Session[] }[] = []
  for (const s of real) {
    const label = fmtMonth(s.date, lang)
    const last = months[months.length - 1]
    if (last?.label === label) last.items.push(s)
    else months.push({ label, items: [s] })
  }

  const colorOf = (s: Session) => state.days.find((d) => d.id === s.dayId)?.color ?? s.color

  const item = (s: Session) => {
    const open = openId === s.id
    const date = new Date(s.date)
    const volume = open ? sessionVolume(s) : 0
    const sub =
      s.source === 'note'
        ? `${nEx(s.exercises.length, lang)} · ${fmtMonth(s.date, lang)}`
        : `${s.durationMin ? `${s.durationMin} min · ` : ''}${nSets(sessionSetCount(s), lang)}`
    return (
      <div key={s.id} className="row-wrap" data-color={colorOf(s)}>
        <button
          type="button"
          className="row"
          aria-expanded={open}
          aria-controls={open ? `det-${s.id}` : undefined}
          onClick={() => setOpenId(open ? null : s.id)}
        >
          <time className="history-date num" dateTime={s.date}>
            <strong>{date.getDate()}</strong>
            {date.toLocaleDateString(localeFor(lang), { weekday: 'short' })}
          </time>
          <span className="dot" aria-hidden="true" />
          <span className="row-main">
            <span className="row-title">{s.dayName}</span>
            <span className="row-sub">{sub}</span>
          </span>
          <ChevronRight className="row-end chev" size={20} aria-hidden="true" />
        </button>
        {open && (
          <div className="detail" id={`det-${s.id}`}>
            {volume > 0 && (
              <p className="detail-volume num">{t.history.kgLifted(fmtNum(Math.round(volume), lang))}</p>
            )}
            {s.exercises.map((ex) => (
              <div key={ex.exId} className="detail-ex">
                <div>
                  <h3>{ex.name}</h3>
                  {ex.parts && <p>{ex.parts.map((name, p) => fmtPart(name, p, lang)).join(' + ')}</p>}
                  <p>{fmtSets(ex.sets, lang)}</p>
                </div>
                {s.source !== 'note' && (
                  <button
                    type="button"
                    className="icon-btn plain"
                    aria-label={t.history.editExercise(ex.name)}
                    onClick={() => setEdit({ session: s, log: ex })}
                  >
                    <Pencil size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            <div className="detail-actions">
              <button
                type="button"
                className="btn btn-text"
                onClick={() =>
                  exportSessionPdf(s, {
                    color: colorOf(s),
                    days: state.days,
                    sessions: state.sessions,
                    lang,
                  })
                }
              >
                <FileDown size={18} aria-hidden="true" />
                {t.common.exportPdf}
              </button>
              <button type="button" className="btn btn-text danger" onClick={() => setToDelete(s)}>
                <Trash2 size={18} aria-hidden="true" />
                {t.common.delete}
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <main className="screen history">
      <header className="head">
        <h1>{t.history.title}</h1>
        {real.length > 0 && <p>{nWorkouts(real.length, lang)}</p>}
      </header>

      {real.length === 0 && (
        <div className="empty">
          <CalendarDays size={32} aria-hidden="true" />
          <h2>{t.history.emptyTitle}</h2>
          <p>{t.history.emptyBody}</p>
        </div>
      )}

      {months.map((m) => (
        <section key={m.label} aria-label={m.label}>
          <h2 className="month">{m.label}</h2>
          <div className="group">{m.items.map(item)}</div>
        </section>
      ))}

      {notes.length > 0 && (
        <section aria-label={t.history.startingPointLabel}>
          <h2 className="month">{t.history.weightsFromNotes}</h2>
          <div className="group">{notes.map(item)}</div>
        </section>
      )}

      <Sheet open={!!edit} onClose={() => setEdit(null)} labelledBy="edit-sets-title">
        {edit && (
          <SetEditor
            {...edit}
            bodyweight={state.days.some((day) =>
              day.exercises.some((ex) => ex.id === edit.log.exId && ex.bodyweight),
            )}
            close={() => setEdit(null)}
          />
        )}
      </Sheet>

      <Sheet open={!!toDelete} onClose={() => setToDelete(null)} labelledBy="del-title">
        {toDelete && (
          <>
            <h2 id="del-title">{t.history.deleteTitle}</h2>
            <p>{t.history.deleteBody(toDelete.dayName, fmtDate(toDelete.date, lang))}</p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  deleteSession(toDelete.id)
                  setToDelete(null)
                  setOpenId(null)
                  toast(t.history.deletedToast)
                }}
              >
                {t.common.delete}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setToDelete(null)}>
                {t.common.cancel}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </main>
  )
}

// Keep partial decimal input local until Save. Historical sets are independent:
// changing a weight here must never propagate to another logged set.
function SetEditor({
  session,
  log,
  bodyweight,
  close,
}: {
  session: Session
  log: LoggedExercise
  bodyweight: boolean
  close: () => void
}) {
  const { lang, t } = useI18n()
  const asText = (n: number | null) =>
    n == null ? '' : String(n).replace('.', lang === 'it' ? ',' : '.')
  const [rows, setRows] = useState(() =>
    log.sets.map((set) => ({
      allowEmpty: set.every(({ w, r }) => w == null && r == null),
      parts: set.map(({ w, r }) => ({ w: asText(w), r: asText(r) })),
    })),
  )
  const sets = rows.map((row) => row.parts.map(({ w, r }) => ({ w: parseNum(w), r: parseNum(r) })))
  const empty = rows.some((row) => !row.allowEmpty && row.parts.every(({ w, r }) => !w && !r))
  const changed = JSON.stringify(sets) !== JSON.stringify(log.sets)
  const update = (i: number, p: number, field: 'w' | 'r', value: string) => {
    const next = [...rows]
    const parts = [...next[i].parts]
    parts[p] = { ...parts[p], [field]: value }
    next[i] = { ...next[i], parts }
    setRows(next)
  }

  return (
    <form
      className="set-editor"
      onSubmit={(event) => {
        event.preventDefault()
        if (!changed || empty) return
        const saved = saveLoggedSets(session.id, log, sets)
        close()
        if (!saved) toast(t.history.editConflict)
        else if (!didSaveFail()) toast(t.history.updatedToast)
      }}
    >
      <div className="edit-actions">
        <button type="button" className="btn btn-text" onClick={close}>
          {t.common.cancel}
        </button>
        <button type="submit" className="btn btn-primary" disabled={!changed || empty}>
          {t.workout.save}
        </button>
      </div>
      <h2 id="edit-sets-title">{log.name}</h2>
      <p>{session.dayName} · {fmtDate(session.date, lang)}</p>
      <div className="edit-row edit-labels" aria-hidden="true">
        <span>{t.workout.setsGroupLabel}</span>
        <span>{t.workout.weightUnit(bodyweight)}</span>
        <span>{t.progress.views.reps}</span>
      </div>
      {rows.map((row, i) => (
        <div className="edit-row" key={i}>
          <strong className="num">{i + 1}</strong>
          <div className="edit-parts">
            {row.parts.map(({ w, r }, p) => {
              const name = log.parts ? fmtPart(log.parts[p], p, lang) : null
              const prefix = t.workout.setPrefix(i + 1, name)
              return (
                <div key={p}>
                  {name && <span>{name}</span>}
                  <input
                    className="text-input num"
                    aria-label={t.workout.weightFieldLabel(prefix, bodyweight)}
                    inputMode="decimal"
                    pattern="([0-9]+([.,][0-9]{0,2})?|[.,][0-9]{1,2})"
                    maxLength={10}
                    placeholder="–"
                    value={w}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => update(i, p, 'w', e.target.value)}
                  />
                  <input
                    className="text-input num"
                    aria-label={t.workout.repsFieldLabel(prefix)}
                    inputMode="numeric"
                    pattern="[0-9]+"
                    maxLength={7}
                    placeholder="–"
                    value={r}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => update(i, p, 'r', e.target.value)}
                  />
                </div>
              )
            })}
          </div>
          <button
            type="button"
            className="icon-btn plain"
            aria-label={t.history.removeSet(i + 1)}
            disabled={rows.length === 1}
            onClick={() => setRows(rows.filter((_, j) => i !== j))}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-text"
        onClick={(event) => {
          const button = event.currentTarget
          const parts = Array.from({ length: partCount(log) }, () => ({ w: '', r: '' }))
          setRows([...rows, { allowEmpty: false, parts }])
          requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }))
        }}
      >
        <Plus size={18} aria-hidden="true" />
        {t.workout.addSet}
      </button>
      {empty && <p role="status">{t.history.emptySet}</p>}
    </form>
  )
}
