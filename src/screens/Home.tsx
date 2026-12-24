import { ChevronRight } from 'lucide-react'
import type { AppState, Session } from '../types'
import { draftProgress, isStarted, lastDone, nextDayId } from '../logic'
import { fmtLongDate, relDay, nEx } from '../format'

const WEEKDAYS = ['L', 'M', 'M', 'G', 'V', 'S', 'D']

export function Home({ state }: { state: AppState }) {
  const now = new Date()
  const { days, sessions, drafts } = state
  const inProgress = days.find((d) => isStarted(d, drafts[d.id], sessions))
  const hero = inProgress ?? days.find((d) => d.id === nextDayId(days, sessions))
  const others = days.filter((d) => d !== hero)

  return (
    <main className="screen">
      <p className="home-date">{fmtLongDate(now)}</p>
      <Week state={state} now={now} />

      {hero ? (
        <a className="plate today" href={`#/allenamento/${hero.id}`} data-color={hero.color}>
          <h1 className={hero.name.length > 8 ? 'is-long' : undefined}>{hero.name}</h1>
          <p>
            {inProgress
              ? dayStatus(state, hero.id, now)
              : `${nEx(hero.exercises.length)}, ${dayStatus(state, hero.id, now).toLowerCase()}`}
          </p>
          <span className="plate-btn">{inProgress ? 'Riprendi allenamento' : 'Inizia allenamento'}</span>
        </a>
      ) : (
        <div className="empty">
          <h1>La scheda è vuota</h1>
          <p>Aggiungi un giorno e i suoi esercizi.</p>
          <a className="btn btn-primary" href="#/scheda">
            Apri la scheda
          </a>
        </div>
      )}

      {others.length > 0 && (
        <>
          <h2 className="section-title">Altri giorni</h2>
          <nav className="group" aria-label="Altri giorni della scheda">
            {others.map((day) => (
              <a key={day.id} className="row" href={`#/allenamento/${day.id}`} data-color={day.color}>
                <span className="dot" aria-hidden="true" />
                <span className="row-main">
                  <span className="row-title">{day.name}</span>
                  <span className="row-sub">{dayStatus(state, day.id, now)}</span>
                </span>
                <ChevronRight className="row-end" size={20} aria-hidden="true" />
              </a>
            ))}
          </nav>
        </>
      )}
    </main>
  )
}

function dayStatus(state: AppState, dayId: string, now: Date) {
  const day = state.days.find((d) => d.id === dayId)!
  const draft = state.drafts[dayId]
  if (isStarted(day, draft, state.sessions)) {
    const { done, total } = draftProgress(day, draft)
    return `In corso, ${done} di ${total} serie`
  }
  const last = lastDone(state.sessions, dayId)
  return last ? `Ultima volta ${relDay(last.date, now)}` : 'Mai fatto finora'
}

// La settimana corrente, da lunedi' a domenica, con i giorni in cui ti sei allenato
function Week({ state, now }: { state: AppState; now: Date }) {
  const real = state.sessions.filter((s) => s.source !== 'note')
  const monday = now.getDate() - ((now.getDay() + 6) % 7)

  return (
    <ol className="week" aria-label="Questa settimana">
      {WEEKDAYS.map((letter, i) => {
        const date = new Date(now.getFullYear(), now.getMonth(), monday + i)
        const session = real.find((s) => sameDay(new Date(s.date), date))
        const isToday = sameDay(date, now)
        const full = date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' })
        return (
          <li
            key={date.toISOString()}
            className={`week-day${isToday ? ' is-today' : ''}`}
            data-color={session ? colorOf(state, session) : undefined}
          >
            <span aria-hidden="true">{letter}</span>
            <span className={`week-num${session ? ' is-trained' : ''}`} aria-hidden="true">
              {date.getDate()}
            </span>
            <span className="sr-only">
              {full}
              {isToday ? ', oggi' : ''}: {session ? session.dayName : 'nessun allenamento'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

const colorOf = (state: AppState, s: Session) =>
  state.days.find((d) => d.id === s.dayId)?.color ?? s.color
