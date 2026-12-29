import { useEffect, useRef } from 'react'
import { ClipboardList, Dumbbell, FileDown, History as HistoryIcon, TrendingUp } from 'lucide-react'
import {
  closeStaleDraft,
  didSaveFail,
  getState,
  reopenDraft,
  replacePlan,
  restorePlan,
  useAppState,
} from './store'
import { go, parseHash, replaceRoute, useRoute, type Route } from './device'
import { getResult, showImport, showResult, toast, useImportNotice, useResult } from './flash'
import { sessionSetCount, sessionVolume, staleSessions } from './logic'
import { fmtKg, fmtNum, nDays, nEx, relDay } from './format'
import { realCount } from './backup'
import { decodePlan, extractShareToken, linkImportedPlan, plansEqual } from './share'
import { exportSessionPdf } from './pdf'
import { messages, useI18n } from './i18n'
import { Sheet, Toaster } from './ui'
import { Home } from './screens/Home'
import { Workout } from './screens/Workout'
import { History } from './screens/History'
import { Progress } from './screens/Progress'
import { Plan, PlanDay } from './screens/Plan'
import { Welcome } from './screens/Welcome'
import { Builder } from './screens/Builder'
import { AddExercises } from './screens/AddExercises'

export default function App() {
  const state = useAppState()
  const route = useRoute()
  const { t } = useI18n()
  const importingRef = useRef<string | null>(null)
  const shareToken = route.name === 'import' ? route.token : extractShareToken(location)

  const tabs = [
    { href: '#/', name: 'home', label: t.tabs.home, Icon: Dumbbell },
    { href: '#/progressi', name: 'progress', label: t.tabs.progress, Icon: TrendingUp },
    { href: '#/storico', name: 'history', label: t.tabs.history, Icon: HistoryIcon },
    { href: '#/scheda', name: 'plan', label: t.tabs.plan, Icon: ClipboardList },
  ] as const

  useAutoClose(shareToken !== null, route.name)

  useEffect(() => {
    if (shareToken === null) {
      importingRef.current = null
      return
    }
    if (importingRef.current === shareToken) return
    importingRef.current = shareToken

    void (async () => {
      const imported = shareToken ? await decodePlan(shareToken) : null
      if (!imported) {
        replaceRoute('/')
        toast(messages().importSheet.invalidLink)
        return
      }
      const prev = getState()
      const hadPlan = prev.onboarded && prev.days.length > 0
      const prevPlan = hadPlan
        ? { days: structuredClone(prev.days), drafts: structuredClone(prev.drafts) }
        : null
      const linked = linkImportedPlan(imported, prev)
      const changed = !prevPlan || !plansEqual(prevPlan.days, linked)

      replacePlan(linked)
      replaceRoute('/')
      showImport({
        days: linked,
        previous: prevPlan && changed ? prevPlan : null,
        hadSessions: realCount(prev) > 0,
      })
    })()
  }, [shareToken])

  // On first launch, prompt where to start (builder and shared-link imports remain reachable)
  const showWelcome = !state.onboarded && route.name !== 'builder' && shareToken === null
  const fullScreen =
    showWelcome ||
    route.name === 'workout' ||
    route.name === 'builder' ||
    route.name === 'add' ||
    shareToken !== null

  return (
    <>
      {didSaveFail() && (
        <p className="save-warning" role="alert">
          {t.common.saveFailed}
        </p>
      )}
      {shareToken !== null ? (
        <main className="screen" aria-busy="true" />
      ) : showWelcome ? (
        <Welcome />
      ) : (
        screen(route)
      )}
      {!fullScreen && (
        <nav className="tabbar" aria-label={t.tabs.ariaLabel}>
          {tabs.map(({ href, name, label, Icon }) => {
            const current = route.name === name || (name === 'plan' && route.name === 'planDay')
            return (
              <a key={name} className="tab" href={href} aria-current={current ? 'page' : undefined}>
                <Icon size={24} strokeWidth={current ? 2.4 : 1.8} aria-hidden="true" />
                {label}
              </a>
            )
          })}
        </nav>
      )}
      <ResultSheet days={state.days} />
      <ImportSheet />
      <Toaster />
    </>
  )

  // Plain function rather than a component so inputs keep focus across state updates
  function screen(route: Route) {
    switch (route.name) {
      case 'workout':
        return <Workout key={route.dayId} state={state} dayId={route.dayId} />
      case 'progress':
        return <Progress state={state} />
      case 'history':
        return <History state={state} />
      case 'plan':
        return <Plan state={state} />
      case 'planDay':
        return <PlanDay key={route.dayId} state={state} dayId={route.dayId} />
      case 'builder':
        return <Builder state={state} />
      case 'add':
        return <AddExercises key={route.dayId} state={state} dayId={route.dayId} />
      default:
        return <Home state={state} />
    }
  }
}

// Auto-save forgotten workouts. Closed PWAs cannot run background timers, so check on open,
// when returning to the foreground, and every minute while active
function useAutoClose(importing: boolean, screenName: Route['name']) {
  const result = useResult()

  useEffect(() => {
    // An imported plan clears drafts: save any stale workouts first without showing a sheet
    if (importing) {
      while (closeStaleDraft());
      return
    }
    const check = () => {
      if (document.visibilityState !== 'visible' || getResult()) return
      const route = parseHash(location.hash)
      // Never stack two open sheets; workout sheets disappear when leaving that screen
      if (route.name !== 'workout' && document.querySelector('dialog[open]')) return
      // While training, let another day's stale draft wait until you leave the workout screen
      if (route.name === 'workout' && !staleSessions(getState()).some((s) => s.dayId === route.dayId)) return
      const closed = closeStaleDraft()
      if (!closed) return
      if (route.name === 'workout') replaceRoute('/')
      showResult(closed)
    }
    check()
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
    // Re-check after closing the summary sheet or changing screens in case another draft is stale
  }, [importing, result, screenName])
}

// Confirmation sheet shown after importing a shared plan link
function ImportSheet() {
  const { lang, t } = useI18n()
  const imp = useImportNotice()
  const close = () => showImport(null)
  const totalEx = imp ? imp.days.reduce((n, d) => n + d.exercises.length, 0) : 0

  return (
    <Sheet open={!!imp} onClose={close} labelledBy="import-title">
      {imp && (
        <>
          <h2 id="import-title">{t.importSheet.title}</h2>
          <p>{t.importSheet.body(nDays(imp.days.length, lang), nEx(totalEx, lang), imp.hadSessions)}</p>
          <ul className="share-days" aria-label={t.importSheet.daysLabel}>
            {imp.days.map((d) => (
              <li key={d.id} data-color={d.color}>
                <span className="share-day-name">
                  <span className="dot" aria-hidden="true" />
                  {d.name}
                </span>
                <span>{nEx(d.exercises.length, lang)}</span>
              </li>
            ))}
          </ul>
          <div className="sheet-actions">
            <button type="button" className="btn btn-primary" onClick={close}>
              {imp.previous ? t.importSheet.useThisPlan : t.importSheet.start}
            </button>
            {imp.previous && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  restorePlan(imp.previous!.days, imp.previous!.drafts)
                  close()
                  toast(t.importSheet.restoredToast)
                }}
              >
                {t.importSheet.restorePrevious}
              </button>
            )}
          </div>
        </>
      )}
    </Sheet>
  )
}

// Summary sheet shown right after saving a workout
function ResultSheet({ days }: { days: ReturnType<typeof useAppState>['days'] }) {
  const { lang, t } = useI18n()
  const result = useResult()
  const close = () => showResult(null)
  const s = result?.session
  const volume = s ? sessionVolume(s) : 0

  return (
    <div data-color={s?.color}>
      <Sheet open={!!result} onClose={close} labelledBy="result-title">
        {s && result && (
          <>
            <h2 id="result-title">{t.result.savedTitle(s.dayName)}</h2>
            {result.draft && <p>{t.result.autoClosed(relDay(s.date, undefined, lang))}</p>}
            <dl className="sheet-stats">
              <div>
                <dt>{t.result.sets}</dt>
                <dd>{sessionSetCount(s)}</dd>
              </div>
              {s.durationMin != null && (
                <div>
                  <dt>{t.result.minutes}</dt>
                  <dd>{s.durationMin}</dd>
                </div>
              )}
              {volume > 0 && (
                <div>
                  <dt>{t.result.kgLifted}</dt>
                  <dd>{fmtNum(Math.round(volume), lang)}</dd>
                </div>
              )}
            </dl>
            {result.records.length > 0 && (
              <>
                <h3 className="records-title">{t.result.newRecords}</h3>
                <ul className="records">
                  {result.records.map((r) => (
                    <li key={`${r.name}-${r.part ?? ''}`}>
                      <span>{r.part ?? r.name}</span>
                      <span>
                        {fmtKg(r.w, lang)}{' '}
                        <span className="muted">{t.result.wasPrev(fmtNum(r.prev, lang))}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={close}>
                {t.common.close}
              </button>
              {result.draft && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    reopenDraft(s, result.draft!)
                    close()
                    go(`/allenamento/${encodeURIComponent(s.dayId)}`)
                  }}
                >
                  {t.result.reopenWorkout}
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => exportSessionPdf(s, { days, records: result.records, lang })}
              >
                <FileDown size={18} aria-hidden="true" />
                {t.common.exportPdf}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  )
}
