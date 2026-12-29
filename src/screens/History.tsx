import { useState } from 'react'
import { CalendarDays, ChevronRight, FileDown, Trash2 } from 'lucide-react'
import type { AppState, Session } from '../types'
import { byDateDesc, sessionSetCount, sessionVolume } from '../logic'
import { fmtDate, fmtMonth, fmtNum, fmtSets, nEx, nSets, nWorkouts } from '../format'
import { deleteSession } from '../store'
import { toast } from '../flash'
import { exportSessionPdf } from '../pdf'
import { localeFor, useI18n } from '../i18n'
import { Sheet } from '../ui'

export function History({ state }: { state: AppState }) {
  const { lang, t } = useI18n()
  const [openId, setOpenId] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<Session | null>(null)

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
                <h3>{ex.name}</h3>
                {ex.parts && (
                  <p>
                    {ex.parts[0]} + {ex.parts[1]}
                  </p>
                )}
                <p>{fmtSets(ex.sets, lang)}</p>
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
