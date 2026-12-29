import { ChevronRight } from 'lucide-react'
import type { AppState, Session } from '../types'
import { draftProgress, isStarted, lastDone, nextDayId } from '../logic'
import { fmtLongDate, relDay, nEx } from '../format'
import { localeFor, messages, useI18n, type Lang } from '../i18n'

export function Home({ state }: { state: AppState }) {
  const { lang, t } = useI18n()
  const now = new Date()
  const { days, sessions, drafts } = state
  const inProgress = days.find((d) => isStarted(d, drafts[d.id], sessions))
  const hero = inProgress ?? days.find((d) => d.id === nextDayId(days, sessions))
  const others = days.filter((d) => d !== hero)

  return (
    <main className="screen">
      <p className="home-date">{fmtLongDate(now, lang)}</p>
      <Week state={state} now={now} lang={lang} />

      {hero ? (
        <a className="plate today" href={`#/allenamento/${hero.id}`} data-color={hero.color}>
          <h1 className={hero.name.length > 8 ? 'is-long' : undefined}>{hero.name}</h1>
          <p>
            {inProgress
              ? dayStatus(state, hero.id, now, lang)
              : `${nEx(hero.exercises.length, lang)}, ${dayStatus(state, hero.id, now, lang).toLowerCase()}`}
          </p>
          <span className="plate-btn">
            {inProgress ? t.home.resumeWorkout : t.home.startWorkout}
          </span>
        </a>
      ) : (
        <div className="empty">
          <h1>{t.home.emptyTitle}</h1>
          <p>{t.home.emptyBody}</p>
          <a className="btn btn-primary" href="#/scheda">
            {t.home.openPlan}
          </a>
        </div>
      )}

      {others.length > 0 && (
        <>
          <h2 className="section-title">{t.home.otherDays}</h2>
          <nav className="group" aria-label={t.home.otherDaysLabel}>
            {others.map((day) => (
              <a key={day.id} className="row" href={`#/allenamento/${day.id}`} data-color={day.color}>
                <span className="dot" aria-hidden="true" />
                <span className="row-main">
                  <span className="row-title">{day.name}</span>
                  <span className="row-sub">{dayStatus(state, day.id, now, lang)}</span>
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

function dayStatus(state: AppState, dayId: string, now: Date, lang: Lang) {
  const h = messages(lang).home
  const day = state.days.find((d) => d.id === dayId)!
  const draft = state.drafts[dayId]
  if (isStarted(day, draft, state.sessions)) {
    const { done, total } = draftProgress(day, draft)
    return h.inProgress(done, total)
  }
  const last = lastDone(state.sessions, dayId)
  return last ? h.lastTime(relDay(last.date, now, lang)) : h.neverDone
}

// Current week from Monday to Sunday highlighting completed training days
function Week({ state, now, lang }: { state: AppState; now: Date; lang: Lang }) {
  const h = messages(lang).home
  const real = state.sessions.filter((s) => s.source !== 'note')
  const monday = now.getDate() - ((now.getDay() + 6) % 7)

  return (
    <ol className="week" aria-label={h.thisWeek}>
      {h.weekdays.map((letter, i) => {
        const date = new Date(now.getFullYear(), now.getMonth(), monday + i)
        const session = real.find((s) => sameDay(new Date(s.date), date))
        const isToday = sameDay(date, now)
        const full = date.toLocaleDateString(localeFor(lang), { weekday: 'long', day: 'numeric' })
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
              {isToday ? h.todaySuffix : ''}: {session ? session.dayName : h.noWorkout}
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
